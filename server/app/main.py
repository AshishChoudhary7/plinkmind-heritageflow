"""HeritageFlow XR demo server: one service for the visitor app, gate scanners and manager website."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import config, db


@asynccontextmanager
async def lifespan(app: FastAPI):
    conn = db.connect()
    db.init_schema(conn)
    db.load_site(conn)
    app.state.db = conn
    yield
    conn.close()


app = FastAPI(title="HeritageFlow XR demo", lifespan=lifespan)


@app.get("/api/health")
def health():
    row = app.state.db.execute("SELECT id, content_version FROM site").fetchone()
    return {"status": "ok", "site": row["id"], "content_version": row["content_version"], "time": db.now()}


@app.get("/api/site")
def site():
    """Site content: zones, gates, monuments, places. The apps cache this for offline use."""
    return db.site_bundle(app.state.db)


@app.get("/")
def root():
    return RedirectResponse("/visitor/")


# Web apps (plain HTML/JS, no build step, all files served locally so nothing needs the internet)
app.mount("/visitor", StaticFiles(directory=config.WEB_DIR / "visitor", html=True), name="visitor")
app.mount("/manager", StaticFiles(directory=config.WEB_DIR / "manager", html=True), name="manager")
app.mount("/scanner", StaticFiles(directory=config.WEB_DIR / "scanner", html=True), name="scanner")
app.mount("/static/shared", StaticFiles(directory=config.WEB_DIR / "shared"), name="shared")
