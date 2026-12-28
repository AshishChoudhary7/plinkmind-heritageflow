"""Start the Plinkmind Audience Flow site server on this laptop.

    .venv\\Scripts\\python tools\\run_server.py              # https, for phones on the Wi-Fi
    .venv\\Scripts\\python tools\\run_server.py --http --lan # plain http, phones on the Wi-Fi (no certificate)
    .venv\\Scripts\\python tools\\run_server.py --http       # plain http on this laptop only (development)
    add --sim to start the crowd simulator straight away
    add --site campus.json to run another site (file in data/); toolsun_all_sites.py runs every site at once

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
sys.path.insert(0, str(ROOT / "tools"))


# Live pages (control room, phones) keep a connection open; without a limit Ctrl+C waits for them forever.
QUICK_STOP = {"timeout_graceful_shutdown": 2}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--http", action="store_true", help="plain http (no certificate)")
    ap.add_argument("--lan", action="store_true", help="with --http: let phones on the Wi-Fi connect")
    ap.add_argument("--sim", action="store_true", help="start the crowd simulator immediately")
    ap.add_argument("--demo", action="store_true", help="offer the demo controls (simulator, reset) in the control room")
    ap.add_argument("--port", type=int)
    ap.add_argument("--db", help="database file (default data/heritageflow.db); use another to run a second copy")
    ap.add_argument("--site", help="site file in data/ (default demo_fort.json)")
    ap.add_argument("--quiet", action="store_true", help="don't print the phone addresses (the launcher does)")
    args = ap.parse_args()
    if args.site:
        os.environ["HF_SITE_FILE"] = str(ROOT / "data" / args.site) if not os.path.isabs(args.site) else args.site
    if args.db:
        os.environ["HF_DB"] = str(ROOT / "data" / args.db) if not os.path.isabs(args.db) else args.db
    if args.demo:
        os.environ["HF_DEMO"] = "1"
    if args.sim:
        os.environ["HF_SIM_AUTOSTART"] = "1"
    from app import config  # noqa: E402  (after env is set)

    port = args.port or config.PORT
    if args.http:
        host = "0.0.0.0" if args.lan else "127.0.0.1"
        if args.lan and not args.quiet:
            from make_certs import local_ips  # noqa: E402
            ips = [ip for ip in local_ips() if ip != "127.0.0.1"]
            print("Audience Flow site server (http, no certificate). On phones open one of:")
            for ip in ips:
                print(f"   http://{ip}:{port}/setup/")
        elif not args.lan:
            print(f"Audience Flow site server (this laptop only) on http://127.0.0.1:{port}  (Ctrl+C to stop)")
        uvicorn.run("app.main:app", host=host, port=port, app_dir=str(ROOT / "server"), **QUICK_STOP)
        return
    cert, key = config.CERT_DIR / "server.crt", config.CERT_DIR / "server.key"
    if not cert.exists():
        sys.exit("No certificate yet. Run:  .venv\\Scripts\\python tools\\make_certs.py")
    print(f"Audience Flow site server on https://0.0.0.0:{port}  (Ctrl+C to stop)")
    uvicorn.run("app.main:app", host=config.HOST, port=port, ssl_certfile=str(cert), ssl_keyfile=str(key),
                app_dir=str(ROOT / "server"), **QUICK_STOP)


if __name__ == "__main__":
    main()
