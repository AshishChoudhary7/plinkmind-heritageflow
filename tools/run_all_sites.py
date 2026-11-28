r"""Run every site in data/sites.json side by side (one server copy per site, each on its own port).

    .venv\Scripts\python tools\run_all_sites.py --http --lan --sim

Ctrl+C (or closing the window) stops them all.
"""
import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
sys.path.insert(0, str(ROOT / "tools"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--http", action="store_true")
    ap.add_argument("--lan", action="store_true")
    ap.add_argument("--sim", action="store_true")
    args = ap.parse_args()
    sites = json.loads((ROOT / "data" / "sites.json").read_text(encoding="utf-8"))["sites"]
    only = [x.strip() for x in os.environ.get("HF_SITES", "").split(",") if x.strip()]
    if only:                                   # e.g. the online server runs just one site
        sites = [s for s in sites if s["id"] in only]
        if not sites:
            sys.exit(f"HF_SITES={','.join(only)} matches no site in data/sites.json")

    # make the shared ticket-signing key now, so the copies don't race to create it
    from app import config, tickets
    tickets.Signer(config.KEY_PATH)

    procs = []
    for s in sites:
        cmd = [sys.executable, str(ROOT / "tools" / "run_server.py"), "--port", str(s["port"]),
               "--site", s["site_file"], "--db", s["db"], "--quiet"]
        cmd += [f for f, on in (("--http", args.http), ("--lan", args.lan), ("--sim", args.sim)) if on]
        procs.append((s, subprocess.Popen(cmd, cwd=ROOT)))

    scheme = "http" if args.http else "https"
    hosts = ["localhost"]
    if args.lan or not args.http:
        from make_certs import local_ips
        hosts += [ip for ip in local_ips() if ip != "127.0.0.1"]
    print("\n  Sites running on this laptop:")
    for s, _ in procs:
        print(f"   - {s['name']:<16} port {s['port']}")
    print("\n  Start page (pick a site):")
    for h in hosts:
        print(f"     {scheme}://{h}:{sites[0]['port']}/")
    print("\n  Press Ctrl+C or close this window to stop all sites.\n")
    try:
        while all(p.poll() is None for _, p in procs):
            time.sleep(0.5)
        for s, p in procs:
            if p.poll() is not None:
                print(f"\n  {s['name']} stopped (port {s['port']} may already be in use). Stopping the others.")
    except KeyboardInterrupt:
        pass
    finally:
        for _, p in procs:
            if p.poll() is None:
                p.terminate()
        for _, p in procs:
            try:
                p.wait(timeout=5)
            except subprocess.TimeoutExpired:
                p.kill()


if __name__ == "__main__":
    os.chdir(ROOT)
    main()
