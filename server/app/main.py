"""Plinkmind Audience Flow site server: one service for the visitor app, gate scanners and control room."""
import asyncio
import io
import json
import logging
import re
from contextlib import asynccontextmanager
from contextvars import ContextVar

import segno
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response, StreamingResponse
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import config, crowd, db, devices, look_api, look_watch, report, scans
from . import tickets as tk
from .events import Broker
from .simulator import Simulator

log = logging.getLogger("heritageflow")
SNAPSHOT_EVERY = 2      # seconds between dashboard updates


class Site:
    """One site while the server runs: its database, content, live-update hubs and simulator."""

    def __init__(self, conn, content: dict, signer):
        self.db, self.site, self.signer = conn, content, signer
        self.id = content["site"]["id"]
        self.broker = Broker()          # manager screens
        self.vbroker = Broker()         # visitor phones
        self.sim = Simulator(conn, signer, content)


# The site the current request (or background loop) is about; set from the address by SiteFromAddress.
_current: ContextVar[Site | None] = ContextVar("site", default=None)


def here() -> Site:
    s = _current.get() or app.state.only
    if s is None:                       # several sites run here and the address doesn't say which one
        raise HTTPException(404, "choose a site: addresses start with the site's id, e.g. /campus/api/site")
    return s


async def _monitor_loop(site: Site):
    """Every 2 s: work out zone levels, open/close alerts, push a snapshot to open dashboards."""
    _current.set(site)
    n = 0
    while True:
        try:
            now = db.local_now()
            snap = _snapshot(now, update=True)
            site.broker.publish("snapshot", snap)
            for a in snap["new_alerts"]:
                site.broker.publish("alert", a)
            if site.vbroker.listeners:
                site.vbroker.publish("crowd", crowd.visitor_crowd(site.db, site.site, now))
            n += 1
            if n % 30 == 0:                      # about once a minute
                with site.db:
                    crowd.prune_pings(site.db, now)
                    report.record(site.db, snap)          # counts per zone for the daily report
                if n % 1800 == 0:                    # about once an hour
                    with site.db:
                        report.prune(site.db, now)
                        devices.prune(site.db, now)
        except Exception:                         # keep the control room alive whatever happens
            log.exception("monitor loop (%s)", site.id)
        await asyncio.sleep(SNAPSHOT_EVERY)


def _snapshot(now, update: bool = False) -> dict:
    s = here()
    snap = crowd.dashboard(s.db, s.site, now, s.sim.status(), update=update)
    snap["phones"] = s.sim.phone_markers()
    snap["demo"] = config.DEMO                      # whether the control room offers the demo controls
    return snap


async def _sim_loop(site: Site):
    while True:
        try:
            now = db.local_now()
            site.sim.tick(now, 1.0)
            site.sim.tick_phones(now, 1.0)        # real phones walk even when the crowd simulation is paused
        except Exception:
            log.exception("simulator (%s)", site.id)
        await asyncio.sleep(1.0)


def _open_site(site_file, db_path, signer) -> Site:
    conn = db.connect(db_path)
    db.init_schema(conn)
    db.load_site(conn, site_file)
    db.clear_simulated(conn)
    return Site(conn, db.site_bundle(conn), signer)


@asynccontextmanager
async def lifespan(app: FastAPI):
    signer = tk.Signer(config.KEY_PATH)
    if config.ALL_SITES:                # every site in data/sites.json, each under its own path: /campus/, /jaigarh/...
        opened = [_open_site(config.DATA_DIR / s["site_file"], str(config.DATA_DIR / s["db"]), signer)
                  for s in config.listed_sites()]
        app.state.only = None
    else:                               # one site; its pages are at /visitor/, /manager/... (and also under its id)
        opened = [_open_site(config.SITE_FILE, config.DB_PATH, signer)]
        app.state.only = opened[0]
    app.state.sites = {s.id: s for s in opened}
    tasks = []
    if config.BACKGROUND:
        for s in opened:
            if config.SIM_AUTOSTART:
                s.sim.start(db.local_now())
            tasks += [asyncio.create_task(_monitor_loop(s)), asyncio.create_task(_sim_loop(s)), asyncio.create_task(asyncio.to_thread(look_routes.prepare, s.id))]
    yield
    for t in tasks:
        t.cancel()
    for s in opened:
        s.db.close()


