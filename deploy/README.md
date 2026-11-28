# Online test server (Proxmox container + plinkmind.duckdns.org)

The same code as this folder, running in an LXC container on your Proxmox, reachable from anywhere:

| Address | Site |
|---|---|
| https://plinkmind.duckdns.org/ | Choose a site |
| https://ric.plinkmind.duckdns.org/ | Campus Live (Data Centre, RIC, Bhamashah Techno Hub) |
| https://office.plinkmind.duckdns.org/ | Office Floor |
| https://jaigarh.plinkmind.duckdns.org/ | Jaigarh Fort |
| https://chittorgarh.plinkmind.duckdns.org/ | Chittorgarh Fort |
| https://fort.plinkmind.duckdns.org/ | Heritage Fort (sample) |

Each address adds `/visitor/`, `/scanner/`, `/manager/` (control room) and `/setup/`. Real certificates (Let's
Encrypt, through Caddy), so no warnings, and GPS works in the browser. The control room and scanner have **no
password**: anyone with the link can open them.

```
phone ─https─▶ *.plinkmind.duckdns.org ─▶ your router (443, 80) ─▶ container: Caddy ─▶ one server copy per site
```

## One-time setup

1. **Make the container** in Proxmox: template **Debian 12** (or Ubuntu 22.04/24.04), 1 CPU, 1 GB RAM, 8 GB disk,
   network on your LAN (a fixed IP or a DHCP reservation helps). Unprivileged is fine.
2. **Let this PC log in as root with an SSH key.** In the container console: `apt install -y openssh-server`, then
   add this PC's public key to `/root/.ssh/authorized_keys`.
3. **Run the setup** from this PC (replace the IP):
   ```
   scp deploy/setup_container.sh root@192.168.1.50:
   ssh root@192.168.1.50 bash setup_container.sh
   git remote add online root@192.168.1.50:/opt/plinkmind/repo.git
   ```
   then double-click **`DEPLOY online.bat`**.
4. **DuckDNS token** (only you handle it): in the container, `nano /etc/plinkmind/duckdns.env`, paste the token
   from duckdns.org after `DUCKDNS_TOKEN=`, save, then `systemctl start plinkmind-duckdns`. From then on the
   container updates the IP every 5 minutes, so a changing home IP is fine.
5. **Router:** forward TCP **443** and **80** to the container's IP. Caddy then gets the certificates by itself
   (first visit to each address can take ~30 s).

**If outside traffic can't reach you** (the router's WAN IP differs from whatismyip.com: your provider uses CGNAT),
port forwarding can't work. Use Tailscale Funnel or a cheap VPS instead; ask and we'll switch.

## Everyday

- **Send a new version:** commit in this folder, double-click `DEPLOY online.bat`. Databases and the ticket key on
  the server are kept.
- **Logs:** `ssh root@<ip> journalctl -u plinkmind -f` (Caddy: `journalctl -u caddy -f`).
- **Restart / stop:** `systemctl restart plinkmind` / `systemctl stop plinkmind`.
- **Settings:** `/etc/plinkmind/plinkmind.env` (domain, time zone), then `systemctl restart plinkmind`.

The laptop setup (`START server.bat`, https with the local certificate) keeps working as before.
