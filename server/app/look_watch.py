"""Watching a test: what a phone's camera sees and what the app makes of it, live on this computer, and kept to look at afterwards.

Off unless someone at this computer switches it on (web/setup/live.html), and it switches itself off after half an hour. Only this
computer can start it or look at it. While it is on, phones that open a camera page say so on their screen. Everything lands in
data/look/<site>/tests/<time>/: log.jsonl, one line per event, and the pictures it names. Delete the folder and it is gone.
"""
import json
import re
import shutil
import threading
import time
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import config

MINUTES, MOST_MB = 30, 600
PHONE = re.compile(r"[a-z0-9]{4,16}")


class Test:
    def __init__(self, folder: Path):
        self.folder, self.began, self.size, self.n = folder, time.time(), 0, 0
        self.phones: dict[str, dict] = {}                # phone -> {"at", "state", "jpeg", "looks": last answers}
        self.lock = threading.Lock()
        folder.mkdir(parents=True)

    @property
    def on(self):
        return time.time() - self.began < MINUTES * 60 and self.size < MOST_MB * 1e6

    def write(self, phone: str, kind: str, data: dict, pictures: list[bytes] = ()):
        with self.lock:
            self.n += 1
            names = []
            for i, j in enumerate(pictures):
                name = f"{self.n:05d}_{kind}{i}.jpg"
                (self.folder / name).write_bytes(j)
                names.append(name)
                self.size += len(j)
            line = json.dumps({"t": round(time.time() - self.began, 2), "phone": phone, "kind": kind, **data, "pictures": names}, ensure_ascii=False)
            self.size += len(line)
            with open(self.folder / "log.jsonl", "a", encoding="utf-8") as f:
                f.write(line + "\n")


_tests: dict[str, Test] = {}


def running(site: str) -> Test | None:
    t = _tests.get(site)
    return t if t and t.on else None


def saw(site: str, phone: str | None, pictures: list[bytes], asked: dict, answer: dict, took: float):
    """A phone asked where it is: keep the question and the answer."""
    t = running(site)
    if not t or not phone or not PHONE.fullmatch(phone):
        return
    slim = {k: v for k, v in answer.items() if k != "spots"} | {"spots": len(answer.get("spots") or [])}
    look = {"asked": asked, "answer": slim, "ms": round(took * 1000)}
    t.write(phone, "where", look, pictures)
    p = t.phones.setdefault(phone, {"at": time.time(), "state": {}, "jpeg": None, "looks": []})
    p["looks"] = ([dict(look, t=round(time.time() - t.began, 1))] + p["looks"])[:12]


class PhoneIn(BaseModel):
    phone: str = Field(pattern=r"^[a-z0-9]{4,16}$")
    jpeg: str | None = Field(default=None, max_length=400_000)
    state: dict = Field(default_factory=dict)
    events: list[dict] = Field(default_factory=list, max_length=60)


def here_only(request: Request):
    """Camera pictures are private: only the computer the server runs on may see them or start a test."""
    who, me = (request.client.host if request.client else ""), (request.scope.get("server") or ("",))[0]
    if who not in ("127.0.0.1", "::1") and who != me:
        raise HTTPException(403, "open this page on the server computer itself")


def router(here, picture) -> APIRouter:
    r = APIRouter(prefix="/api/look/watch")

    def folder() -> Path:
        return config.DATA_DIR / "look" / here().id / "tests"

    @r.get("")
    async def on():
        return {"on": running(here().id) is not None}

    @r.post("/start")
    def start(request: Request):
        here_only(request)
        _tests[here().id] = Test(folder() / datetime.now().strftime("%Y-%m-%d_%H-%M-%S"))
        return {"ok": True, "minutes": MINUTES}

    @r.post("/stop")
    def stop(request: Request):
        here_only(request)
        t = _tests.pop(here().id, None)
        if t and not any(t.folder.iterdir()):
            t.folder.rmdir()
        return {"ok": True}

    @r.delete("/recordings")
    def forget(request: Request):
        """Deletes every recording of this site's tests."""
        here_only(request)
        _tests.pop(here().id, None)
        if folder().exists():
            shutil.rmtree(folder())
        return {"ok": True}

    @r.post("/phone")
    def phone(body: PhoneIn):
        t = running(here().id)
        if not t:
            return {"on": False}
        if len(t.phones) >= 8 and body.phone not in t.phones:
            raise HTTPException(429, "enough phones are being watched")
        if len(json.dumps(body.state)) + len(json.dumps(body.events)) > 60_000:
            raise HTTPException(413, "too much to note down")
        jpeg = picture(body.jpeg) if body.jpeg else None
        t.write(body.phone, "phone", {"state": body.state, "events": body.events}, [jpeg] if jpeg else [])
        p = t.phones.setdefault(body.phone, {"at": 0, "state": {}, "jpeg": None, "looks": []})
        p.update(at=time.time(), state=body.state, jpeg=jpeg or p["jpeg"])
        p["events"] = (body.events[::-1] + p.get("events", []))[:40]
        return {"on": True}

    @r.get("/state")
    async def state(request: Request):
        here_only(request)
        t, past = running(here().id), folder()
        many = sum(1 for d in past.iterdir() if d.is_dir()) if past.exists() else 0
        if not t:
            return {"on": False, "recordings": many}
        return {"on": True, "recordings": many, "left_s": round(MINUTES * 60 - (time.time() - t.began)), "folder": str(t.folder), "mb": round(t.size / 1e6, 1),
                "phones": [{"phone": k, "ago_s": round(time.time() - p["at"], 1), "state": p["state"], "looks": p["looks"], "events": p.get("events", []), "picture": p["jpeg"] is not None} for k, p in t.phones.items()]}

    @r.get("/picture/{phone}.jpg")
    async def last(phone: str, request: Request):
        here_only(request)
        t = running(here().id)
        p = t and t.phones.get(phone)
        if not p or not p["jpeg"]:
            raise HTTPException(404, "nothing from that phone yet")
        return Response(p["jpeg"], media_type="image/jpeg", headers={"Cache-Control": "no-store"})

    return r
