"""Settings. Override with environment variables when needed (e.g. HF_DB=:memory: in tests)."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]          # demo/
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
# Investor-demo trick: after a real pass is scanned in, walk that phone around the map with made-up positions.
# Off in the live copy, because it would override real check-ins and positions. HF_PHONE_WALKS=1 turns it on.
PHONE_WALKS = os.environ.get("HF_PHONE_WALKS", "0") == "1"
# Hosted online behind a web proxy: each site is https://<subdomain>.<this domain>/ (see data/sites.json).
# Empty = on a laptop, where sites are told apart by port.
PUBLIC_DOMAIN = os.environ.get("HF_PUBLIC_DOMAIN", "").strip().lower()
# Which sites of data/sites.json run and are listed (ids, comma-separated). Empty = all of them.
SITES = [s.strip() for s in os.environ.get("HF_SITES", "").split(",") if s.strip()]
