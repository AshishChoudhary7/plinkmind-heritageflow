# HeritageFlow XR — Software Work Delegated to Claude

*Plinkmind · Task 4 · Prepared 21 Nov 2026*

**What this covers:** which software components from `deliverables_and_build_plan.md` (Part B2) Claude Code can build, what still needs people or hardware, and the order to build it in.

> **Note:** Claude Code writes the code, tests and documentation in this project folder. People still need to review it, run it on real phones and hardware, and handle everything physical.

---

## 1. Who does what

| Component | Claude Code | People |
|---|---|---|
| **S1** Edge server | ✅ Writes all code, database, API, Docker setup, tests | Review; install on the real mini-server |
| **S2** Ticket signing | ✅ Writes signing and verification code + tests | Security review; keep the signing keys safe |
| **S3** Gate scanner app | ✅ Writes the app | Test on real scanner devices at a gate |
| **S4** Visitor app (non-AR parts) | ✅ Writes the app: offline home, ticket, map, directory, stories, audio player, crowd info, data deletion | Test on low/mid/high-end phones; app store accounts and publishing |
| **S5** Offline map pipeline | ✅ Writes scripts to build offline maps and path networks | Field survey data; check the map matches the ground |
| **S6** Crowd engine | ✅ Writes occupancy, zone estimates, thresholds, suggestions, alerts + tests | Agree capacity numbers with the site |
| **S7** Manager dashboard | ✅ Writes the web dashboard | Usability check with real site staff |
| **S8** Content pack builder | ✅ Writes the admin tool and export | Content team enters real content |
| **S9** Positioning (v1: GPS + "I'm here") | ✅ Writes it | Test GPS accuracy at the site |
| **S10** Privacy & data | ✅ Writes anonymisation, consent, deletion, retention | Legal check against DPDP rules |
| **S11** Sync & updates | ✅ Writes it | Test with real network conditions |
| **S15** Test tools | ✅ Writes the visitor-traffic simulator, offline and load tests | Run on site hardware |
| **S12** AR module | 🟡 Writes Unity C# scripts, AR logic, labels | 3D artists build models; testing on AR-capable phones; scene setup in Unity Editor |
| **S13** VR / XR experiences | 🟡 Writes interaction scripts | 3D environments, headset testing |
| **S14** Digital twin & simulation | 🟡 Writes the crowd simulation and a simple 2D/3D web version | Real 3D site model from survey; validation with site data |
| Content drafts | 🟡 Can draft monument scripts, translations and listing text | **Historians verify facts; native speakers review translations; voice artists record audio** |
| Documentation | ✅ Install guide, staff manual, API docs, test reports | Review |

**Not for Claude:**
- **Physical work:** hardware purchase and installation, site survey, Wi-Fi setup, QR plaques
- **Assets and media:** 3D scanning, photogrammetry, drone work, voice recording
- **Permissions and partners:** site and authority permissions, contracts with businesses for listings
- **Publishing:** app store accounts and publishing; signing key custody
- **Final sign-off:** testing on real devices in the field, and final security and legal approval

**Share of v1 software Claude can build:** all of S1–S11 and S15, about **45–60 person-weeks** of work by the estimate in the build plan. People are still needed for review, device testing and field work.

---

## 2. Decisions made to get started

The lead is unavailable, so these defaults were chosen to unblock the work. Each one can be changed before building starts.

| Decision | Choice | Why |
|---|---|---|
| Visitor + scanner app | **One Flutter app** with a visitor mode and a staff mode | One codebase for Android (and iOS later); works well offline |
| Edge server | **Python + FastAPI + SQLite**, in Docker | Simple, light enough for a mini PC, easy to maintain |
| Dashboard | **React web app** served by the edge server | Opens in any browser on the local network; no install |
| Offline maps | **OpenStreetMap data → offline vector tiles**, MapLibre in app and dashboard | Free, works offline |
| Ticket security | **Ed25519 digital signatures** on QR tickets | Scanners can spot fakes with no internet |
| AR (later) | **Unity + AR Foundation** | Matches Plinkmind's XR work; works on Android and iPhone |
| Starting data | A **fictional sample site** (demo fort with 3 zones, 2 gates, 10 monuments, 20 listings) | Work can start before a real pilot site is chosen |
| Languages | English + Hindi | From the earlier MVP spec; easy to add more |