app = FastAPI(title="Plinkmind Audience Flow", lifespan=lifespan)
# compress pages, scripts and data (the live crowd stream is left alone by this middleware)
app.add_middleware(GZipMiddleware, minimum_size=1000)


APP_PAGES = ("/visitor", "/manager", "/scanner", "/setup", "/start")


@app.middleware("http")
async def fresh_app_code(request: Request, call_next):
    """The apps' own pages, scripts and styles: browsers must check for a newer version every time (a quick
    "not modified" reply when nothing changed). Without this, phones kept running an old app after an update."""
    path = request.scope["path"].removeprefix(request.scope.get("root_path", ""))    # before a page folder changes it
    response = await call_next(request)
    if (path == "/" or path.startswith(APP_PAGES)) and "cache-control" not in response.headers:
        response.headers["Cache-Control"] = "no-cache"
    return response


class SiteFromAddress:
    """/campus/visitor/ is the visitor app of the site "campus". The first part of the address picks the site, and the
    rest is handled as if the site ran alone. root_path is the standard way to say "this app lives under a prefix"."""

    def __init__(self, asgi):
        self.asgi = asgi

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.asgi(scope, receive, send)
        first, _, rest = scope["path"].removeprefix("/").partition("/")
        site = app.state.sites.get(first)
        if site:
            if not rest:                                       # /campus: its visitor app
                return await RedirectResponse(f"/{first}/visitor/")(scope, receive, send)
            scope = dict(scope, root_path=f"/{first}")
        elif app.state.only is None and scope["path"].startswith(APP_PAGES):
            # an old address without a site: choose one. Files get a "not found", which also makes a phone drop the
            # copy of the app it saved when each site had its own port.
            page = "." not in scope["path"].rsplit("/", 1)[-1]
            return await (RedirectResponse("/") if page else Response(status_code=404))(scope, receive, send)
        token = _current.set(site)
        try:
            await self.asgi(scope, receive, send)
        finally:
            _current.reset(token)


app.add_middleware(SiteFromAddress)             # added last, so it runs first


def _conn():
    return here().db


def _site_id() -> str:
    return here().id


# ---------------------------------------------------------------- site
@app.get("/api/health")
async def health():
    s = _current.get() or app.state.only
    if s is None:
        return {"status": "ok", "sites": list(app.state.sites), "time": db.now()}
    row = s.db.execute("SELECT id, content_version FROM site").fetchone()
    return {"status": "ok", "site": row["id"], "content_version": row["content_version"], "time": db.now()}


@app.get("/api/site")
async def site():
    """Site content: zones, gates, monuments, places. The apps cache this for offline use."""
    return db.site_bundle(_conn())


@app.get("/api/sites")
async def sites():
    """Every site this server runs, for the Sites page. "path" goes in front of /visitor/, /manager/, /scanner/, /setup/."""
    taglines = {s["id"]: s["tagline"] for s in config.listed_sites()}
    current = _current.get() or app.state.only
    return {"current": current.id if current else None,
            "sites": [{"id": s.id, "name": s.site["site"]["name"], "tagline": taglines.get(s.id, ""),
                       "path": "" if s is app.state.only else f"/{s.id}", "image": s.site["site"]["map"]["image"],
                       "hours": s.site["site"].get("opening_hours")} for s in app.state.sites.values()]}


@app.get("/visitor/manifest.webmanifest")
async def visitor_manifest(request: Request):
    """'Add to home screen' details, named after this site."""
    start = request.scope.get("root_path", "") + "/visitor/"
    name = here().site["site"]["name"]
    return JSONResponse({"name": f"{name} · Audience Flow", "short_name": name, "id": start, "start_url": start,
                         "scope": start, "display": "standalone", "background_color": "#faf6ef",
                         "theme_color": "#14213d",
                         "icons": [{"src": "icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any"}]},
                        media_type="application/manifest+json")


