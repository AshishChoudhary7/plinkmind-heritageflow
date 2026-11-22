"""HeritageFlow XR demo server: one service for the visitor app, gate scanners and manager website."""
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import config, db, scans
from . import tickets as tk


@asynccontextmanager
async def lifespan(app: FastAPI):
    conn = db.connect()
    db.init_schema(conn)
    site = db.load_site(conn)
    app.state.db = conn
    app.state.site = site
    app.state.signer = tk.Signer(config.KEY_PATH)
    yield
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


@app.get("/")
async def root():
    return RedirectResponse("/visitor/")


# Web apps (plain HTML/JS, no build step, all files served locally so nothing needs the internet)
app.mount("/visitor", StaticFiles(directory=config.WEB_DIR / "visitor", html=True), name="visitor")
app.mount("/manager", StaticFiles(directory=config.WEB_DIR / "manager", html=True), name="manager")
app.mount("/scanner", StaticFiles(directory=config.WEB_DIR / "scanner", html=True), name="scanner")
app.mount("/static/shared", StaticFiles(directory=config.WEB_DIR / "shared"), name="shared")
