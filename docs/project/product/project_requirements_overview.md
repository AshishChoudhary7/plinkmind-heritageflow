# HeritageFlow XR — Project Requirements Overview & Claude Plan

*Plinkmind · Prepared 21 Nov 2026 · Source: the 9-slide flipbook (`leaflet_summary.md`), with stages from `deliverables_and_build_plan.md`*

**Stages:** **v1** = first working version at one site · **v2** = after v1 runs · **v3** = long-term / R&D.
**Prices** are rough Indian market ranges **[assumption]**. Get real quotes before buying.

---

# PART 1 — HARDWARE

## H-A. On-site network & server (the "offline brain" at the site)
*Flipbook slide 5: "Local mini-server creates a local Wi-Fi network at the site (no internet required)."*

| Item | What it's for | Spec guidance | Qty per site | Stage | Rough cost |
|---|---|---|---|---|---|
| Edge mini-server | Runs the server software, database, dashboard and content | Fanless industrial mini PC, 8–16 GB RAM, 512 GB SSD, dust/heat tolerant | 1 + 1 spare | v1 | ₹50k–1.2 L each |
| UPS / battery backup | Keeps server + network running in power cuts | ≥ 4 hours runtime | 1–2 | v1 | ₹15–60k |
| Outdoor Wi-Fi access points | Create the site's own Wi-Fi | Weatherproof (IP65+), mesh-capable, PoE-powered | 5–15 (site size, thick walls) | v1 | ₹15–40k each |
| PoE network switch | Powers and connects access points | Managed, enough PoE ports | 1–2 | v1 | ₹15–50k |
| Cabling, enclosures, mounts | Outdoor cable runs, weatherproof boxes, non-invasive mounts for heritage walls | Outdoor-rated | As needed | v1 | ₹30k–1.5 L |
| Optional solar kit | Power where mains is unreliable | Panel + battery sized to server + APs | 0–1 | v2 | ₹50k–1.5 L |

## H-B. Ticket gates
*Slides 3, 4, 6: unique QR ticket, entry and exit scanning, offline verification.*

| Item | What it's for | Spec guidance | Qty per site | Stage | Rough cost |
|---|---|---|---|---|---|
| Gate scanners | Scan visitor QR tickets at entry and exit | Rugged Android handheld with built-in barcode engine, **or** Android tablet on a stand with camera scanning | 2–4 per gate pair + spares | v1 | ₹15–40k each |
| Scanner stands / chargers | Fixed position, charging between shifts | — | Per scanner | v1 | ₹2–8k each |
| Optional turnstiles | Physical gate control | — | — | Not in flipbook (manual "hold entry" only) | — |

## H-C. Control room
*Slide 5: management dashboard on the local network.*

| Item | What it's for | Qty | Stage | Rough cost |
|---|---|---|---|---|
| Laptop or PC + monitor | Manager dashboard in the site office | 1–2 | v1 | ₹40–80k |
| Optional large display | Wall view of crowd levels | 0–1 | v2 | ₹30–80k |

## H-D. On-site signage
*Slide 4: "Visitor scans monuments…"; visitors must also find the app and the Wi-Fi.*

| Item | What it's for | Qty | Stage | Rough cost |
|---|---|---|---|---|
| Monument QR plaques | Scan to open a monument's story and audio | 1 per monument | v1 | ₹1–3k each |
| Entrance posters | "Connect to site Wi-Fi / get the app" | 2–6 | v1 | ₹1–3k each |
| Zone signs | Zone names (A/B/C) matching the app | 1 per zone | v1 | ₹1–3k each |

## H-E. Positioning add-ons
*Slide 6: BLE beacons are optional; positioning works without them.*

| Item | What it's for | Qty | Stage | Rough cost |
|---|---|---|---|---|
| BLE beacons | More accurate indoor location in complex interiors | As needed | v3 (optional) | ₹1.5–4k each |

## H-F. Immersive (XR) hardware
*Slides 1, 9: AR, VR, XR, Museum 2.0.*