@app.get("/api/explore")
async def explore():
    """'Before you arrive' guide for the site's district: ODOP product, GI crafts, artisan shops (demo data).
    The site file names its district ("district": "chittorgarh"); sites without one use Jaipur."""
    district = re.sub(r"[^a-z]", "", str(here().site["site"].get("district", "jaipur")).lower()) or "jaipur"
    f = config.DATA_DIR / f"explore_{district}.json"
    if not f.exists():
        f = config.DATA_DIR / "explore_jaipur.json"
    return json.loads(f.read_text(encoding="utf-8"))


# ---------------------------------------------------------------- visitors and tickets
class VisitorIn(BaseModel):
    id: str = Field(description="random ID made on the phone; no personal data")
    location_opt_in: bool = False


class TicketIn(BaseModel):
    visitor_id: str
    ticket_type: str = "standard"


@app.post("/api/visitors")
async def create_visitor(body: VisitorIn):
    conn = _conn()
    try:
        with conn:
            tk.ensure_visitor(conn, body.id, db.now(), location_opt_in=body.location_opt_in)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return dict(conn.execute("SELECT id, location_opt_in, created_at FROM visitors WHERE id = ?", (body.id,)).fetchone())


@app.post("/api/tickets")
async def create_ticket(body: TicketIn):
    conn = _conn()
    if not conn.execute("SELECT 1 FROM visitors WHERE id = ?", (body.visitor_id,)).fetchone():
        raise HTTPException(404, "unknown visitor: register first")
    now = db.local_now()
    with conn:
        t = tk.issue_ticket(conn, here().signer, _site_id(), body.visitor_id, now.date().isoformat(),
                            db.iso(now), body.ticket_type)
    return t


@app.get("/api/tickets/{ticket_id}")
async def get_ticket(ticket_id: str):
    row = _conn().execute("SELECT id, visit_date, ticket_type, status, qr_payload AS qr, issued_at, code FROM tickets"
                          " WHERE id = ?", (ticket_id,)).fetchone()
    if not row:
        raise HTTPException(404, "unknown ticket")
    row = dict(row)
    if not row["code"]:                        # a pass from before gate codes existed
        row["code"] = tk.new_code(_conn(), row["visit_date"])
        with _conn() as conn:
            conn.execute("UPDATE tickets SET code = ? WHERE id = ?", (row["code"], ticket_id))
    gate = _conn().execute("SELECT gate_id FROM scans WHERE ticket_id = ? AND direction = 'entry' AND result = 'accepted'"
                           " ORDER BY id DESC LIMIT 1", (ticket_id,)).fetchone()
    return row | {"entry_gate": gate["gate_id"] if gate else None}      # where the visitor stands just after the scan


def _qr_svg(text: str, dark: str = "#14213d", error: str = "m", cache: bool = True) -> Response:
    """cache=False for QR codes that contain this laptop's address: the address changes with the Wi-Fi, and a
    browser that kept yesterday's image would show a code that no longer opens."""
    buf = io.BytesIO()
    # border=4: the full white margin the QR standard asks for; cameras find codes much more easily with it
    segno.make(text, error=error).save(buf, kind="svg", scale=8, border=4, dark=dark, xmldecl=False)
    return Response(buf.getvalue(), media_type="image/svg+xml",
                    headers={"Cache-Control": "max-age=86400" if cache else "no-store"})


@app.get("/api/tickets/{ticket_id}/qr.svg")
async def ticket_qr(ticket_id: str):
    """The ticket as a QR image. The phone stores it, so it shows even with no Wi-Fi."""
    row = _conn().execute("SELECT qr_payload FROM tickets WHERE id = ?", (ticket_id,)).fetchone()
    if not row:
        raise HTTPException(404, "unknown ticket")
    # pure black on white, low error-correction level = fewest, biggest squares: easiest to read off a phone screen
    return _qr_svg(row["qr_payload"], dark="#000000", error="l")


@app.get("/api/visitors/{visitor_id}/ticket")
async def visitor_ticket(visitor_id: str):
    """Today's ticket for this phone (lets the app recover its ticket after a refresh)."""
    row = _conn().execute(
        "SELECT id, visit_date, ticket_type, status, qr_payload AS qr, issued_at, code FROM tickets"
        " WHERE visitor_id = ? AND visit_date = ? ORDER BY issued_at DESC LIMIT 1",
        (visitor_id, db.local_now().date().isoformat())).fetchone()
    if not row:
        raise HTTPException(404, "no ticket today")
    return dict(row)


