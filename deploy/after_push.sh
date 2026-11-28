#!/usr/bin/env bash
# Runs on the online server after each push (from the git hook, as root): Python packages, web-server config,
# restart. Site databases and the ticket-signing key in app/data/ are not in git, so they survive every deploy.
set -euo pipefail
BASE=/opt/plinkmind
APP=$BASE/app
. /etc/plinkmind/plinkmind.env

if [ ! -x $BASE/venv/bin/python ]; then
    echo "-- making the Python environment"
    python3 -m venv $BASE/venv
fi
# reinstall packages only when requirements.txt changed
if ! cmp -s $APP/requirements.txt $BASE/.installed-requirements 2>/dev/null; then
    echo "-- installing Python packages"
    $BASE/venv/bin/pip install -q --upgrade pip
    $BASE/venv/bin/pip install -q -r $APP/requirements.txt
    cp $APP/requirements.txt $BASE/.installed-requirements
fi

if [ "${PROXY:-caddy}" = caddy ]; then
    echo "-- web addresses for $HF_PUBLIC_DOMAIN"
    $BASE/venv/bin/python $APP/tools/make_caddyfile.py "$HF_PUBLIC_DOMAIN" > /etc/caddy/Caddyfile.new
    if caddy validate --config /etc/caddy/Caddyfile.new --adapter caddyfile >/dev/null 2>&1; then
        mv /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile
        systemctl reload-or-restart caddy
    else
        echo "!! the new Caddy config didn't validate; keeping the old one"
        caddy validate --config /etc/caddy/Caddyfile.new --adapter caddyfile || true
    fi
fi

chown -R plinkmind:plinkmind $APP
systemctl restart plinkmind
sleep 4
if systemctl is-active -q plinkmind; then
    echo "-- running. Sites:"
    $BASE/venv/bin/python - <<EOF
import json
only = [x for x in "${HF_SITES:-}".split(",") if x]
for s in json.load(open("$APP/data/sites.json"))["sites"]:
    if not only or s["id"] in only:
        print(f"   https://{s.get('subdomain', '?')}.$HF_PUBLIC_DOMAIN/   {s['name']}")
EOF
else
    echo "!! plinkmind didn't start. Last lines of its log:"
    journalctl -u plinkmind -n 30 --no-pager
    exit 1
fi
