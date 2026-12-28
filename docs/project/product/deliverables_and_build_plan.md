# HeritageFlow XR — Deliverables & Build Plan

*Plinkmind · Tasks 2 and 3 · Prepared 21 Nov 2026*

**Source of truth:** the 9-slide HeritageFlow XR flipbook (`leaflet_summary.md`). Nothing here is added from outside the flipbook. Where the flipbook leaves a gap, it's listed under **Open questions** rather than invented.

**Labels used**

| Label | Meaning |
|---|---|
| **v1** | Deliver in the first working version (matches `mvp_feature_spec.md`) |
| **v2** | Deliver after v1 is running at a site |
| **v3 / R&D** | Long-term, or the flipbook itself says it needs testing or depends on the device |

---

# PART A — What we can deliver (Task 2)

Each deliverable is traced to the flipbook slide it comes from.

## A1. Visitor app
| Deliverable | Flipbook slide | Stage |
|---|---|---|
| Offline app: all content stored on the phone | 3, 5 | v1 |
| Home screen: Map & Guide · AR/XR · My Ticket · Nearby Places · Crowd Info | 3 | v1 |
| Multilingual information | 3, 9 | v1 (2 languages), v2 (more) |
| Search, Saved places, Info | 8 | v1 (search), v2 (saved) |
| Visitor can delete their personal data | 4 | v1 |

## A2. Tickets and gates
| Deliverable | Slide | Stage |
|---|---|---|
| Unique QR ticket in the app, available offline | 3, 4, 6 | v1 |
| Entry scan and exit scan | 3, 4, 6 | v1 |
| Offline verification with Accepted / Rejected (Invalid QR, Already Used, Signature Error, Invalid Ticket) | 6 | v1 |
| Visitor record management | 3 | v1 |

## A3. Offline maps and navigation
| Deliverable | Slide | Stage |
|---|---|---|
| GPS + offline map for outdoor areas | 3, 6 | v1 |
| Attractions, facilities and routes on the map | 3 | v1 |
| User location and nearby places | 3 | v1 |
| Manual "I'm here" option | 6 | v1 |
| Turn-by-turn navigation | 3 | v2 |
| Phone-sensor indoor estimates (accelerometer, gyroscope, compass) | 6 | v2 (needs testing per the flipbook) |
| Camera-based positioning (match with visual map or 3D model) | 6 | v3 / R&D |
| Optional BLE beacons | 6 | v3 (optional per the flipbook) |

## A4. Crowd management
| Deliverable | Slide | Stage |
|---|---|---|
| Overall occupancy from entry/exit counts | 6, 7 | v1 |
| Zone estimates from anonymous app location | 7 | v1 |
| Capacity limit per area | 7 | v1 |
| Crowd levels: Normal 0–60% · Approaching 60–80% · High >80% | 7 | v1 |
| Crowd heatmap (offline) in app and dashboard | 3, 5 | v1 |
| Alternative / less-crowded route suggestions ("Visit Zone C first") | 3, 7 | v1 |
| All counts labelled as estimates | 7 | v1 |

## A5. Management dashboard
| Deliverable | Slide | Stage |
|---|---|---|
| Live visitor count, total today | 4, 5 | v1 |
| Gate status | 5 | v1 |
| Crowd heatmaps | 5 | v1 |
| Live crowd alerts | 7 | v1 |
| Recommend alternative routes | 7 | v1 |
| Temporarily hold entry | 7 | v2 (manual staff action in v1) |
| Apply one-way walking routes | 7 | v2 |
| Safety and emergency procedures (checklist) | 7 | v1 |
| Visitor flow analytics | 5 | v2 |

## A6. Offline local discovery guide
| Deliverable | Slide | Stage |
|---|---|---|
| Categories: Heritage, Food, Shopping, Stay, Transport, Facilities | 8 | v1 |
| Events, More (other nearby attractions) | 8 | v2 |
| Filters: Near Me, Must Visit | 8 | v1 |
| Filters: Local Favourites, Recommended Route | 8 | v2 |
| Listing fields: name & location, description, price range, opening hours, last updated | 8 | v1 |

## A7. AR / VR / XR / Digital twin
| Deliverable | Slide | Stage |
|---|---|---|
| Historical descriptions per monument | 9 | v1 |
| Multilingual audio narration | 9 | v1 |
| Scan a monument to open its story | 4 | v1 (QR plaque), v2 (camera AR) |
| AR labels and arrows | 9 | v2 |
| 3D objects and scenes, "View 3D" | 6, 9 | v2 |
| Reconstructed architectural features | 9 | v3 |
| VR: inaccessible areas, virtual reconstructions | 9 | v3 |
| XR: real + virtual reconstructions | 9 | v3 |
| Digital twin: test crowd scenarios, alternative routes, closed paths | 1, 7, 9 | v3 |