class VisitorPatch(BaseModel):
    location_opt_in: bool


@app.patch("/api/visitors/{visitor_id}")
async def update_visitor(visitor_id: str, body: VisitorPatch):
    with _conn() as conn:
        n = conn.execute("UPDATE visitors SET location_opt_in = ? WHERE id = ?",
                         (int(body.location_opt_in), visitor_id)).rowcount
        if not body.location_opt_in:                  # switching off also forgets where they have been
            conn.execute("DELETE FROM pings WHERE visitor_id = ?", (visitor_id,))
    if not n:
        raise HTTPException(404, "unknown visitor")
    return {"id": visitor_id, "location_opt_in": body.location_opt_in}


@app.delete("/api/visitors/{visitor_id}")
async def delete_visitor(visitor_id: str):
    """'Delete my data': remove the visitor and their location history; the ticket stays only as an anonymous count."""
    conn = _conn()
    with conn:
        pings = conn.execute("SELECT COUNT(*) FROM pings WHERE visitor_id = ?", (visitor_id,)).fetchone()[0]
        n = conn.execute("DELETE FROM visitors WHERE id = ?", (visitor_id,)).rowcount   # pings go too; tickets lose the link
        if not n:
            raise HTTPException(404, "unknown visitor")
        conn.execute("INSERT INTO deletion_log (deleted_at, rows_removed) VALUES (?, ?)", (db.now(), 1 + pings))
    here().sim.remove_phone(visitor_id)
    return {"deleted": True}


class PingIn(BaseModel):
    visitor_id: str
    x: float
    y: float
    method: str = Field(default="im_here", pattern="^(gps|im_here)$")


@app.post("/api/pings")
async def ping(body: PingIn):
    try:
        with _conn() as conn:
            zone = crowd.add_ping(conn, here().site, body.visitor_id, body.x, body.y, body.method, db.now())
    except LookupError as e:
        raise HTTPException(404, str(e))
    except PermissionError as e:
        raise HTTPException(403, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))
    return {"zone": zone}


def _lan_ip() -> str | None:
    """The laptop's address on the Wi-Fi: HF_PUBLIC_HOST if set, else the address of the main network route."""
    import os
    import socket
    if os.environ.get("HF_PUBLIC_HOST"):
        return os.environ["HF_PUBLIC_HOST"]
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))        # nothing is sent; this just asks which network card would be used
        ip = s.getsockname()[0]
        return None if ip.startswith(("127.", "0.")) else ip
    except OSError:
        return None
    finally:
        s.close()


def _public_base(request: Request) -> str:
    """Address phones should use, up to and including the site's own path. A page opened as 'localhost' on the laptop must not put 'localhost' in QR codes."""
    host = request.url.hostname or ""
    port = request.url.port
    if host in ("localhost", "127.0.0.1", "::1") and (ip := _lan_ip()):
        host = ip
    return f"{request.url.scheme}://{host}{':' + str(port) if port else ''}{request.scope.get('root_path', '')}"


def _plaque_url(request: Request, monument_id: str) -> str:
    return f"{_public_base(request)}/visitor/?plaque={monument_id}#/monument/{monument_id}"


@app.get("/api/monuments/{monument_id}/plaque.svg")
async def monument_plaque(monument_id: str, request: Request):
    """QR for the printed plaque next to a monument: opens its story in the visitor app."""
    if not _conn().execute("SELECT 1 FROM monuments WHERE id = ?", (monument_id,)).fetchone():
        raise HTTPException(404, "unknown monument")
    return _qr_svg(_plaque_url(request, monument_id), cache=False)


@app.get("/api/monuments/{monument_id}/plaque-url")
async def monument_plaque_url(monument_id: str, request: Request):
    return {"url": _plaque_url(request, monument_id)}


