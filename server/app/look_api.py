"""Addresses for "Look" (look.py): staff send a scan of the site and have it turned into a map; visitors' phones ask where they are.

A site keeps its scan and map in data/look/<site id>/. The map called "sim" belongs to the practice floor (demo mode only), so
trying things out never touches the real one. "wall" is the scan the digital reconstruction is placed in (web/visitor/ar/rebuild.js).
"""
import asyncio
import base64
import binascii
import json
import logging
import math
import shutil
import threading
import time
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from . import config, look, look_ai, look_import, look_watch

log = logging.getLogger("heritageflow")
PICTURE_KB = 900
SCAN_PICTURES = 900
_maps: dict[Path, tuple[float, look.Map]] = {}      # loaded maps, with the file time they were loaded at
_places: dict[Path, tuple[float, look_ai.Places]] = {}
_builds: dict[Path, dict] = {}                      # folder -> {"state", "share", "error"}
_busy = asyncio.Semaphore(2)                        # matching is heavy: two at a time, the others wait their turn
_load = threading.Lock()


class Picture(BaseModel):
    jpeg: str = Field(max_length=PICTURE_KB * 1400)
    q: list[float] = Field(min_length=4, max_length=4)


class WhereIn(BaseModel):
    pictures: list[Picture] = Field(min_length=1, max_length=8)
    near: list[float] | None = Field(default=None, min_length=2, max_length=2)
    follow: list[float] | None = Field(default=None, min_length=5, max_length=5,
                                       description="where the phone thinks the last picture was taken: x, y, height, turn, focal")
    lens: float | None = Field(default=None, gt=0.2, lt=1.5, description="focal length as a share of the long side, once known")
    main: bool = False                  # the phone says this is its main camera, not the ultra-wide one
    last: list[float] | None = Field(default=None, min_length=5, max_length=5,
                                     description="where it was when last sure: x, y, height, turn, seconds ago")
    phone: str | None = Field(default=None, max_length=16)          # only used while a test is being watched (look_watch.py)
    spots: bool = False                 # also say which spots of the scan are in the last picture, so the phone can follow them


class ScanPicture(BaseModel):
    number: int = Field(ge=0, lt=SCAN_PICTURES)
    jpeg: str = Field(max_length=PICTURE_KB * 1400)
    pose: list[float] = Field(min_length=7, max_length=7)
    f: float = Field(gt=50, lt=10000, description="focal length in pixels of this picture")
    floor: bool = False


class Spot(BaseModel):
    i: int = Field(ge=0, lt=SCAN_PICTURES)
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)


class FinishIn(BaseModel):
    spots: list[Spot] = Field(min_length=2, max_length=60)


def jpeg(text: str) -> bytes:
    try:
        return base64.b64decode(text, validate=True)
    except binascii.Error:
        raise HTTPException(400, "the picture isn't readable")


