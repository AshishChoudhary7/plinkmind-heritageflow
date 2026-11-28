#!/usr/bin/env bash
# One-time setup of the online test server in a Proxmox LXC container (Debian 12 or Ubuntu 22.04/24.04), as root.
#
#   bash setup_container.sh                    # domain defaults to plinkmind.duckdns.org
#   DOMAIN=other.duckdns.org bash setup_container.sh
#
# It installs Python and Caddy, makes a "plinkmind" service that runs every site, a git repository this PC pushes
# new versions to (DEPLOY online.bat), and a DuckDNS updater. Safe to run again.
set -euo pipefail

DOMAIN="${DOMAIN:-plinkmind.duckdns.org}"
BASE=/opt/plinkmind
APP=$BASE/app
REPO=$BASE/repo.git
ETC=/etc/plinkmind

[ "$(id -u)" = 0 ] || { echo "Run this as root."; exit 1; }
echo "== Plinkmind online server for $DOMAIN"

echo "== packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q python3 python3-venv python3-pip git curl ca-certificates gnupg debian-keyring \
    debian-archive-keyring apt-transport-https tzdata

echo "== time zone: India (the app shows and stores site time)"
ln -sf /usr/share/zoneinfo/Asia/Kolkata /etc/localtime
echo "Asia/Kolkata" > /etc/timezone

echo "== Caddy (web server: free https certificates, one address per site)"
if ! command -v caddy >/dev/null; then
    curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes \
        -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -q
    apt-get install -y -q caddy
fi

echo "== user, folders, settings"
id plinkmind >/dev/null 2>&1 || useradd --system --home-dir $BASE --shell /usr/sbin/nologin plinkmind
mkdir -p $APP $ETC
[ -f $ETC/plinkmind.env ] || cat > $ETC/plinkmind.env <<EOF
# Settings for the plinkmind service. After a change: systemctl restart plinkmind
HF_PUBLIC_DOMAIN=$DOMAIN
TZ=Asia/Kolkata
EOF
[ -f $ETC/duckdns.env ] || { cat > $ETC/duckdns.env <<'EOF'
# Your DuckDNS token (duckdns.org, top of the page after signing in). Keeps plinkmind.duckdns.org pointing at
# this connection's current internet IP. Paste it after the = sign, then: systemctl start plinkmind-duckdns
DUCKDNS_DOMAIN=plinkmind
DUCKDNS_TOKEN=
EOF
chmod 600 $ETC/duckdns.env; }

echo "== git repository this PC pushes to"
if [ ! -d $REPO ]; then
    git init -q --bare $REPO
    git -C $REPO symbolic-ref HEAD refs/heads/live
fi
cat > $REPO/hooks/post-receive <<'EOF'
#!/usr/bin/env bash
# A new version was pushed: put it in place and restart.
set -e
while read -r old new ref; do
    [ "$ref" = refs/heads/live ] || continue
    echo "-- deploying $(git --git-dir=/opt/plinkmind/repo.git log -1 --format='%h %s' "$new")"
    git --git-dir=/opt/plinkmind/repo.git --work-tree=/opt/plinkmind/app checkout -q -f "$new"
    bash /opt/plinkmind/app/deploy/after_push.sh
done
EOF
chmod +x $REPO/hooks/post-receive

echo "== services"
cat > /etc/systemd/system/plinkmind.service <<EOF
[Unit]
Description=Plinkmind Audience Flow (every site, one server copy each)
After=network-online.target
Wants=network-online.target

[Service]
User=plinkmind
WorkingDirectory=$APP
EnvironmentFile=$ETC/plinkmind.env
ExecStart=$BASE/venv/bin/python tools/run_all_sites.py --http
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

cat > /usr/local/bin/plinkmind-duckdns <<'EOF'
#!/usr/bin/env bash
# Tell DuckDNS this connection's current internet IP (empty ip= means "the address this request comes from").
set -u
. /etc/plinkmind/duckdns.env
[ -n "${DUCKDNS_TOKEN:-}" ] || { echo "No DuckDNS token in /etc/plinkmind/duckdns.env yet"; exit 0; }
r=$(curl -fsS --max-time 20 "https://www.duckdns.org/update?domains=${DUCKDNS_DOMAIN}&token=${DUCKDNS_TOKEN}&ip=") || r=error
echo "DuckDNS update: $r"
[ "$r" = OK ]
EOF
chmod 700 /usr/local/bin/plinkmind-duckdns
cat > /etc/systemd/system/plinkmind-duckdns.service <<'EOF'
[Unit]
Description=Update plinkmind.duckdns.org with this connection's IP
After=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/bin/plinkmind-duckdns
EOF
cat > /etc/systemd/system/plinkmind-duckdns.timer <<'EOF'
[Unit]
Description=Update DuckDNS every 5 minutes

[Timer]
OnBootSec=1min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable -q plinkmind plinkmind-duckdns.timer caddy
systemctl start plinkmind-duckdns.timer

# if a version was pushed already, (re)deploy it now
if git --git-dir=$REPO rev-parse -q --verify refs/heads/live >/dev/null; then
    git --git-dir=$REPO --work-tree=$APP checkout -q -f live
    bash $APP/deploy/after_push.sh
fi

echo
echo "== Done. Next:"
echo "   1. On this PC: DEPLOY online.bat (sends the code here and starts it)"
echo "   2. Put your DuckDNS token in $ETC/duckdns.env, then: systemctl start plinkmind-duckdns"
echo "   3. On your router: forward TCP 443 and 80 to this container ($(hostname -I | awk '{print $1}'))"
