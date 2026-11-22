"""Settings. Override with environment variables when needed (e.g. HF_DB=:memory: in tests)."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]          # demo/
DATA_DIR = ROOT / "data"
WEB_DIR = ROOT / "web"
CERT_DIR = ROOT / "certs"

SITE_FILE = Path(os.environ.get("HF_SITE_FILE", DATA_DIR / "demo_fort.json"))
DB_PATH = os.environ.get("HF_DB", str(DATA_DIR / "heritageflow.db"))

HOST = os.environ.get("HF_HOST", "0.0.0.0")
PORT = int(os.environ.get("HF_PORT", "8443"))
