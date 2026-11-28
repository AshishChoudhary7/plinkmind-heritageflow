"""Write the Caddy web-server config for the online test server, from data/sites.json.

    python tools/make_caddyfile.py plinkmind.duckdns.org > /etc/caddy/Caddyfile

Every site gets https://<subdomain>.<domain>/ (see "subdomain" in data/sites.json); the bare domain shows the
"choose a site" page. Caddy gets and renews free Let's Encrypt certificates for each name by itself (it needs
port 443, and ideally 80, forwarded from the router to this container).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def caddyfile(domain: str) -> str:
    sites = json.loads((ROOT / "data" / "sites.json").read_text(encoding="utf-8"))["sites"]
    out = [f"# Made by tools/make_caddyfile.py for {domain}. Don't edit: it is rewritten on every deploy.", ""]
    first = sites[0]["port"]                  # the start page lives on every server copy; use the first
    # no compression: it can hold back the live updates (server-sent events) the control room and phones use
    out += [f"{domain} {{", f"\treverse_proxy 127.0.0.1:{first}", "}", ""]
    for s in sites:
        if not s.get("subdomain"):
            continue
        out += [f"# {s['name']}", f"{s['subdomain']}.{domain} {{", f"\treverse_proxy 127.0.0.1:{s['port']}", "}", ""]
    return "\n".join(out)


if __name__ == "__main__":
    if len(sys.argv) != 2 or "." not in sys.argv[1]:
        sys.exit("usage: python tools/make_caddyfile.py <domain, e.g. plinkmind.duckdns.org>")
    sys.stdout.write(caddyfile(sys.argv[1].strip().lower()))