@app.get("/api/link-qr.svg")
async def link_qr(request: Request, path: str = "/visitor/"):
    """QR that opens one of the demo apps on this server (for posters and the setup page)."""
    if not path.startswith("/") or len(path) > 200:
        raise HTTPException(400, "path must start with /")
    return _qr_svg(_public_base(request) + path, cache=False)


@app.get("/api/server-addresses")
async def server_addresses(request: Request):
    """This laptop's network addresses, so the setup page can point phones at the right one."""
    import socket
    ips = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except socket.gaierror:
        pass
    ips = sorted(ip for ip in ips if not ip.startswith(("127.", "169.254.")))
    port = request.url.port
    return {"addresses": [f"{request.url.scheme}://{ip}{':' + str(port) if port else ''}{request.scope.get('root_path', '')}"
                          for ip in ips],
            "qr_base": _public_base(request)}


@app.get("/setup/ca.crt")
async def setup_ca():
    """Our local certificate authority, for installing on the site's phones (public part only)."""
    path = config.CERT_DIR / "ca.crt"
    if not path.exists():
        raise HTTPException(404, "run tools/make_certs.py first")
    return Response(path.read_bytes(), media_type="application/x-x509-ca-cert",
                    headers={"Content-Disposition": 'attachment; filename="AudienceFlow-site-CA.crt"'})


@app.get("/api/public-key")
async def public_key():
    """Scanners download this once, then check tickets offline."""
    return {"alg": "Ed25519", "key": here().signer.public_key_b64, "site": _site_id(),
            "date": db.local_now().date().isoformat()}


# ---------------------------------------------------------------- gates
class ScanIn(BaseModel):
    scanner_id: str
    direction: str = Field(pattern="^(entry|exit)$")
    qr: str
    scanned_at: str | None = None


class ScanBatchIn(BaseModel):
    scans: list[ScanIn]


def _publish(event, data):
    here().broker.publish(event, data)


EMERGENCY_STOP = "Emergency: entry is stopped. Don't let anyone in; let people out."


@app.post("/api/scans")
async def scan(body: ScanIn):
    return _scan(body)


def _scan(body: ScanIn) -> dict:
    conn = _conn()
    now = db.now()
    if body.direction == "entry" and (em := crowd.emergency(conn)):
        # not recorded as a ticket problem: the pass is fine, the site is being emptied
        with conn:
            scans.heartbeat(conn, body.scanner_id, now)
        return {"result": "rejected", "reason": None, "message": EMERGENCY_STOP, "emergency": em,
                "direction": "entry", "scanner_id": body.scanner_id, "scanned_at": body.scanned_at or now}
    try:
        with conn:
            r = scans.process_scan(conn, here().signer.public_key, _site_id(), body.scanner_id, body.direction,
                                   body.qr, body.scanned_at or now, now)
            scans.heartbeat(conn, body.scanner_id, now)
    except scans.ScanError as e:
        raise HTTPException(400, str(e))
    _publish("scan", r)
    _after_scan(r)
    return r


def _after_scan(r: dict) -> None:
    """A real phone came in (or left): start (or stop) its simulated walk around the fort."""
    if not config.PHONE_WALKS or r["result"] != "accepted" or not r.get("ticket_id"):
        return
    row = _conn().execute("SELECT visitor_id, source FROM tickets WHERE id = ?", (r["ticket_id"],)).fetchone()
    if not row or row["source"] != "real" or not row["visitor_id"]:
        return
    if r["direction"] == "entry":
        here().sim.add_phone(row["visitor_id"])
    else:
        here().sim.remove_phone(row["visitor_id"])


@app.get("/api/visitors/{visitor_id}/position")
async def visitor_position(visitor_id: str):
    """Where this phone is on the fort map (simulated walk in the demo)."""
    pos = here().sim.phone_position(visitor_id)
    if not pos:
        raise HTTPException(404, "not walking inside the fort")
    return pos | {"simulated": True}


@app.post("/api/scans/batch")
async def scan_batch(body: ScanBatchIn):
    """Upload scans a scanner saved while the network was down."""
    return _scan_batch(body)


