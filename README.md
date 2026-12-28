# Plinkmind Audience Flow

Visitor guidance and crowd management for heritage sites and campuses. One computer runs everything:

- **Visitor app** (in the phone's browser): QR pass, map and directions, live crowd levels, building stories with
  audio, a district guide (ODOP products, crafts, places nearby), English and Hindi
- **Gate scanner** (a phone): scans passes in and out, keeps working offline
- **Control room**: people inside, crowd per zone, alerts, staff actions (recommend a zone, hold entry, one-way
  walkways, emergency), and a daily report with CSV export

Five sites run from one address, `https://<this computer>:8080/`, which lists them. Each keeps its own data:

| Address | Site |
|---|---|
| `/jaigarh/` | Jaigarh Fort |
| `/chittorgarh/` | Chittorgarh Fort |
| `/campus/` | Campus Live: Data Centre, RIC and Bhamashah Techno Hub, Jaipur |
| `/office/` | Office Floor (prototype) |
| `/demofort/` | Heritage Fort (made-up sample site) |

**Going to build on this?** Start with [docs/CONTINUE.md](docs/CONTINUE.md).

## Run it (Windows)

1. Install **Python 3.12** from [python.org](https://www.python.org/downloads/) (3.10 to 3.13 also work; brand-new
   versions may not have the app's packages yet). In the installer, tick **"Add python.exe to PATH"**.
2. Download this repository (**Code → Download ZIP**, then extract it, or clone it with GitHub Desktop).
3. Double-click **`RUN server.bat`**.
   - The first run sets itself up in about a minute. It needs internet this once to download packages.
   - The browser then opens the Sites page, `https://localhost:8080/`.
4. The browser warns that the certificate isn't trusted. That's expected (each computer makes its own): click
   **Advanced → Proceed**. Once is enough for all sites.
5. To stop, double-click **`STOP server.bat`**, or close the server window.

## Use it with phones

1. Phones join the **same Wi-Fi** as the computer.
2. On the computer, open a site's **Phones & QR** page from the Sites page. Phones scan the codes there.
3. If Windows asks about the firewall, allow **Private networks**.
4. Each phone accepts the certificate warning once, or installs the site certificate from the setup page to stop
   the warnings.

Each site has these pages under its own address, e.g. `/campus/visitor/`:

| Page | What it is |
|---|---|
| `/visitor/` | Visitor app: get a pass, map, crowd, guide |
| `/scanner/` | Gate scanner: pick the gate once, then the **Entry / Exit** switch |
| `/manager/` | Control room. **📊 Report** for the daily report and CSVs. Shows connected sensors and devices |
| `/setup/` | QR codes, posters, field-test checklist, and the scan for the camera guide |

**If a phone can't load the page:** the Wi-Fi may block devices from reaching each other ("client isolation"). Use a
phone hotspot instead. A VPN on the computer can also block it.

**Camera scanning** works best in Chrome on Android. On any device, staff can type the **4-digit gate code** shown under the QR on the visitor's
pass instead. The code is only good on the day of the visit. Four digits are easy to guess, so tighten this before a real opening.

**Recommended route:** the visitor app works out the shortest walk past the main places. To set your own, add `"best_route": ["M03", "M01", ...]` under
`"site"` in the site's file in `data/`.

## Try it without people: the simulator

Start with **`RUN demo.bat`** instead of `RUN server.bat`. In a control room, press **D**, then **Start simulation**. Simulated visitors arrive, walk between zones and leave.
Try **Festival rush** to see a zone turn red and the alerts and advice that follow. With `RUN server.bat` the
simulator and "Reset day" are switched off. The simulator never starts on its own, and the daily report leaves simulated data out unless you ask for it.

## Camera guide: the blue path on the floor

See [docs/CAMERA_GUIDE.md](docs/CAMERA_GUIDE.md): how it works, how to scan a site, and how to try it on a PC.

## Connect cameras, counters and turnstiles

See [docs/HARDWARE.md](docs/HARDWARE.md). Without them, zone counts come from visitors who share their location.

## Project layout

- `server/`: the site server (Python, FastAPI, SQLite). One server runs every site; each has its own database.
- `web/`: the apps (plain HTML and JavaScript, no build step). `visitor/i18n.js` holds the Hindi;
  the top of `visitor/visitor.js` says what each visitor file does.
- `data/`: site files (zones, gates, walkways, buildings) and district guides. Databases are created here on first run.
- `tools/`: `run_all_sites.py`, `run_server.py`, `make_certs.py`, `pin_map.py` (pin a map to GPS),
  `devices.py` (register hardware), `device_client.py` (example client and stand-in device)
- `site_sources/`: how the Office Floor and RIC maps were made
- `models/`: the networks that recognise a place from a phone's picture
- `android/`: the Android app (paused)
- `web_tests/`: tests for the code that runs on phones (how to run them is at the top of the file)
- `docs/`: design notes; `docs/project/` has the plans, product documents and research

## For developers

```powershell
.venv\Scripts\python -m pytest server/tests -q
```

One site on its own, plain http, this computer only. Its pages are then at `/visitor/`, `/manager/` and so on:

```powershell
.venv\Scripts\python tools\run_server.py --http --site campus.json --port 8081
```

Settings (environment variables): `HF_SITES` (which sites run, e.g. `campus`), `HF_DEMO=1` (offer the simulator and "Reset day"), `HF_SIM_AUTOSTART=1` (demo
controls on, simulator started at once).
