"""Settings. Override with environment variables when needed (e.g. HF_DB=:memory: in tests)."""
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]          # the app folder
DATA_DIR = ROOT / "data"
WEB_DIR = ROOT / "web"
CERT_DIR = ROOT / "certs"

SITE_FILE = Path(os.environ.get("HF_SITE_FILE", DATA_DIR / "demo_fort.json"))
DB_PATH = os.environ.get("HF_DB", str(DATA_DIR / "heritageflow.db"))
# Ticket signing key. Empty string = a temporary key in memory (tests).
_key = os.environ.get("HF_KEY", str(DATA_DIR / "keys" / "ticket_signing.pem"))
KEY_PATH = Path(_key) if _key else None

HOST = os.environ.get("HF_HOST", "0.0.0.0")
PORT = int(os.environ.get("HF_PORT", "8443"))

# Background loops (live dashboard updates, alerts, simulator). Off in tests.
BACKGROUND = os.environ.get("HF_BACKGROUND", "1") != "0"
SIM_AUTOSTART = os.environ.get("HF_SIM_AUTOSTART", "0") == "1"
# Demo controls (crowd simulator, scenarios, "Reset day", which wipes the day's data). Off on a real site.
# HF_DEMO=1 turns them on; starting with the simulator running implies it.
DEMO = os.environ.get("HF_DEMO", "0") == "1" or SIM_AUTOSTART
# Investor-demo trick: after a real pass is scanned in, walk that phone around the map with made-up positions.
# Off in the live copy, because it would override real check-ins and positions. HF_PHONE_WALKS=1 turns it on.
PHONE_WALKS = os.environ.get("HF_PHONE_WALKS", "0") == "1"
# Run every site in data/sites.json from this one address, each under its own path (tools/run_all_sites.py).
ALL_SITES = os.environ.get("HF_ALL_SITES", "0") == "1"
# Which of those sites run (ids, comma-separated). Empty = all of them.
SITES = [s.strip() for s in os.environ.get("HF_SITES", "").split(",") if s.strip()]


def listed_sites() -> list[dict]:
    path = DATA_DIR / "sites.json"
    listed = json.loads(path.read_text(encoding="utf-8"))["sites"] if path.exists() else []
    return [s for s in listed if not SITES or s["id"] in SITES]
