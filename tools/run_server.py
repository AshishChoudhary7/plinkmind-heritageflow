"""Start the demo server over https on this laptop.

    .venv\\Scripts\\python tools\\run_server.py

Phones on the same Wi-Fi open https://<laptop-ip>:8443/visitor/ (visitor app),
/scanner/ (gate scanner) and /manager/ (manager website).
"""
import sys
from pathlib import Path

import uvicorn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))

from app import config  # noqa: E402

cert, key = config.CERT_DIR / "server.crt", config.CERT_DIR / "server.key"
if not cert.exists():
    sys.exit("No certificate yet. Run:  .venv\\Scripts\\python tools\\make_certs.py")

if __name__ == "__main__":
    print(f"HeritageFlow demo server on https://0.0.0.0:{config.PORT}  (Ctrl+C to stop)")
    uvicorn.run("app.main:app", host=config.HOST, port=config.PORT,
                ssl_certfile=str(cert), ssl_keyfile=str(key), app_dir=str(ROOT / "server"))
