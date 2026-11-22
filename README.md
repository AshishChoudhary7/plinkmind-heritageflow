# Plinkmind Audience Flow

**Audience Flow** (Plinkmind Audience Flow Management Software) runs a heritage site entirely offline from one laptop or mini-PC: a site server, a visitor web app, a gate scanner app and a control room. The bundled sample site is *Heritage Fort*.

Design: [docs/architecture.md](docs/architecture.md) · Original plan: [../demo_plan_draft.md](../demo_plan_draft.md)

> Internal names left unchanged on purpose: the `demo/` folder, `data/demo_fort.json`, the `/api/demo/...` presenter controls and the site id `demofort` (it is part of every signed ticket).

## First-time setup (Windows)

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python tools\make_certs.py
```

Install `certs\ca.crt` on each phone once:
Android → *Settings → Security → Encryption & credentials → Install a certificate → CA certificate*.

## Run

```powershell
.venv\Scripts\python tools\run_server.py
```

Connect the phones to the same Wi-Fi, then open:

- **Visitor app:** `https://<laptop-ip>:8443/visitor/`
- **Gate scanner:** `https://<laptop-ip>:8443/scanner/`
- **Manager website:** `https://<laptop-ip>:8443/manager/`

If the laptop's IP changes (e.g. a new access point), run `tools\make_certs.py --ip <new-ip>` again. The phones don't need the certificate reinstalled.

### Quickest: plain http on the Wi-Fi (no certificate)

```powershell
.venv\Scripts\python tools\run_server.py --http --lan --sim --port 8080
```

On the laptop, open `http://<laptop-ip>:8080/setup/` (not `localhost`, so the QR codes work for phones). Phones scan the
QR codes there.

**On http, phones switch off the camera and offline mode.** Fix it once per phone (Chrome on Android, no certificate):
- Open `chrome://flags`, search **Insecure origins treated as secure**, set **Enabled**, enter `http://<laptop-ip>:8080`, tap **Relaunch**.
- Without this, everything else works, and the scanner can still use *Type or paste a ticket code*.

The firewall and Wi-Fi notes below apply to http too (use the port you chose).

### Testing with phones on an existing Wi-Fi with https (e.g. the office)

1. Start the server: `.venv\Scripts\python tools\run_server.py --sim`
2. **Windows Firewall:** when Windows asks, allow Python on the network. If no prompt appears, or the office network is
   set as *Public*, run this once in an **administrator** PowerShell:
   `New-NetFirewallRule -DisplayName "Audience Flow 8443" -Direction Inbound -Protocol TCP -LocalPort 8443 -Action Allow`
3. Find the laptop's Wi-Fi address with `ipconfig` (*Wireless LAN adapter Wi-Fi → IPv4 Address*).
   If it's new, run `tools\make_certs.py` again.
4. On each phone, on the same Wi-Fi, open `https://<laptop-ip>:8443/setup/` and follow the steps there to install the
   site certificate (once per phone).
5. Visitor phone → `/visitor/` · scanner phone → `/scanner/` · laptop → `/manager/?demo`

**If a phone can't load the page:**
- The Wi-Fi may block devices from talking to each other ("client isolation"). Use a phone hotspot instead, with
  mobile data off.
- A VPN on the laptop (e.g. Cloudflare WARP) can also block it: pause the VPN while testing.

**Camera scanning** needs Chrome on Android. On other browsers the scanner shows a "type or paste a ticket code" box.

### Just this laptop (no phones, no certificates)

```powershell
.venv\Scripts\python tools\run_server.py --http --sim --port 8080
```
Then open `http://127.0.0.1:8080/manager/`.

## Control room (manager website)

- **Live numbers:** visitors inside, entered/left today, gate rejections by reason, scanners online
- **Bird's-eye heatmap:** Zones A/B/C coloured green / amber / red, updated every 2 seconds
- **Alerts:** open and close by themselves; buttons to *Acknowledge* and *Recommend Zone X*
- **Staff actions:** recommend a zone, hold entry (and end them)
- **Gates:** each scanner's status (online / offline but saving scans / not connected) and counts

**Presenter controls:** press **D** (or open `/manager/?demo`) to show or hide them:
- *Start simulation* / *Pause*
- *Normal day*: all zones green
- *Festival rush*: Zone A turns red in about 90 seconds
- *Gate goes offline*: Sun Gate lane 2 stops reporting for 45 seconds, then uploads its saved scans
- *Reset demo*: empty fort, all records cleared

Use `--sim` (or `HF_SIM_AUTOSTART=1`) to start the simulation as soon as the server starts.

## Tests

```powershell
.venv\Scripts\python -m pytest server/tests -q
```
