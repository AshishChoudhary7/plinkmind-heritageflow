r"""Run every site in data/sites.json from one address: https://<this computer>:8080/ lists them, and each site is under its
own name (/campus/visitor/, /campus/manager/, /jaigarh/visitor/ ...).

    .venv\Scripts\python tools\run_all_sites.py              # https, for phones on the Wi-Fi
    .venv\Scripts\python tools\run_all_sites.py --demo       # with the crowd simulator offered in the control rooms
    .venv\Scripts\python tools\run_all_sites.py --http       # plain http on this computer only (add --lan for phones)

HF_SITES=campus,office runs only those. Ctrl+C (or closing the window) stops everything.
"""
import argparse
import os
import sys
from pathlib import Path

import uvicorn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
sys.path.insert(0, str(ROOT / "tools"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--http", action="store_true", help="plain http (no certificate)")
    ap.add_argument("--lan", action="store_true", help="with --http: let phones on the Wi-Fi connect")
    ap.add_argument("--sim", action="store_true", help="start the crowd simulator immediately")
    ap.add_argument("--demo", action="store_true", help="offer the demo controls in the control rooms")
    ap.add_argument("--port", type=int, default=8080)
    args = ap.parse_args()
    os.environ["HF_ALL_SITES"] = "1"
    if args.sim:
        os.environ["HF_SIM_AUTOSTART"] = "1"
    if args.demo:
        os.environ["HF_DEMO"] = "1"
    from app import config  # noqa: E402  (after env is set)

    sites = config.listed_sites()
    if not sites:
        sys.exit("No sites to run: check data/sites.json and HF_SITES.")
    options = {}
    if not args.http:
        cert, key = config.CERT_DIR / "server.crt", config.CERT_DIR / "server.key"
        if not cert.exists():
            sys.exit("No certificate yet. Run:  .venv\\Scripts\\python tools\\make_certs.py")
        options = {"ssl_certfile": str(cert), "ssl_keyfile": str(key)}
    everyone = args.lan or not args.http
    hosts = ["localhost"]
    if everyone:
        from make_certs import local_ips
        hosts += [ip for ip in local_ips() if ip != "127.0.0.1"]
    print("\n  Sites on this computer: " + ", ".join(s["id"] for s in sites))
    print("\n  Open (all sites are on this one page):")
    for h in hosts:
        print(f"     {'http' if args.http else 'https'}://{h}:{args.port}/")
    print("\n  Press Ctrl+C or close this window to stop.\n", flush=True)
    # live pages keep a connection open; without a limit Ctrl+C would wait for them forever
    uvicorn.run("app.main:app", host="0.0.0.0" if everyone else "127.0.0.1", port=args.port, app_dir=str(ROOT / "server"),
                log_level="warning", timeout_graceful_shutdown=2, **options)


if __name__ == "__main__":
    os.chdir(ROOT)
    main()
