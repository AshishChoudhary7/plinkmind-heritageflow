"""Start the demo server on this laptop.

    .venv\\Scripts\\python tools\\run_server.py            # https, for phones on the Wi-Fi
    .venv\\Scripts\\python tools\\run_server.py --http     # plain http on this laptop only (development)
    add --sim to start the crowd simulator straight away

Phones on the same Wi-Fi open https://<laptop-ip>:8443/visitor/ (visitor app),
/scanner/ (gate scanner) and /manager/ (manager website).
"""
import argparse
import os
import sys
from pathlib import Path

import uvicorn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--http", action="store_true", help="plain http on 127.0.0.1 only (no phones)")
    ap.add_argument("--sim", action="store_true", help="start the crowd simulator immediately")
    ap.add_argument("--port", type=int)
    args = ap.parse_args()
    if args.sim:
        os.environ["HF_SIM_AUTOSTART"] = "1"
    from app import config  # noqa: E402  (after env is set)

    port = args.port or config.PORT
    if args.http:
        print(f"HeritageFlow demo server (development) on http://127.0.0.1:{port}  (Ctrl+C to stop)")
        uvicorn.run("app.main:app", host="127.0.0.1", port=port, app_dir=str(ROOT / "server"))
        return
    cert, key = config.CERT_DIR / "server.crt", config.CERT_DIR / "server.key"
    if not cert.exists():
        sys.exit("No certificate yet. Run:  .venv\\Scripts\\python tools\\make_certs.py")
    print(f"HeritageFlow demo server on https://0.0.0.0:{port}  (Ctrl+C to stop)")
    uvicorn.run("app.main:app", host=config.HOST, port=port, ssl_certfile=str(cert), ssl_keyfile=str(key),
                app_dir=str(ROOT / "server"))


if __name__ == "__main__":
    main()
