"""HeritageFlow XR demo server: one service for the visitor app, gate scanners and manager website."""
import asyncio
import json
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import config, crowd, db, scans
from . import tickets as tk
from .events import Broker
from .simulator import Simulator

log = logging.getLogger("heritageflow")
SNAPSHOT_EVERY = 2      # seconds between dashboard updates


async def _monitor_loop(app: FastAPI):
    """Every 2 s: work out zone levels, open/close alerts, push a snapshot to open dashboards."""
    n = 0
    while True:
        try:
            now = db.local_now()
            snap = crowd.dashboard(app.state.db, app.state.site, now, app.state.sim.status())
            app.state.broker.publish("snapshot", snap)
            for a in snap["new_alerts"]:
                app.state.broker.publish("alert", a)
            n += 1
            if n % 30 == 0:                      # about once a minute
                with app.state.db:
                    crowd.prune_pings(app.state.db, now)
        except Exception:                         # keep the control room alive whatever happens
            log.exception("monitor loop")
        await asyncio.sleep(SNAPSHOT_EVERY)


async def _sim_loop(app: FastAPI):
    while True:
        try:
            app.state.sim.tick(db.local_now(), 1.0)
        except Exception:
            log.exception("simulator")
        await asyncio.sleep(1.0)


@asynccontextmanager
async def lifespan(app: FastAPI):
    conn = db.connect()
    db.init_schema(conn)
    db.load_site(conn)
    db.clear_simulated(conn)
    app.state.db = conn
    app.state.site = db.site_bundle(conn)
    app.state.signer = tk.Signer(config.KEY_PATH)
    app.state.broker = Broker()
    app.state.sim = Simulator(conn, app.state.signer, app.state.site)
    tasks = []
    if config.BACKGROUND:
        if config.SIM_AUTOSTART:
            app.state.sim.start(db.local_now())
        tasks = [asyncio.create_task(_monitor_loop(app)), asyncio.create_task(_sim_loop(app))]
    yield
    for t in tasks:
        t.cancel()
    conn.close()


app = FastAPI(title="HeritageFlow XR demo", lifespan=lifespan)


def _conn():
    return app.state.db


def _site_id() -> str:
    return app.state.site["site"]["id"]


# ---------------------------------------------------------------- site
@app.get("/api/health")
async def health():
    row = _conn().execute("SELECT id, content_version FROM site").fetchone()
    return {"status": "ok", "site": row["id"], "content_version": row["content_version"], "time": db.now()}


@app.get("/api/site")
async def site():
    """Site content: zones, gates, monuments, places. The apps cache this for offline use."""
    return db.site_bundle(_conn())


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
        t = tk.issue_ticket(conn, app.state.signer, _site_id(), body.visitor_id, now.date().isoformat(),
                            db.iso(now), body.ticket_type)
    return t


@app.get("/api/tickets/{ticket_id}")
async def get_ticket(ticket_id: str):
    row = _conn().execute("SELECT id, visit_date, ticket_type, status, qr_payload AS qr, issued_at FROM tickets"
                          " WHERE id = ?", (ticket_id,)).fetchone()
    if not row:
        raise HTTPException(404, "unknown ticket")
    return dict(row)


