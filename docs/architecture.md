# Plinkmind Audience Flow: Design (Step 1, for review)

*Plinkmind · 22 Nov 2026 · The original demo design; for hardware see [HARDWARE.md](HARDWARE.md)*

Please review this before Step 2 starts. Anything changed here is cheap to change now and expensive later.

---

## 1. The setup in one picture

```
                  ┌─────────────────────────────── HeritageFort-WiFi (access point, no internet) ─────────────────────────────┐
                  │                                                                                                         │
  Visitor phone ──┤  https://<laptop-ip>:8443/visitor/   ← visitor web app (ticket, map, stories, crowd info, AR, my data) │
  Scanner phone ──┤  https://<laptop-ip>:8443/scanner/   ← gate scanner (camera reads the visitor's QR)                     │
  Monitor screen ─┤  https://<laptop-ip>:8443/manager/   ← manager website (on the laptop, or any machine on the Wi-Fi)    │
                  │                                                                                                         │
                  └──────────────────────────────── Laptop = "edge mini-server" ────────────────────────────────────────────┘
                                                   Python server + SQLite database + crowd simulator
```

- **One server, one database, three web apps.** There's nothing to install on phones.
- **No internet at any point.** Every file (code, map, images, audio, libraries) is served from the laptop.
- The manager screen can be the laptop itself, or a second machine opening the local address, so the "server" can sit apart like a real mini-server.

---

## 2. Technology choices

| Part | Choice | Why |
|---|---|---|
| Server | **Python 3.12 + FastAPI** | Simple, fast to build, already planned |
| Database | **SQLite** (one file, `data/heritageflow.db`) | No separate database program; survives power cuts (WAL mode) |
| Live updates | **Server-Sent Events** (the server pushes updates to open pages) | Dashboard and visitor phones update instantly; simpler than WebSockets |
| Web apps | **Plain HTML + JavaScript**, no build step | Node.js isn't installed on this laptop, and none is needed; easy to change |
| Offline on phones | **Service worker** (the browser keeps a copy of the app and content) | The visitor app keeps working if the Wi-Fi drops |
| QR scanning | A small QR-reading library, **stored locally** | Works offline |
| AR | Browser image-tracking library, **stored locally** | AR on a printed photo, no app install |
| Ticket security | **Ed25519 digital signatures** | Scanners can tell real tickets from fakes, even offline |
| https | **Our own local certificate authority** (`tools/make_certs.py`) | Phones need https for the camera and offline mode |

---

## 3. Folder layout

```
demo/
├── data/demo_fort.json      ← the fictional fort: zones, gates, scanners, monuments, nearby places
├── server/app/              ← the server (main.py, db.py, schema.sql, config.py)
├── server/tests/            ← automated tests (run: .venv\Scripts\python -m pytest server/tests)
├── web/visitor/             ← visitor web app
├── web/manager/             ← manager website
├── web/scanner/             ← gate scanner app
├── web/shared/              ← shared styles, map image, libraries
├── tools/make_certs.py      ← makes the https certificates
├── tools/run_server.py      ← starts the server
├── certs/                   ← certificates (kept out of git)
└── docs/                    ← this design, setup guide (later)
```

---

## 4. The demo fort (`data/demo_fort.json`)

| Item | Count | Details |
|---|---|---|
| Zones | 3 | **A** Palace Courtyard (capacity 600), **B** Rampart Walk (400), **C** Garden Pavilion (300) |
| Crowd levels | 3 | Green under 60%, amber 60–80%, red over 80% |
| Gates | 2 | **G1** Sun Gate (entry + exit), **G2** East Gate (exit only) |
| Scanners | 3 | 2 lanes at the Sun Gate, 1 at the East Gate |
| Monuments | 10 | 4 in Zone A, 3 in Zone B, 3 in Zone C, each with a short English story |
| Nearby places | 20 | 5 food, 4 shopping, 3 stay, 4 transport, 4 facilities; some with older "last updated" dates on purpose |

- **Map positions** use 0–1 coordinates over the map image, so the bird's-eye image from the video can be dropped in later and everything lines up.
- **Zone shapes are placeholders** until we have that image.
- Everything is **fictional**, and the file says so.

---

## 5. Data model (what the server stores)

**Site content** (reloaded from the JSON file at start-up): `site`, `zones`, `gates`, `scanners`, `monuments`, `places`.