| Item | What it's for | Qty | Stage | Rough cost |
|---|---|---|---|---|
| AR-capable phones/tablets (for loan or kiosks) | AR for visitors without a capable phone | Per site choice | v2 | ₹20–60k each |
| VR headsets | VR tours of inaccessible areas | Per experience | v3 | ₹30–60k each |
| XR kiosk / Plinkmind XR hardware | Museum 2.0 experiences on site | Per experience | v3 | Plinkmind in-house |

## H-G. Survey & content-capture equipment (rent or outsource)
*Slides 5, 7, 9: maps, zones, 3D reconstructions, digital twin.*

| Item | What it's for | Stage |
|---|---|---|
| GPS survey device / phone with good GPS | Map paths, gates, facilities, zone boundaries | v1 |
| Measuring tools (laser distance meter) | Measure narrow points for zone capacities | v1 |
| Drone (with permission) | Aerial map of the site | v1–v3 |
| Photogrammetry camera / LiDAR scanner | 3D models for AR, reconstructions, digital twin | v2–v3 |
| Audio recording kit (mic, quiet room) | Narration in multiple languages | v1 |

## H-H. Development & testing hardware (Plinkmind office)

| Item | What it's for | Qty | Stage | Rough cost |
|---|---|---|---|---|
| Developer laptops | Build and run all software | Per developer | v1 | Existing / ₹60k–1.2 L |
| Low-end Android phone | Make sure the app runs on budget phones | 1–2 | v1 | ₹8–12k |
| Mid-range Android phone | Most common visitor phone | 1–2 | v1 | ₹15–25k |
| ARCore-capable Android phone | AR testing | 1 | v2 | ₹25–40k |
| iPhone | iOS testing | 1 | v2 | ₹50–70k |
| One gate scanner device | Scanner app testing | 1 | v1 | ₹15–40k |
| Test mini PC + 1 Wi-Fi access point | A small "site in the office" lab | 1 set | v1 | ₹70k–1.5 L |

**Rough hardware total per standard site (v1, H-A to H-D):** about **₹4–12 lakh**, mostly depending on how many access points and scanners the site needs.

---

# PART 2 — SOFTWARE

## S-A. Visitor-facing software
*Slides 3, 4, 6, 7, 8, 9.*

| Component | What it does | Stage |
|---|---|---|
| Visitor app shell | Offline home (Map & Guide, AR/XR, My Ticket, Nearby Places, Crowd Info), language switch, settings | v1 |
| My Ticket | Shows the visitor's unique QR ticket, offline | v1 |
| Offline map & guide | Map, attractions, facilities, "I'm here", route line to a place | v1 |
| Turn-by-turn navigation | Step-by-step walking directions | v2 |
| Crowd Info | Zone colours, estimate labels, "Visit Zone C first" | v1 |
| Nearby Places / discovery guide | Food, shopping, stay, transport, facilities; filters; "last updated" | v1 (events, favourites, routes in v2) |
| Monument stories | History text, images, audio narration, opened by QR plaque | v1 |
| Audio player | Offline multilingual narration | v1 |
| Privacy controls | Location opt-in, delete my data | v1 |
| AR viewer | AR labels, arrows, 3D objects, "View 3D" | v2 |
| Reconstructions / XR | Real + virtual reconstructions | v3 |
| VR experiences | Inaccessible areas | v3 |

## S-B. Staff-facing software
*Slides 5, 6, 7.*

| Component | What it does | Stage |
|---|---|---|
| Gate scanner mode | Scan QR, Accepted / Rejected (Invalid QR, Already Used, Signature Error, Invalid Ticket), entry or exit, works if Wi-Fi drops | v1 |
| Manager dashboard | Live count, total today, gate status, zone heatmap, alerts | v1 |
| Staff controls | Recommend alternative routes; safety checklist | v1 |
| Advanced controls | Hold entry, one-way routes | v2 |
| Visitor flow analytics | Trends over days and weeks | v2 |
| Content admin tool | Enter monuments, stories, audio, listings, zones, capacities; publish content pack | v1 |

## S-C. Server / backend (runs on the edge mini-server)
*Slide 5.*