@app.get("/api/public-key")
async def public_key():
    """Scanners download this once, then check tickets offline."""
    return {"alg": "Ed25519", "key": app.state.signer.public_key_b64, "site": _site_id(),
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
    broker = getattr(app.state, "broker", None)
    if broker:
        broker.publish(event, data)


@app.post("/api/scans")
async def scan(body: ScanIn):
    conn = _conn()
    now = db.now()
    try:
        with conn:
            r = scans.process_scan(conn, app.state.signer.public_key, _site_id(), body.scanner_id, body.direction,
                                   body.qr, body.scanned_at or now, now)
            scans.heartbeat(conn, body.scanner_id, now)
    except scans.ScanError as e:
        raise HTTPException(400, str(e))
    _publish("scan", r)
    return r


@app.post("/api/scans/batch")
async def scan_batch(body: ScanBatchIn):
    """Upload scans a scanner saved while the network was down."""
    conn = _conn()
    now = db.now()
    try:
        with conn:
            results = scans.process_batch(conn, app.state.signer.public_key, _site_id(),
                                          [s.model_dump() | {"scanned_at": s.scanned_at or now} for s in body.scans], now)
            for sid in {s.scanner_id for s in body.scans}:
                scans.heartbeat(conn, sid, now)
    except scans.ScanError as e:
        raise HTTPException(400, str(e))
    for r in results:
        _publish("scan", r)
    return {"results": results}


@app.post("/api/scanners/{scanner_id}/heartbeat")
async def scanner_heartbeat(scanner_id: str):
    conn = _conn()
    try:
        with conn:
            scans.heartbeat(conn, scanner_id, db.now())
    except scans.ScanError as e:
        raise HTTPException(404, str(e))
    return {"ok": True}


@app.get("/api/occupancy")
async def occupancy():
    conn = _conn()
    now = db.local_now()
    today = now.date().isoformat()
    return scans.occupancy(conn, today) | {"scanners": scans.scanner_status(conn, now, today), "time": db.iso(now)}


# ---------------------------------------------------------------- manager: live picture, alerts, actions
@app.get("/api/dashboard")
async def dashboard():
    """One snapshot of everything (the stream below sends the same thing every 2 s)."""
    return crowd.dashboard(_conn(), app.state.site, db.local_now(), app.state.sim.status(), update=False)


@app.get("/api/stream/manager")
async def stream_manager(request: Request):
    """Server-Sent Events: 'snapshot' every 2 s, plus 'scan' and 'alert' as they happen."""
    broker: Broker = app.state.broker
    q = broker.subscribe()
    first = crowd.dashboard(_conn(), app.state.site, db.local_now(), app.state.sim.status(), update=False)

    async def gen():
        try:
            yield "retry: 2000\n\n"
            yield f"event: snapshot\ndata: {json.dumps(first, separators=(',', ':'))}\n\n"
            while not await request.is_disconnected():
                try:
                    yield await asyncio.wait_for(q.get(), timeout=15)
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            broker.unsubscribe(q)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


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
    if body.kind == "recommend_zone" and body.payload.get("zone") not in {z["id"] for z in app.state.site["zones"]}:
        raise HTTPException(400, "recommend_zone needs a valid zone")
    try:
        with _conn() as conn:
            a = crowd.start_action(conn, body.kind, body.payload, db.now())
    except ValueError as e:
        raise HTTPException(400, str(e))
    app.state.broker.publish("action", a)
    return a


@app.post("/api/actions/{action_id}/end")
async def action_end(action_id: int):
    with _conn() as conn:
        if not crowd.end_action(conn, action_id, db.now()):
            raise HTTPException(404, "no such active action")
    app.state.broker.publish("action_end", {"id": action_id})
    return {"ok": True}


# ---------------------------------------------------------------- demo control (presenter only)
class ScenarioIn(BaseModel):
    name: str = Field(pattern="^(normal|festival_rush|gate_offline)$")


class SimIn(BaseModel):
    action: str = Field(pattern="^(start|stop)$")


@app.get("/api/demo/status")
async def demo_status():
    return app.state.sim.status()


@app.post("/api/demo/sim")
async def demo_sim(body: SimIn):
    sim = app.state.sim
    sim.start(db.local_now()) if body.action == "start" else sim.stop()
    return sim.status()


@app.post("/api/demo/scenario")
async def demo_scenario(body: ScenarioIn):
    sim = app.state.sim
    sim.set_scenario(body.name)
    if not sim.running:
        sim.start(db.local_now())
    with _conn() as conn:
        conn.execute("INSERT INTO audit_log (at, actor, action, detail_json) VALUES (?, 'demo', 'scenario', ?)",
                     (db.now(), json.dumps({"name": body.name})))
    return sim.status()


@app.post("/api/demo/reset")
async def demo_reset():
    """Back to an empty fort: stops the simulator and wipes visitors, tickets, scans, alerts and actions."""
    app.state.sim.reset()
    db.reset_operational(_conn())
    return app.state.sim.status()


@app.get("/")
async def root():
    return RedirectResponse("/visitor/")


# Web apps (plain HTML/JS, no build step, all files served locally so nothing needs the internet)
app.mount("/visitor", StaticFiles(directory=config.WEB_DIR / "visitor", html=True), name="visitor")
app.mount("/manager", StaticFiles(directory=config.WEB_DIR / "manager", html=True), name="manager")
app.mount("/scanner", StaticFiles(directory=config.WEB_DIR / "scanner", html=True), name="scanner")
app.mount("/static/shared", StaticFiles(directory=config.WEB_DIR / "shared"), name="shared")