## A8. On-site infrastructure and content
| Deliverable | Slide | Stage |
|---|---|---|
| Local mini-server creating site Wi-Fi | 5 | v1 |
| Gate scanners connected over local Wi-Fi | 5 | v1 |
| Pre-loaded content: maps & routes, history & images, food & shopping, attractions, tickets, AR content | 5 | v1 (AR content v2) |
| Content prepared from tourism authorities, site managers and verified businesses | 8 | v1 (process) |
| Content updates loaded in advance or through the local network | 5, 8 | v1 |

---

# PART B — Build plan (Task 3)

## B1. System overview

```
 Visitor phone (app + content pack) ──┐
                                      │   local Wi-Fi (no internet)
 Gate scanners (entry / exit) ────────┼──► Local mini-server ──► Manager dashboard
                                      │    (tickets, counts,      (browser on laptop
 QR plaques at monuments (signage)    │     zones, content)        / control room)
                                      │
                          (optional) internet when available → content updates
```

## B2. Software components

| ID | Component | What it does | Suggested technology | Stage | Rough effort **[assumption]** |
|---|---|---|---|---|---|
| **S1** | **Edge server** | Runs on the mini-server: tickets, scan checks, occupancy, zone estimates, alerts, content distribution, data deletion | Python (FastAPI) + SQLite, packaged with Docker | v1 | 6–8 person-weeks |
| **S2** | **Ticket & signing service** | Issues unique QR tickets, signs them digitally so scanners can detect fakes offline ("Signature Error") | Ed25519 digital signatures, part of S1 | v1 | 2 pw |
| **S3** | **Gate scanner app** | Staff app: scan QR, show Accepted/Rejected with reason, works if Wi-Fi drops (queues scans, syncs later) | Android (Flutter, same codebase as S4 in "staff mode") | v1 | 3–4 pw |
| **S4** | **Visitor app** | Offline home, ticket, map, directory, monument stories, audio, crowd info, suggestions, data deletion | Flutter (Android first; iOS v2) + SQLite + offline map library | v1 | 10–14 pw |
| **S5** | **Offline map pipeline** | Turns site survey + open map data into offline map files and a walking-path network | OpenStreetMap data → vector tiles (MBTiles/PMTiles); path graph for routing | v1 (map), v2 (turn-by-turn) | 3–4 pw |
| **S6** | **Crowd engine** | Occupancy = entries − exits; zone estimates from anonymous app pings; thresholds; "visit Zone X first" rule; alerts | Part of S1 | v1 | 3–4 pw |
| **S7** | **Manager dashboard** | Live count, total today, gate status, zone map/heatmap, alerts, route recommendation, capacity settings, safety checklist | React web app served by the edge server; MapLibre for the map | v1 | 5–7 pw |
| **S8** | **Content pack builder** | Tool for staff to enter monuments, stories, audio, images, listings (with "last updated"), and export one versioned content pack | Simple web admin (part of S7) + export script | v1 | 4–5 pw |
| **S9** | **Positioning module** | GPS, manual "I'm here"; later phone-sensor estimates, BLE, camera matching | In S4; sensor/BLE/camera modules later | v1 basic, v2–v3 rest | 2 pw (v1) |
| **S10** | **Privacy & data module** | Anonymous IDs, opt-in location, data deletion, retention limits | Part of S1 and S4 | v1 | 1–2 pw |
| **S11** | **Sync & update service** | Moves content updates and backups when internet is available; otherwise via USB/local network | Part of S1 | v1 basic | 2 pw |
| **S12** | **AR module** | AR labels and arrows, 3D models, "View 3D", reconstructions | Unity + AR Foundation (ARCore/ARKit), embedded in S4 | v2–v3 | 8–12 pw + 3D assets |
| **S13** | **VR / XR experiences** | Virtual tours of closed areas, real + virtual reconstructions | Unity for headsets / XR kiosks | v3 | Per experience |
| **S14** | **Digital twin & crowd simulation** | 3D site model; simulate visitors to test routes, closures, festival days | Unity or web 3D + agent-based simulation | v3 | 8–12 pw |
| **S15** | **Test tools** | Visitor-traffic simulator (fake scans and pings), offline tests, load tests | Python scripts | v1 | 2 pw |

**v1 software total:** roughly **45–60 person-weeks [assumption]**, before AR, VR and the digital twin.

## B3. Hardware components