---

## 3. Build plan for Claude (v1 software)

Each sprint is one batch of work. Claude builds it, writes tests, and a person reviews it before the next sprint starts.

| Sprint | Work | Output | Done when |
|---|---|---|---|
| **0. Foundations** | Project structure, architecture note, data model (tickets, scans, zones, monuments, listings, content packs), API design, sample site data | `heritageflow/` repo with `edge-server/`, `app/`, `dashboard/`, `tools/`, `docs/` | Team reviews and approves the design |
| **1. Tickets & gates (server)** | Ticket issuing and signing, scan endpoint, Accepted/Rejected with the 4 reasons, entry/exit records, occupancy | Working edge server + tests | Tests pass for every rejection reason; scan check under 2 s |
| **2. Gate scanner app** | Staff mode: camera QR scan, result screen, offline queue, gate selection | Android build | Scans sample tickets correctly with Wi-Fi on and off |
| **3. Dashboard** | Live count, total today, gate status, zone map with colours, alerts, capacity settings, route recommendation, safety checklist | Web dashboard | Shows live numbers from simulated traffic |
| **4. Content & maps** | Content pack format, admin tool for monuments/listings/audio, export; offline map build script | Content builder + sample content pack | Sample site pack builds and loads |
| **5. Visitor app** | Offline home (5 tiles), My Ticket, offline map, "I'm here", directory with filters and "last updated", monument stories with audio, search | Android build | Every screen works in airplane mode |
| **6. Crowd features** | Anonymous location pings, zone estimates, 3 crowd levels, "Visit Zone X first", estimate labels, alerts | Server + app + dashboard updates | Simulator shows zones changing colour and suggestions updating |
| **7. Privacy, sync, packaging** | Opt-in location, data deletion, retention; content update sync; Docker package; install guide; staff manual | Installable release | Fresh install on a clean machine works from the guide alone |
| **8. Test & harden** | Visitor-traffic simulator (e.g. 5,000 visitors/day), offline tests, power-cut recovery test, security checks | Test report | All v1 checks in `mvp_feature_spec.md` §6 pass in simulation |

**After v1 (v2–v3):** turn-by-turn navigation, Unity AR module scripts, "View 3D", hold-entry and one-way controls, flow analytics, then the crowd simulation for the digital twin.

---

## 4. What Claude needs from the team

| Needed | When | From |
|---|---|---|
| Approval of the decisions in §2 (or changes) | Before Sprint 0 | Lead / tech lead |
| One person to review each sprint | Every sprint | Tech lead / developer |
| Answers to the open questions in `deliverables_and_build_plan.md` (app download, ticket purchase, existing tickets, phones, languages) | Before Sprint 1 | Lead |
| 2–3 Android test phones + 1 scanner device | Sprint 2 | Hardware |
| A mini PC (or any laptop) to run the edge server | Sprint 1 | Hardware |
| Real site data (map, zones, monuments, listings) | Before pilot; sample data is used until then | Content / field team |
| Google Play developer account | Before pilot | Lead |

---

## 5. Risks of delegating to Claude

| Risk | Mitigation |
|---|---|
| Code that works in tests but not on real devices | Test on real phones and scanners from Sprint 2 onwards |
| Wrong historical facts in drafted content | Claude drafts only; historians verify every fact before it ships |
| Security mistakes in ticket signing | Separate security review before the pilot |
| Design choices the team disagrees with | Review the Sprint 0 design before any feature work |
| Scope creep into v2/v3 features | Stick to the v1 list; log extras for later |
