# HeritageFlow XR: Offline Demo

A working demo of HeritageFlow XR that runs entirely offline on one laptop: a local server, a visitor web app, a gate scanner app and a manager website. The site is a fictional fort (*DemoFort*).

Design: [docs/architecture.md](docs/architecture.md) · Demo plan: [../demo_plan_draft.md](../demo_plan_draft.md)

## First-time setup (Windows)

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python tools\make_certs.py
```

Install `certs\ca.crt` on each demo phone once:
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