| ID | Item | Purpose | Typical spec **[assumption]** | Qty per site | Stage |
|---|---|---|---|---|---|
| **H1** | **Edge mini-server** | Runs S1, S6, S7 | Fanless industrial mini PC, 8–16 GB RAM, 512 GB SSD, dust-resistant | 1 (+1 spare) | v1 |
| **H2** | **UPS / battery backup** | Keep server and Wi-Fi running in power cuts | 4+ hours runtime | 1–2 | v1 |
| **H3** | **Outdoor Wi-Fi access points** | Create the site network | Weatherproof, mesh-capable, PoE | 5–15 (depends on site size and walls) | v1 |
| **H4** | **Network switch, cabling, enclosures** | Connect and protect the network | PoE switch, outdoor cable, weatherproof boxes | As needed | v1 |
| **H5** | **Gate scanners** | Scan tickets at entry and exit | Rugged Android handhelds with built-in barcode scanner, or tablet on a stand | 2–4 per gate pair (+spares) | v1 |
| **H6** | **Dashboard screen** | Manager view | Laptop or monitor in the site office | 1–2 | v1 |
| **H7** | **QR plaques / signage** | "Scan the monument" + "Connect to site Wi-Fi" posters | Weatherproof, heritage-appropriate, non-invasive mounting | 1 per monument + entrances | v1 |
| **H8** | **Test phones** | Testing app on low, mid and high-end phones | 3–5 Android + 1–2 iPhone | Shared | v1 |
| **H9** | **BLE beacons** | Better indoor positioning | Battery Bluetooth beacons | As needed | v3 (optional) |
| **H10** | **VR headsets / XR kiosk** | VR tours, XR experiences | Standalone headsets; Plinkmind XR hardware | Per experience | v3 |
| **H11** | **Survey equipment** | Maps, 3D models, digital twin | Drone, photogrammetry or LiDAR (rent or outsource) | Per site | v1 (map), v3 (3D) |

## B4. Content and data to prepare (per site)

| Item | Flipbook slide | Who prepares it | Stage |
|---|---|---|---|
| Site survey: paths, zones, gates, facilities | 3, 5, 7 | Field engineer + site staff | v1 |
| Zone capacity limits | 7 | Site manager + Plinkmind | v1 |
| Monument histories and images | 5, 9 | Content researcher; verified by site authority/historians | v1 |
| Translations | 3, 9 | Translators (native review) | v1 |
| Audio narration | 9 | Voice artists | v1 |
| Local directory listings (food, shopping, stay, transport, facilities) | 8 | Content team + tourism authority + verified businesses | v1 |
| 3D models and reconstructions | 9 | 3D artists + historians | v2–v3 |
| Content update schedule | 5, 8 | Agreed with site | v1 |

## B5. Site services (one-time per site)

| Service | Stage |
|---|---|
| Site survey and Wi-Fi coverage test | v1 |
| Hardware installation and network setup | v1 |
| Staff training (gate staff, managers) | v1 |
| Go-live support | v1 |
| Periodic content refresh and maintenance visits | ongoing |

## B6. Build order

| Step | Work | Depends on |
|---|---|---|
| 1 | Data model + API design; ticket signing (S1, S2) | — |
| 2 | Edge server core: tickets, scans, occupancy (S1, S6) | 1 |
| 3 | Gate scanner app (S3) | 2 |
| 4 | Dashboard (S7) | 2 |
| 5 | Content pack format + builder (S8), map pipeline (S5) | 1 |
| 6 | Visitor app (S4) with positioning basics (S9) | 2, 5 |
| 7 | Crowd suggestions, alerts, privacy (S6, S10) | 2, 6 |
| 8 | Sync, packaging, test tools (S11, S15) | all above |
| 9 | Hardware procurement (H1–H8) and site survey | can run in parallel from step 1 |
| 10 | Content creation for the pilot site (B4) | site chosen |
| 11 | Install, test on site, train staff | 8, 9, 10 |
| 12 | v2: turn-by-turn, AR labels, 3D views, hold entry, one-way routes, analytics | v1 live |
| 13 | v3: VR, XR, reconstructions, digital twin, BLE, camera positioning | v2 |

---

## Open questions (the flipbook doesn't answer these)

1. **Where does the visitor get the app** when the site has no internet? Download in advance, or from the local server over site Wi-Fi?
2. **How is a ticket bought and paid for?** The flipbook says the ticket is in the app offline but not where payment happens.
3. **Does our QR ticket replace the site's existing ticket**, or sit alongside it?
4. **Which phones** must be supported in v1 (Android only, or iPhone too)?
5. **Which languages** in v1?
6. **Who updates content**, and how often?
7. **Which site is first?** Size, number of gates and number of monuments drive the hardware count.