def _scan_batch(body: ScanBatchIn) -> dict:
    conn = _conn()
    now = db.now()
    try:
        with conn:
            results = scans.process_batch(conn, here().signer.public_key, _site_id(),
                                          [s.model_dump() | {"scanned_at": s.scanned_at or now} for s in body.scans], now)
            for sid in {s.scanner_id for s in body.scans}:
                scans.heartbeat(conn, sid, now)
    except scans.ScanError as e:
        raise HTTPException(400, str(e))
    for r in results:
        _publish("scan", r)
        _after_scan(r)
    return {"results": results}


@app.post("/api/scanners/{scanner_id}/heartbeat")
async def scanner_heartbeat(scanner_id: str):
    conn = _conn()
    try:
        with conn:
            scans.heartbeat(conn, scanner_id, db.now())
    except scans.ScanError as e:
        raise HTTPException(404, str(e))
    return {"ok": True, "emergency": crowd.emergency(conn)}


@app.get("/api/occupancy")
async def occupancy():
    conn = _conn()
    now = db.local_now()
    today = now.date().isoformat()
    return scans.occupancy(conn, today) | {"scanners": scans.scanner_status(conn, now, today), "time": db.iso(now)}


# ---------------------------------------------------------------- on-site hardware (docs/HARDWARE.md)
async def _device(authorization: str | None = Header(default=None)):
    """Every device request carries the key made by tools/devices.py."""
    d = devices.authenticate(_conn(), authorization)
    if d is None:
        raise HTTPException(401, "unknown device or wrong key", headers={"WWW-Authenticate": "Bearer"})
    return d


async def _gate_device(d=Depends(_device)):
    if d["kind"] != "gate":
        raise HTTPException(403, "this device is not a gate")
    return d


class ReadingIn(BaseModel):
    message_id: str = Field(min_length=1, max_length=64, description="unique per device; reuse it when re-sending")
    at: str | None = Field(default=None, max_length=40, description="when it was measured (ISO); default: now")
    count: int | None = Field(default=None, ge=0, le=100_000)
    people_in: int | None = Field(default=None, alias="in", ge=0, le=10_000)
    people_out: int | None = Field(default=None, alias="out", ge=0, le=10_000)


class ReadingsIn(BaseModel):
    readings: list[ReadingIn] = Field(min_length=1, max_length=500)


def _device_state() -> dict:
    """What devices need to know: gates stop entry on hold or emergency; signs and speakers show the message."""
    em = crowd.emergency(_conn())
    return {"time": db.now(), "emergency": em,
            "entry_on_hold": em is not None or any(a["kind"] == "hold_entry" for a in crowd.active_actions(_conn()))}


@app.post("/api/device/readings")
async def device_readings(body: ReadingsIn, d=Depends(_device)):
    """Counts from a sensor: one or many (after a network gap). Safe to send again."""
    try:
        with _conn() as conn:
            results = devices.add_readings(conn, d, [r.model_dump(by_alias=True) for r in body.readings], db.local_now())
    except devices.DeviceError as e:
        raise HTTPException(403, str(e))
    return {"results": results} | _device_state()


@app.post("/api/device/heartbeat")
async def device_heartbeat(d=Depends(_device)):
    """'I'm alive', at least every 30 s when there is nothing else to send."""
    with _conn() as conn:
        devices.heartbeat(conn, d["id"], db.now())
        if d["kind"] == "gate":
            scans.heartbeat(conn, d["scanner_id"], db.now())
    return {"ok": True} | _device_state()


class DeviceScanIn(BaseModel):
    direction: str = Field(pattern="^(entry|exit)$")
    qr: str = Field(max_length=2000)


class SavedScanIn(DeviceScanIn):
    scanned_at: str = Field(max_length=40)


class SavedScansIn(BaseModel):
    scans: list[SavedScanIn] = Field(min_length=1, max_length=500)