| Component | What it does | Stage |
|---|---|---|
| Edge API server | Single service the app, scanners and dashboard talk to | v1 |
| Database | Tickets, scans, zones, pings, content versions, audit log | v1 |
| Ticket service | Issues and digitally signs tickets; checks them at gates | v1 |
| Crowd engine | Occupancy (entries − exits), zone estimates from anonymous pings, thresholds, suggestions, alerts | v1 |
| Content distribution | Serves the content pack to phones over site Wi-Fi | v1 |
| Sync service | Pushes updates/backups when internet is available; USB fallback | v1 basic |
| Privacy service | Anonymous IDs, deletion, data retention limits | v1 |

## S-D. Maps & positioning
*Slides 3, 6.*

| Component | What it does | Stage |
|---|---|---|
| Offline map builder | Turns survey + open map data into offline map files | v1 |
| Walking path network | Paths for route lines and turn-by-turn | v1 basic, v2 full |
| GPS + manual "I'm here" | Basic positioning | v1 |
| Phone-sensor positioning | Indoor movement estimate from accelerometer, gyroscope, compass | v2 (flipbook: needs testing) |
| BLE positioning | Indoor accuracy with beacons | v3 (optional) |
| Camera-based positioning | Match camera view with a visual map / 3D model | v3 / R&D |

## S-E. Content & data
*Slides 5, 8, 9.*

| Component | What it does | Stage |
|---|---|---|
| Content pack format | One versioned bundle: map, monuments, audio, images, listings, zones | v1 |
| Content validation | Checks the pack before publishing (missing fields, broken files, stale "last updated") | v1 |
| Media processing | Compress images and audio to keep the pack small | v1 |
| 3D asset pipeline | Optimise 3D models for phones | v2 |

## S-F. Digital twin & simulation
*Slides 1, 7, 9.*

| Component | What it does | Stage |
|---|---|---|
| Visitor-traffic simulator | Fake scans and movement for testing (also the base for the twin) | v1 (testing) |
| Digital twin viewer | 3D model of the site with live/simulated crowds | v3 |
| Scenario testing | Try routes, closures, festival days before using them | v3 |

## S-G. Security, testing & operations

| Component | What it does | Stage |
|---|---|---|
| Automated tests | Unit and integration tests for every component | v1 |
| Offline / power-cut tests | Prove the system works with no internet and recovers after power loss | v1 |
| Load tests | e.g. 5,000 visitors a day, festival peaks | v1 |
| Packaging & installer | One-step install of the server on a new mini PC | v1 |
| Monitoring & logs | Server health, gate status, error logs | v1 |
| Backups | Daily local backup; copy off-site when internet is available | v1 |
| Security hardening | Lock down server, Wi-Fi, dashboard login, signing keys | v1 |

## S-H. Third-party software, accounts & licences

| Item | Purpose | Stage | Cost note |
|---|---|---|---|
| Flutter, Python, FastAPI, SQLite, React, MapLibre, Docker | Core build tools | v1 | Free / open source |
| OpenStreetMap data | Base map data | v1 | Free (attribution required) |
| Google Play developer account | Publish Android app | v1 | One-time fee |
| Apple developer account | Publish iPhone app | v2 | Yearly fee |
| Unity + AR Foundation | AR, VR, XR, digital twin | v2 | Licence tier depends on company revenue |
| Blender | 3D model clean-up | v2 | Free |
| Photogrammetry software | Build 3D models from photos | v2–v3 | Paid options vary |
| Audio editing software | Clean narration recordings | v1 | Free options available |
| Code hosting (e.g. GitHub, private repos) | Store code, track changes | v1 | Free / low cost |
| Design tool (e.g. Figma) | Screen designs | v1 | Free / low cost |
| Claude Code | Writing and reviewing software | v1 | Existing subscription |

---

# PART 3 — WHAT CLAUDE CAN DO

Three levels:

| Level | Meaning |
|---|---|
| ✅ **Claude does it** | Claude Code writes it end to end (code, tests, docs). A person reviews it and tests on real devices. |
| 🟡 **Claude assists** | A specialist leads; Claude writes parts (scripts, drafts, algorithms, configs) and speeds them up. |
| ❌ **Not Claude** | Physical, legal, creative-capture or account work that needs people. |

## 3.1 Software, group by group