def router(here) -> APIRouter:
    r = APIRouter(prefix="/api/look")
    
    def folder(name: str) -> Path:
        if name not in ("main", "sim", "wall") or (name == "sim" and not config.DEMO):
            raise HTTPException(404, "no such map")
        return config.DATA_DIR / "look" / here().id / name

    def plan():
        s = here().site
        if not s.get("paths"):
            raise HTTPException(409, "this site has no walkways yet")
        m = s["site"]["map"]
        return s["paths"]["metres_per_map_width"], m["height"] / m["width"]

    def able():
        if not look.available():
            raise HTTPException(503, "camera matching isn't installed on this server (run: pip install -r requirements.txt)")

    def loaded(at: Path) -> look.Map | None:
        f = at / "map.npz"
        if not f.exists():
            return None
        with _load:
            when = f.stat().st_mtime
            if at not in _maps or _maps[at][0] != when:
                _maps[at] = (when, look.Map.load(f))
            return _maps[at][1]

    def places(at: Path) -> look_ai.Places | None:
        """The scan as the networks see it, if it was made and they are installed."""
        f = at / "ai.npz"
        if not f.exists() or not look_ai.available():
            return None
        with _load:
            when = f.stat().st_mtime
            if at not in _places or _places[at][0] != when:
                _places[at] = (when, look_ai.Places.load(f))
                look_ai.warm()
            return _places[at][1]

    def prepare(site: str):
        """Load a site's maps, so that the first visitor doesn't wait for them."""
        at = config.DATA_DIR / "look" / site / "main"
        if look.available() and loaded(at):
            places(at)
    r.prepare = prepare

    @r.get("")
    async def status(name: str = "main"):
        """Can phones find themselves here? The visitor app asks this before offering the blue path."""
        at = folder(name)
        ready = look.available() and (at / "map.npz").exists()
        meta = (await asyncio.to_thread(loaded, at)).meta if ready else None
        ai = ready and await asyncio.to_thread(places, at) is not None
        return {"installed": look.available(), "ready": ready, "ai": ai, "map": meta, "building": _builds.get(at)}

    @r.post("/where")
    async def where(body: WhereIn, name: str = "main"):
        """The pictures are used for this answer only: they are never written to disk, unless a test is being watched (look_watch.py)."""
        able()
        m = await asyncio.to_thread(loaded, folder(name))
        if m is None:
            raise HTTPException(409, "this site hasn't been scanned yet")
        ai = await asyncio.to_thread(places, folder(name))
        width, (_, aspect) = m.meta["width_m"], plan()
        near = [body.near[0] * width, body.near[1] * width * aspect] if body.near else None

        why, began = {}, time.time()

        def work():
            def read(p):
                try:
                    pts, d, w, h, _ = look.features(jpeg(p.jpeg), 1200)
                except ValueError:
                    raise HTTPException(400, "the picture isn't readable")
                return {"pts": pts, "d": d, "w": w, "h": h, "q": p.q}
            pics = list(look.WORK.map(read, body.pictures))
            if len({(max(p["w"], p["h"])) for p in pics}) > 1 or any(sum(v * v for v in p["q"]) < 0.5 for p in pics):
                raise HTTPException(400, "the pictures must all come from the same camera, with a direction each")
            last = pics[-1]
            a = None
            if body.follow:
                x, y, h, a0, f = body.follow
                a = m.again(last, [x * width, h, y * width * aspect], a0, body.lens or f, body.lens)
            if a:
                why["how"] = "followed"
            elif body.last and body.last[4] < 12:
                x, y, h, a0, ago = body.last
                a = m.nearby(pics, [x * width, h, y * width * aspect], a0, body.lens or 0.72, 1.2 + 1.3 * max(ago, 0))
                why["how"] = "near the last place" if a else ""
            followed = bool(a)
            if not a and ai:                                # the networks see further, and a chair that was moved doesn't mislead them as easily
                a = ai.where(m, pics, [jpeg(p.jpeg) for p in body.pictures], near=near, lens=body.lens, why=why, main=body.main)
                why["how"] = "networks" if a else ""
            elif not a:
                a = m.find(pics, near, body.lens, why, body.main) or (m.find([last], near, body.lens, None, body.main) if len(pics) > 1 else None)      # they walked while turning: the last one alone
            # The answer is for the whole look around; people move while they turn, so the last picture is placed once more by itself
            a = a if followed or not a else m.again(last, a["position"], a["turn"], a["focal"], body.lens) or a
            if a and body.spots:
                a["spots"] = m.spots(last, a["position"], a["turn"], a["focal"])
            return a

        async with _busy:
            a = await asyncio.to_thread(work)
        answer = {"found": False, "why": why}
        if a:
            x, y, z = a["position"]
            answer = {"found": True, "why": why, "x": x / width, "y": z / (width * aspect), "height": y, "turn": a["turn"], "width_m": width,
                      "off_m": round(a["off_m"], 2), "off_deg": round(a["off_deg"], 1), "matches": a["matches"], "focal": a["focal"], "spots": a.get("spots", [])}
        if look_watch.running(here().id):
            asked = {"map": name, "q": [p.q for p in body.pictures], "near": body.near, "follow": body.follow, "last": body.last, "lens": body.lens}
            await asyncio.to_thread(look_watch.saw, here().id, body.phone, [jpeg(p.jpeg) for p in body.pictures], asked, answer, time.time() - began)
        return answer

    # ------------------------------------------------------------ scanning (staff)
    @r.post("/scan")
    async def scan_start(name: str = "main"):
        able()
        at = folder(name) / "scan"
        if (_builds.get(at.parent) or {}).get("state") == "working":
            raise HTTPException(409, "the last scan is still being worked on")
        if at.exists():                         # the pictures of the scan before; its finished map stays in use until this one is done
            await asyncio.to_thread(shutil.rmtree, at)
        at.mkdir(parents=True)
        return {"ok": True}

    @r.post("/scan/picture")
    async def scan_picture(body: ScanPicture, name: str = "main"):
        at = folder(name) / "scan"
        if not at.exists():
            raise HTTPException(409, "start a scan first")
        data = jpeg(body.jpeg)
        if data[:2] != b"\xff\xd8":
            raise HTTPException(400, "the picture isn't readable")

        def save():
            (at / f"{body.number:04d}.jpg").write_bytes(data)
            (at / f"{body.number:04d}.json").write_text(json.dumps({"pose": body.pose, "f": body.f, "floor": body.floor}), encoding="utf-8")
        await asyncio.to_thread(save)
        return {"ok": True}

    # ---- a recording made with an iPhone app (look_import.py): send the files, read them, then mark the spots on its pictures
    @r.put("/scan/import/{file}")
    async def import_file(file: str, request: Request, name: str = "main"):
        able()
        if file not in ("rgb.mp4", "odometry.csv", "camera_matrix.csv", "scan.zip"):
            raise HTTPException(400, "choose the recording's zip, or rgb.mp4 and odometry.csv")
        into = folder(name) / "import"
        into.mkdir(parents=True, exist_ok=True)
        size, part = 0, into / (file + ".part")
        with open(part, "wb") as f:
            async for piece in request.stream():
                size += len(piece)
                if size > look_import.FILES["rgb.mp4"]:
                    raise HTTPException(413, "the file is too large")
                await asyncio.to_thread(f.write, piece)
        part.replace(into / file)
        return {"ok": True, "size": size}

    @r.post("/scan/import")
    async def import_read(name: str = "main"):
        able()
        at = folder(name)
        if (_builds.get(at) or {}).get("state") == "working":
            raise HTTPException(409, "the last scan is still being worked on")
        state = _builds[at] = {"state": "working", "share": 0.0, "error": None}

        def work():
            try:
                n = look_import.bring_in(at / "import", at / "scan", lambda v: state.update(share=round(v, 2)))
                state.update(state="read", share=1.0, pictures=n)
            except ValueError as e:
                state.update(state="failed", error=str(e))
            except Exception:
                log.exception("reading the recording for %s", at)
                state.update(state="failed", error="the recording couldn't be read; details are in the server window")
            finally:
                shutil.rmtree(at / "import", ignore_errors=True)             # the film is large, and only its pictures are needed
        threading.Thread(target=work, daemon=True).start()
        return {"ok": True}

    @r.get("/scan/pictures")
    async def scan_pictures(name: str = "main"):
        """Where each picture of the scan was taken, in the phone's own metres, to draw the walk."""
        at = folder(name) / "scan"
        def lean(p):                    # quarter turns that put the picture upright: phones film sideways when held upright
            up = look.rot(p[3:])[1]
            return round(math.atan2(-up[0], up[1]) / (math.pi / 2)) % 4
        return [{"n": int(f.stem), "x": p[0], "z": p[2], "turn": lean(p)} for f in sorted(at.glob("*.json")) for p in [json.loads(f.read_text(encoding="utf-8"))["pose"]]]

    @r.get("/scan/picture/{number}.jpg")
    async def scan_jpeg(number: int, name: str = "main"):
        f = folder(name) / "scan" / f"{number:04d}.jpg"
        if not f.exists():
            raise HTTPException(404, "no such picture")
        return FileResponse(f, headers={"Cache-Control": "no-store"})

    @r.post("/scan/finish")
    async def scan_finish(body: FinishIn, name: str = "main"):
        able()
        at = folder(name)
        if (_builds.get(at) or {}).get("state") == "working":
            raise HTTPException(409, "the last scan is still being worked on")
        numbers = sorted(int(f.stem) for f in (at / "scan").glob("*.json"))
        if len(numbers) < 12:
            raise HTTPException(409, "the scan has too few pictures")
        width, aspect = plan()
        state = _builds[at] = {"state": "working", "share": 0.0, "error": None}

        def work():
            try:
                frames = [json.loads((at / "scan" / f"{n:04d}.json").read_text(encoding="utf-8")) | {"jpeg": (at / "scan" / f"{n:04d}.jpg").read_bytes()} for n in numbers]
                spots = [{"i": min(range(len(numbers)), key=lambda k: abs(numbers[k] - s.i)), "x": s.x, "y": s.y} for s in body.spots]
                ai, poses = look_ai.available(), []
                look.Map(look.build(frames, spots, width, aspect, lambda v: state.update(share=round(v * (.4 if ai else 1), 2)), poses.extend)).save(at / "map.npz")
                (at / "ai.npz").unlink(missing_ok=True)                  # it belonged to the scan before
                if ai:
                    look_ai.build(frames, poses, lambda v: state.update(share=round(.4 + .6 * v, 2))).save(at / "ai.npz")
                state.update(state="done", share=1.0)
            except ValueError as e:                    # something the person scanning can put right
                state.update(state="failed", error=str(e))
            except Exception:
                log.exception("building the map for %s", at)
                state.update(state="failed", error="the map couldn't be made; details are in the server window")
        threading.Thread(target=work, daemon=True).start()
        return {"ok": True}

    return r