@app.post("/api/device/scan")
async def device_scan(body: DeviceScanIn, d=Depends(_gate_device)):
    """A ticket at a turnstile or fixed reader. Open the barrier only when "open" is true."""
    with _conn() as conn:
        devices.heartbeat(conn, d["id"], db.now())
        scans.heartbeat(conn, d["scanner_id"], db.now())
    state = _device_state()
    if body.direction == "entry" and state["entry_on_hold"] and not state["emergency"]:
        # the ticket isn't touched, so it still works when staff release the hold
        return {"open": False, "result": "held", "reason": None, "message": "Entry is on hold. Please wait."} | state
    r = _scan(ScanIn(scanner_id=d["scanner_id"], direction=body.direction, qr=body.qr))
    # in an emergency nobody is kept in by a ticket problem
    opens = r["result"] == "accepted" or (body.direction == "exit" and state["emergency"] is not None)
    return {"open": opens, "result": r["result"], "reason": r["reason"], "message": r["message"]} | state


@app.post("/api/device/scans/batch")
async def device_scans_batch(body: SavedScansIn, d=Depends(_gate_device)):
    """Scans a gate device decided by itself while the network was down (it checks tickets with /api/public-key)."""
    now = db.local_now()
    try:
        saved = [ScanIn(scanner_id=d["scanner_id"], direction=s.direction, qr=s.qr,
                        scanned_at=db.iso(devices.site_time(s.scanned_at, now))) for s in body.scans]
    except devices.DeviceError as e:
        raise HTTPException(400, str(e).replace("at ", "scanned_at ", 1))
    with _conn() as conn:
        devices.heartbeat(conn, d["id"], db.iso(now))
    return _scan_batch(ScanBatchIn(scans=saved))


# ---------------------------------------------------------------- manager: live picture, alerts, actions
@app.get("/api/dashboard")
async def dashboard():
    """One snapshot of everything (the stream below sends the same thing every 2 s)."""
    return _snapshot(db.local_now())


def _sse(request: Request, broker: Broker, first_event: str, first_data) -> StreamingResponse:
    q = broker.subscribe()

    async def gen():
        try:
            yield "retry: 2000\n\n"
            yield f"event: {first_event}\ndata: {json.dumps(first_data, separators=(',', ':'))}\n\n"
            while not await request.is_disconnected():
                try:
                    yield await asyncio.wait_for(q.get(), timeout=15)
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            broker.unsubscribe(q)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/api/stream/manager")
async def stream_manager(request: Request):
    """Server-Sent Events: 'snapshot' every 2 s, plus 'scan' and 'alert' as they happen."""
    first = _snapshot(db.local_now())
    return _sse(request, here().broker, "snapshot", first)


@app.get("/api/stream/visitor")
async def stream_visitor(request: Request):
    """Server-Sent Events for phones: 'crowd' (levels + advice) every 2 s."""
    return _sse(request, here().vbroker, "crowd", crowd.visitor_crowd(_conn(), here().site, db.local_now()))


@app.get("/api/crowd")
async def crowd_for_visitors():
    return crowd.visitor_crowd(_conn(), here().site, db.local_now())


@app.post("/api/alerts/{alert_id}/ack")
async def ack_alert(alert_id: int):
    with _conn() as conn:
        if not crowd.acknowledge(conn, alert_id, db.now()):
            raise HTTPException(404, "unknown or already acknowledged")
    return {"ok": True}


class ActionIn(BaseModel):
    kind: str
    payload: dict = {}


@app.get("/api/actions/active")
async def actions_active():
    return crowd.active_actions(_conn())


@app.post("/api/actions")
async def action_start(body: ActionIn):
    if body.kind == "recommend_zone" and body.payload.get("zone") not in {z["id"] for z in here().site["zones"]}:
        raise HTTPException(400, "recommend_zone needs a valid zone")
    if body.kind == "one_way":
        edges = {tuple(e) for e in (here().site.get("paths") or {}).get("edges", [])}
        a, b = body.payload.get("from"), body.payload.get("to")
        if (a, b) not in edges and (b, a) not in edges:
            raise HTTPException(400, "one_way needs two neighbouring walkway points (from, to)")
    try:
        with _conn() as conn:
            a = crowd.start_action(conn, body.kind, body.payload, db.now())
    except ValueError as e:
        raise HTTPException(400, str(e))
    here().broker.publish("action", a)
    here().vbroker.publish("crowd", crowd.visitor_crowd(_conn(), here().site, db.local_now()))
    return a