**Operational data:**

| Table | Holds | Privacy note |
|---|---|---|
| `visitors` | A random ID made on the phone; whether location is switched on | **No name, phone number or email, ever** |
| `tickets` | Ticket ID, visit date, signed QR text, status (valid / inside / exited / revoked) | Linked only to the random visitor ID |
| `scans` | Each scan: gate, entry/exit, accepted/rejected + reason, scan time, offline flag | Rejection reasons: *invalid QR, already used, signature error, invalid ticket* |
| `pings` | Anonymous position (zone, x/y), only if location is switched on | **Deleted with the visitor** (tested) |
| `alerts` | "Zone A over 80%", "Gate offline"… | — |
| `staff_actions` | Recommend zone, hold entry, one-way route, checklist | — |
| `deletion_log` | When a "Delete my data" happened and how many rows went | No personal data, just proof it happened |
| `audit_log` | Who did what and when (manager, scanner, system, demo) | — |

- Every operational row is marked **real** or **sim** (simulated), so real phones and simulated crowds can mix on the dashboard.
- *Reset demo* can wipe just the demo data.

---

## 6. Ticket QR format (built in Step 2)

```
HF1.<ticket data>.<signature>
```
- **Ticket data:** ticket ID, site, visit date, ticket type (compact, base64url).
- **Signature:** an Ed25519 signature over the ticket data, made with the server's private key.
- **Scanners** hold the public key, so they can check a ticket **with no network**. A copied ticket is caught as *already used*; an edited one fails with *signature error*.

---

## 7. Planned API (built across Steps 2–12)

| Area | Endpoints |
|---|---|
| Site & content | `GET /api/site` ✅ · `GET /api/health` ✅ · content editing (Step 7) |
| Visitors & tickets | `POST /api/visitors` · `POST /api/tickets` · `GET /api/tickets/{id}` |
| Gates | `POST /api/scans` (single or a batch of offline scans) · `POST /api/scanners/{id}/heartbeat` · `GET /api/public-key` |
| Crowd | `POST /api/pings` · `GET /api/occupancy` · `GET /api/zones/levels` |
| Live updates | `GET /api/stream/manager` · `GET /api/stream/visitor` |
| Staff actions | `POST /api/actions` · `GET /api/actions/active` · `POST /api/alerts/{id}/ack` |
| Privacy | `GET /api/visitors/{id}/data` · `DELETE /api/visitors/{id}` · `GET /api/privacy/summary` |
| Reports | `GET /api/reports/flow` |
| Demo control | `POST /api/demo/scenario` (normal / festival rush / gate offline) · `POST /api/demo/reset` |

✅ = working now

---

## 8. Crowd simulator (Step 3)

- Runs inside the server and creates **virtual visitors** (marked *sim*). They enter through gates, walk between zones, ping their positions and exit.
- **Scenarios:**
  - *Normal day*: a few hundred people, mostly green.
  - *Festival rush*: Zone A fills fast and turns red.
  - *Gate offline*: one scanner stops sending, then catches up with its saved scans.
- **Following advice:** when the manager presses *Recommend Zone C*, some virtual visitors follow the advice, so the heatmap visibly evens out.

---

## 9. What Step 1 delivered

| Item | Status |
|---|---|
| Project folder, git repository, isolated Python environment | ✅ |
| Fictional fort data with validation (catches unknown zones, duplicate IDs, bad coordinates) | ✅ |
| Database schema (all tables above) | ✅ |
| Server: loads the fort; `/api/health` and `/api/site`; serves the 3 web apps | ✅ |
| https with our own certificate authority | ✅ Verified from this laptop on `localhost` and its network IP |
| Placeholder pages for visitor, manager and scanner | ✅ They show the site summary |
| Automated tests | ✅ 16 passing |

---

## 10. Questions for review

1. **Fort names:** OK with *Heritage Fort* (originally DemoFort), *Sun Gate*, *Palace Courtyard*, etc.? Any name changes are just edits to `demo_fort.json`.
2. **Zone capacities:** 600 / 400 / 300 (1,300 total). This decides how quickly the demo turns red.
3. **Exit-only East Gate:** fine, or should both gates allow entry?
4. **Images:** please copy the Flow images (bird's-eye fort, monuments) into `web/shared/map/` and `web/shared/images/` when convenient. Placeholders are used until then.