### S-A. Visitor-facing
| Component | Level | Claude's part | People's part |
|---|---|---|---|
| App shell, My Ticket, Crowd Info, Nearby Places, monument stories, audio player, privacy controls | ✅ | Writes all screens, offline storage, logic, tests | Test on real phones; UX feedback |
| Offline map & guide, route line | ✅ | Writes map screens and route drawing | Check map against the real site |
| Turn-by-turn navigation | ✅ | Writes routing and directions | Walk-test on site |
| AR viewer | 🟡 | Writes Unity C# scripts: placing labels, arrows, loading models, linking with the app | Unity Editor scene setup, 3D assets, testing on AR phones |
| Reconstructions / XR | 🟡 | Writes interaction scripts | 3D artists, historians, device testing |
| VR experiences | 🟡 | Writes interaction and navigation scripts | 3D environments, headset testing |

### S-B. Staff-facing
| Component | Level | Claude's part | People's part |
|---|---|---|---|
| Gate scanner mode | ✅ | Writes the whole mode, including offline queue | Test with real scanners at a gate |
| Manager dashboard, staff controls, advanced controls, analytics | ✅ | Writes the web app, charts, maps, controls | Usability check with site staff |
| Content admin tool | ✅ | Writes the tool and publishing flow | Content team uses it |

### S-C. Server / backend
| Component | Level | Claude's part | People's part |
|---|---|---|---|
| Edge API, database, crowd engine, content distribution, sync, privacy service | ✅ | Writes all code, database design, tests | Code review |
| Ticket service (signing) | ✅ | Writes signing and checking code + tests | **Independent security review; safe storage of signing keys** |

### S-D. Maps & positioning
| Component | Level | Claude's part | People's part |
|---|---|---|---|
| Offline map builder, path network | ✅ | Writes the scripts | Provide survey data; check accuracy |
| GPS + "I'm here" | ✅ | Writes it | Test GPS at the site |
| Phone-sensor positioning | 🟡 | Writes the step-counting / heading algorithm | **Calibration and walk-testing on site**: accuracy depends on phones and walls |
| BLE positioning | 🟡 | Writes beacon-reading and location code | Beacon placement, calibration |
| Camera-based positioning | 🟡 | Prototypes and research code | R&D with real images / 3D model, device testing |

### S-E. Content & data
| Component | Level | Claude's part | People's part |
|---|---|---|---|
| Content pack format, validation, media compression scripts | ✅ | Writes them | — |
| 3D asset pipeline | 🟡 | Writes Blender/automation scripts to shrink models | 3D artists make and check the models |
| **Monument stories (text)** | 🟡 | Drafts scripts from sources the team supplies | **Historians / site authority verify every fact** |
| **Translations** | 🟡 | Drafts translations | **Native speakers review** |
| Directory listing text | 🟡 | Drafts descriptions from collected details | Team confirms prices, hours, contacts with businesses |
| Audio narration | ❌ (Claude writes scripts only) | Writes narration scripts | Voice artists record |

### S-F. Digital twin & simulation
| Component | Level | Claude's part | People's part |
|---|---|---|---|
| Visitor-traffic simulator | ✅ | Writes it | — |
| Scenario testing (crowd simulation logic) | ✅ | Writes the simulation and a simple 2D/web view | Validate against real site data |
| Digital twin 3D viewer | 🟡 | Writes viewer code and data hookups | 3D site model from survey; Unity/3D setup |

### S-G. Security, testing & operations
| Component | Level | Claude's part | People's part |
|---|---|---|---|
| Automated, offline, power-cut and load tests | ✅ | Writes the tests and test tools | Run on real hardware on site |
| Packaging, installer, monitoring, backups | ✅ | Writes scripts, Docker setup, install guide | Install on real mini-server |
| Security hardening | 🟡 | Writes secure configs; reviews code for weaknesses | Independent security check before pilot |
| Network configuration | 🟡 | Drafts Wi-Fi/network config templates and an access-point plan from a floor plan | Site survey; installation; real coverage test |

### S-H. Accounts & licences
| Item | Level |
|---|---|
| Creating developer accounts, buying licences, publishing to app stores | ❌ People (Claude can draft store listings and privacy policy text for review) |

## 3.2 Hardware: how Claude can help