@app.post("/api/actions/{action_id}/end")
async def action_end(action_id: int):
    with _conn() as conn:
        if not crowd.end_action(conn, action_id, db.now()):
            raise HTTPException(404, "no such active action")
    here().broker.publish("action_end", {"id": action_id})
    here().vbroker.publish("crowd", crowd.visitor_crowd(_conn(), here().site, db.local_now()))
    return {"ok": True}


# ---------------------------------------------------------------- demo control (presenter only)
async def _demo_only():
    """On a real site these don't exist: anyone on the Wi-Fi could fake a crowd or wipe the day."""
    if not config.DEMO:
        raise HTTPException(404, "demo controls are off (start with HF_DEMO=1)")


class ScenarioIn(BaseModel):
    name: str = Field(pattern="^(normal|festival_rush|gate_offline)$")


class SimIn(BaseModel):
    action: str = Field(pattern="^(start|stop)$")


app.include_router(look_watch.router(here, look_api.jpeg))   # watching a phone test, from this computer only
look_routes = look_api.router(here)
app.include_router(look_routes)          # finding a phone from its camera: /api/look/...


# ---------------------------------------------------------------- daily report
def _report_date(date: str | None) -> str:
    d = date or db.local_now().date().isoformat()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", d):
        raise HTTPException(400, "date must be YYYY-MM-DD")
    return d


@app.get("/api/report")
async def daily_report(date: str | None = None, sim: bool = False):
    """One day at the site: gate totals, hourly entries/exits, people per zone over the day."""
    return report.daily(_conn(), here().site, _report_date(date), include_sim=sim)


def _csv(text: str, name: str) -> Response:
    return Response(text, media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


@app.get("/api/report/minutes.csv")
async def report_minutes_csv(date: str | None = None, sim: bool = False):
    d = _report_date(date)
    return _csv(report.minutes_csv(_conn(), here().site, d, sim), f"{_site_id()}_{d}_people_per_minute.csv")


@app.get("/api/report/scans.csv")
async def report_scans_csv(date: str | None = None, sim: bool = False):
    d = _report_date(date)
    return _csv(report.scans_csv(_conn(), d, sim), f"{_site_id()}_{d}_gate_scans.csv")


@app.get("/api/demo/status", dependencies=[Depends(_demo_only)])
async def demo_status():
    return here().sim.status()


@app.post("/api/demo/sim", dependencies=[Depends(_demo_only)])
async def demo_sim(body: SimIn):
    sim = here().sim
    sim.start(db.local_now()) if body.action == "start" else sim.stop()
    return sim.status()


@app.post("/api/demo/scenario", dependencies=[Depends(_demo_only)])
async def demo_scenario(body: ScenarioIn):
    sim = here().sim
    sim.set_scenario(body.name)
    if not sim.running:
        sim.start(db.local_now())
    with _conn() as conn:
        conn.execute("INSERT INTO audit_log (at, actor, action, detail_json) VALUES (?, 'demo', 'scenario', ?)",
                     (db.now(), json.dumps({"name": body.name})))
    return sim.status()


@app.post("/api/demo/reset", dependencies=[Depends(_demo_only)])
async def demo_reset():
    """Back to an empty fort: stops the simulator and wipes visitors, tickets, scans, alerts and actions."""
    here().sim.reset()
    db.reset_operational(_conn())
    return here().sim.status()


@app.get("/")
async def root():
    """Sites page: every site in one list (each has its own visitor app, gate scanner and control room)."""
    return FileResponse(config.WEB_DIR / "start" / "index.html")


# Web apps (plain HTML/JS, no build step, all files served locally so nothing needs the internet)
app.mount("/visitor", StaticFiles(directory=config.WEB_DIR / "visitor", html=True), name="visitor")
app.mount("/manager", StaticFiles(directory=config.WEB_DIR / "manager", html=True), name="manager")
app.mount("/scanner", StaticFiles(directory=config.WEB_DIR / "scanner", html=True), name="scanner")
app.mount("/setup", StaticFiles(directory=config.WEB_DIR / "setup", html=True), name="setup")
app.mount("/static/shared", StaticFiles(directory=config.WEB_DIR / "shared"), name="shared")
