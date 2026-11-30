# Plinkmind Audience Flow

Visitor guidance and crowd management for heritage sites and campuses. One computer runs everything:

- **Visitor app** (in the phone's browser): QR pass, map and directions, live crowd levels, building stories with
  audio, a district guide (ODOP products, crafts, places nearby), English and Hindi
- **Gate scanner** (a phone): scans passes in and out, keeps working offline
- **Control room**: people inside, crowd per zone, alerts, staff actions (recommend a zone, hold entry, one-way
  walkways, emergency), and a daily report with CSV export

Five sample sites run side by side, each with its own data:

| Port | Site |
|---|---|
| 8080 | Heritage Fort (sample site) |
| 8081 | Campus Live: Data Centre, RIC and Bhamashah Techno Hub, Jaipur |
| 8082 | Jaigarh Fort |
| 8083 | Chittorgarh Fort |
| 8084 | Office Floor (prototype) |

## Run it (Windows)

1. Install **Python 3.12** from [python.org](https://www.python.org/downloads/) (3.10 to 3.13 also work; brand-new
   versions may not have the app's packages yet). In the installer, tick **"Add python.exe to PATH"**.
2. Download this repository (**Code → Download ZIP**, then extract it, or clone it with GitHub Desktop).
3. Double-click **`RUN server.bat`**.
   - The first run sets itself up in about a minute. It needs internet this once to download packages.
   - The browser then opens the start page, `https://localhost:8080/`. Pick a site.
4. The browser warns that the certificate isn't trusted. That's expected (each computer makes its own): click
   **Advanced → Proceed**, once for each site address.
5. To stop, double-click **`STOP server.bat`**, or close the server window.

## Use it with phones

1. Phones join the **same Wi-Fi** as the computer.
2. On the computer, open a site's **Phone setup & QR** page from the start page. Phones scan the codes there.
3. If Windows asks about the firewall, allow **Private networks**.
4. Each phone accepts the certificate warning once, or installs the site certificate from the setup page to stop
   the warnings.

| Page | What it is |
|---|---|
| `/visitor/` | Visitor app: get a pass, map, crowd, guide |
| `/scanner/` | Gate scanner: pick the gate once, then the **Entry / Exit** switch |
| `/manager/` | Control room. **📊 Report** for the daily report and CSVs. Press **D** for the crowd simulator |
| `/setup/` | QR codes, posters, field-test checklist |

**If a phone can't load the page:** the Wi-Fi may block devices from reaching each other ("client isolation"). Use a
phone hotspot instead. A VPN on the computer can also block it.

**Camera scanning** works best in Chrome on Android. Every scanner also has a "type the ticket number" box.

## Try it without people: the simulator

In a control room, press **D**, then **Start simulation**. Simulated visitors arrive, walk between zones and leave.
Try **Festival rush** to see a zone turn red and the alerts and advice that follow. The simulator never starts on
its own, and the daily report leaves simulated data out unless you ask for it.

## Project layout

- `server/`: the site server (Python, FastAPI, SQLite). One copy runs per site.
- `web/`: the apps (plain HTML and JavaScript, no build step). `visitor/i18n.js` holds the Hindi.
- `data/`: site files (zones, gates, walkways, buildings) and district guides. Databases are created here on first run.
- `tools/`: `run_all_sites.py`, `run_server.py`, `make_certs.py`, `pin_map.py` (pin a map to GPS)
- `site_sources/`: how the Office Floor and RIC maps were made
- `android/`: the Android app (paused)
- `docs/`: design notes

## For developers

```powershell
.venv\Scripts\python -m pytest server/tests -q
```

One site on its own, plain http, this computer only:

```powershell
.venv\Scripts\python tools\run_server.py --http --site campus.json --port 8081
```

Settings (environment variables): `HF_SITES` (which sites run, e.g. `campus`), `HF_PUBLIC_DOMAIN` (when hosted
online, each site is `https://<subdomain>.<domain>`), `HF_SIM_AUTOSTART=1` (start the simulator at once).