Hardware is **❌ not Claude** for buying, installing, surveying or capturing. Claude can **🟡 assist** with:
- Comparing device specs and drafting a shopping list from vendor quotes
- Drafting the access-point placement plan from a site map (to be confirmed by a real survey)
- Writing setup scripts and checklists for the mini-server and scanners
- Writing the installation guide and staff manual

## 3.3 Other work that isn't software

| Work | Level |
|---|---|
| Privacy policy, consent text, terms | 🟡 Claude drafts; lawyer reviews |
| Staff training material | ✅ Claude writes; trainer delivers |
| Test plans and pilot report templates | ✅ Claude writes |
| Permissions from site authorities, partner contracts, procurement | ❌ People |

---

# PART 4 — PLAN FOR THE CLAUDE WORK

## 4.1 Summary

| Level | Share of software work **[estimate]** | Examples |
|---|---|---|
| ✅ Claude does it | **~70%** (almost all of v1) | Server, ticket gates, visitor app, dashboard, content tool, maps, crowd engine, tests, installer |
| 🟡 Claude assists | **~25%** (mostly v2–v3) | AR/VR/XR scripts, sensor/BLE/camera positioning, 3D pipeline, content drafts, security, network plan |
| ❌ Not Claude | **~5%** of software + all physical work | Accounts, publishing, key custody, hardware, survey, recording, permissions |

## 4.2 Order of work

| Step | Work | Level | Needs from the team first |
|---|---|---|---|
| **1. Foundations (Sprint 0)** | Folder structure, architecture, data model, API, ticket format, content pack format, fictional sample site | ✅ | Approve tech choices (`claude_build_plan.md` §2) |
| **2. Server core** | Tickets, signing, scans, occupancy | ✅ | A laptop/mini PC to run it |
| **3. Gate scanner mode** | Scanner app | ✅ | 1 scanner device + 1 Android phone |
| **4. Dashboard** | Manager dashboard + controls | ✅ | — |
| **5. Content & maps** | Content tool, pack validation, media compression, offline map builder | ✅ | — (sample data until real site) |
| **6. Visitor app** | All v1 screens, offline | ✅ | Low-end + mid-range Android phones |
| **7. Crowd features** | Zone estimates, suggestions, alerts, simulator | ✅ | — |
| **8. Privacy, sync, packaging, tests** | Installer, backups, offline/load/power-cut tests, manuals | ✅ | Test mini PC + 1 access point |
| **9. Pilot content drafts** | Monument scripts, translations, listing text | 🟡 | **Pilot site chosen**; sources; historian + translator reviewers |
| **10. Security & network** | Hardened config, AP plan | 🟡 | Site map; security reviewer |
| **11. v2 features** | Turn-by-turn, analytics, hold entry, one-way routes, sensor positioning | ✅ / 🟡 | v1 running at a site |
| **12. AR module** | Unity scripts and app link | 🟡 | Unity developer/artist, 3D models, AR phone |
| **13. v3** | Digital twin viewer, VR/XR scripts, BLE, camera positioning | 🟡 | 3D survey, headsets, beacons |

**Steps 1–8 = v1 software**, which Claude can build with review support. Step 9 onwards needs specialists working alongside Claude.

## 4.3 People needed alongside Claude

| Role | Why | When |
|---|---|---|
| Tech lead / reviewer | Review each step, approve designs, merge code | From step 1 |
| QA / device tester | Test on real phones and scanners | From step 3 |
| Field / hardware engineer | Buy, install, survey, network | From step 8 / pilot prep |
| Content researcher + historian | Sources and fact-checking | Step 9 |
| Translators + voice artists | Language review, audio recording | Step 9 |
| Unity developer / 3D artist | AR, VR, twin | Step 12 onwards |
| Security reviewer (external) | Independent check before pilot | Step 10 |
| Lawyer | Privacy policy, DPDP compliance | Before pilot |

## 4.4 Decisions needed before Claude starts coding

1. Approve the technology choices (Flutter, Python/FastAPI, SQLite, React, MapLibre, Ed25519, Unity later).
2. Android only for v1, iPhone in v2?
3. Languages for v1 (proposed: English + Hindi).
4. Start with the **fictional sample site** until a real pilot site is chosen? (Recommended.)
5. Who reviews Claude's work each step?
