# HeritageFlow XR — Product & Business Roadmap

*Plinkmind · Draft for team discussion · Prepared 21 Nov 2026*

**Primary source:** the 9-slide HeritageFlow XR leaflet.
**Supporting sources:** the consolidated challenge review (see `competitor_analysis.md`) and web research on the market (links in §14).
**Related files:** `product_strategy.md`, `mvp_feature_spec.md`, `website_architecture.md`.

> **How to use this document:** it's a working draft, not a final plan. Every number marked **[assumption]** is a starting point to check with quotes, customers or the team. Section 13 lists the decisions the team needs to make.

---

## 1. The idea in one page

**What we are building:** an offline-first system that guides visitors around a heritage site, tells the story of each monument, and balances crowds, all without internet. (Leaflet: *"Explore Heritage. Avoid Crowds. Experience History."*)

**The five parts (from the leaflet):**
1. Offline visitor app: maps, history, audio, local directory, multilingual
2. QR ticket verification at entry and exit, working offline
3. Location-based guidance and offline maps
4. Crowd monitoring with alternative routes, with no time-slot booking required
5. AR/XR experiences and a digital twin

**How it runs:** a local mini-server at the site creates its own Wi-Fi. The visitor app, gate scanners and manager dashboard all connect to it. No internet is needed.

**Who pays:** heritage site owners and operators. **Who uses it:** visitors and site staff.

**Why now:**
- Indian authorities are actively buying crowd technology for monuments and temples: AI cameras at Kashi, Ayodhya and Gorakhpur; Mumbai's BMC footfall system; Varanasi's crowd challenge pilots; Simhastha Kumbh 2027 planning.
- Rajasthan is raising monument fees and planning a single smart entry card partly to manage crowds. Amer Fort had about 10,900 visitors in one day after Diwali 2026.
- Industry reports (KPMG, July 2026) describe a shift from sightseeing to **immersive, storytelling-led heritage experiences**.

**Where we fit:** most competitors sell **cameras and dashboards to authorities**. Few combine that with a **visitor-side experience that works offline** and uses AR to spread crowds out. That combination is HeritageFlow XR's opening.

---

## 2. Market and customers

### 2.1 Customer segments (who pays)

| Segment | Examples | What they need most | Buying style | Priority |
|---|---|---|---|---|
| **Private heritage trusts & palace-museums** | Royal family trusts running forts and city palaces, temple trusts | Better visitor experience, premium revenue, smooth gates | Fast decisions, direct contract | **1st: easiest first customer** |
| **State tourism departments / development corporations** | Rajasthan Tourism, RTDC, Gujarat Tourism | Crowd control at busy sites, visitor satisfaction, a showcase project | Tenders, EOIs, pilots | **2nd: biggest volume** |
| **ASI-protected monuments via CSR partners** | "Monument Mitra" companies under *Adopt a Heritage 2.0* | Visible amenities for their CSR spend | CSR budget + ASI approval | **2nd: funding route** |
| **Museums** | State and private museums | Engagement, multilingual guides, "Museum 2.0" | Small budgets, grants | 3rd |
| **Heritage hotels & resorts on fort/palace sites** | Fort-palace hotels | Guest experience, paid tours | Direct, quick | 3rd |
| **Event & pilgrimage authorities** | Melas, temple festivals | Short-term crowd safety | Seasonal tenders | Later |

### 2.2 Users (who uses it)

| User | Needs |
|---|---|
| Domestic tourists & families | Directions, toilets, food, Hindi content, quieter spots |
| International tourists | English and other languages, history, reliable info offline |
| School groups | Simple stories, AR, safety |
| Gate staff | Fast, reliable scanning, even in power or network failures |
| Site managers | Live numbers, alerts, simple reports for their bosses |

### 2.3 Funding routes worth exploring

- **Adopt a Heritage 2.0 (Ministry of Culture / ASI, launched Sept 2023):** companies fund amenities at protected monuments through CSR. They're judged on their amenity plan, vision and implementation. HeritageFlow could be packaged as a ready-made **"digital visitor amenity"** for a CSR partner to fund.
- **Innovation challenges:** for example, the Toyota Mobility Foundation's Varanasi challenge gave each of 5 finalists about **$130,000** to pilot crowd solutions. Similar challenges, like the one in the supporting review, fund pilots and create references.
- **State tourism capital budgets:** for example, the ₹18.5 crore light-and-sound tender at Amber Fort shows Rajasthan spends on visitor-experience technology at major forts.

---

## 3. Competitor landscape (researched)

### 3.1 Categories of competitors

| Category | Who | What they do | Overlap with HeritageFlow XR |
|---|---|---|---|
| **CCTV/AI crowd analytics** (India) | Vehant Technologies (Maha Kumbh 2025), VOGIC AI "Behtar-Way" (Varanasi), state AI surveillance projects, most challenge entrants | People counting from cameras, density alerts, control-room dashboards | Crowd monitoring + dashboard. **No visitor app, no storytelling, usually needs connectivity** |
| **Museum & heritage guide platforms** (global) | **Smartify** (white-label web app, AR/VR, offline save on request, free tier), **Locatify** (branded native apps, **offline content**, BLE auto-guide, hardware help), **izi.TRAVEL** (free, used by 3,000+ museums) | Audio guides, tours, multilingual content | Visitor guide + offline content. **No crowd management, no gates, no on-site server** |
| **Indian AR heritage apps** | **Augtraveler** (Delhi; AR recreations; planned ~₹100 per visit for students), **Vihaar** (IIT Mandi iHub + Magnimus), GhoomAR, FlippAR Go, Itihaas Now AR | AR reconstructions and stories at monuments | AR content. **Small, consumer-focused, no operator tools** |
| **Ticketing** | ASI online booking (170+ monuments via ONDC-enabled apps), state portals, planned Rajasthan smart card | Online tickets, entry | QR tickets. **We should connect to these, not replace them** |
| **Challenge entrants** (from the review) | VirasatFlow AI, Heritage Pulse, Padharo, RajHeritage Digital Twin (Altic Reality), RAJ-DRISHTI, DharoharRakshak AI, "HeritageFlow AI", SAMNVYA HeritageFlow | Mostly CCTV counting + slots + dashboards; a few digital twins | Direct competitors for government pilots |

### 3.2 What this tells us

1. **Crowd counting from cameras is becoming commodity.** Many vendors offer it, and the evaluator calls it "the common baseline". We should **connect to** these systems rather than compete head-on.
2. **Guide apps are mature abroad but don't do crowds or gates.** Smartify and Locatify show that offline, white-label guides are a proven business, so the model works.
3. **Indian AR heritage apps are small and consumer-led.** None sells a complete operator system.
4. **Nobody clearly combines all five leaflet parts offline.** That's our position: *the visitor-side and on-site layer for heritage sites*.
5. **The name "HeritageFlow" is already used** by at least two challenge entrants ("HeritageFlow AI", "SAMNVYA – HeritageFlow"). A trademark check is urgent.

### 3.3 Our positioning statement (draft)

> *For heritage site operators who struggle with crowded hotspots, lost visitors and no internet, HeritageFlow XR is the offline-first visitor system that guides every visitor, tells every monument's story in AR and audio, and shows managers live crowd levels. Unlike camera-only crowd systems, it works with visitors directly and needs no internet. Unlike guide apps, it also runs the gates and balances the crowd.*

---

## 4. Ideas worth adopting from the supporting documents

Only ideas that strengthen the leaflet's plan. Each is optional for the team to accept or reject.

| Idea | Why it helps | How it fits HeritageFlow XR | When |
|---|---|---|---|
| **Connect to existing ticketing** instead of replacing it | Buyers already have ticket systems (ASI/ONDC, state portals); replacing them is a hard sell | Gate scanner reads the existing ticket QR, *or* HeritageFlow issues a free "visit pass" linked to the bought ticket | MVP design decision |
| **Optional input from CCTV / people counters** | Many sites already have cameras; gives better counts than app users alone | A "data connector" that accepts counts from a partner's camera system. We don't build camera AI ourselves. | Phase 2 |
| **Capacity set by chokepoints** (narrow stairs, gateways) | Safer, more credible capacity numbers | During site mapping, record chokepoints and use the narrowest one to set zone capacity | MVP (site setup step) |
| **"Best time to visit" tips** (soft, not compulsory slots) | Evaluators expect time-based spreading; the leaflet avoids slot booking | Show "quieter after 3 pm" based on past days; stays true to "no slot booking" | Phase 2 |
| **Information without the app** (QR posters → local web page; SMS/WhatsApp before arrival) | Not every visitor installs an app | The site Wi-Fi opens a web page with the map and crowd levels; WhatsApp info when visitors have signal | Phase 2 |
| **Accessibility information** | Inclusive, and few competitors offer it | Add ramps, accessible toilets and step-free routes to the directory and map | Phase 2 |
| **Manual incident workflow** | Authorities want humans in control | Dashboard checklist: alert → who responds → logged action | MVP |
| **Evidence-first pilots** | The evaluator treats claims as unproven without pilot data | Measure a 2-week "before" baseline, then compare | Pilot |
| **Privacy by design, no facial recognition** | Required by evaluators and India's DPDP rules | Anonymous counts, opt-in location, data deletion | MVP |

---

## 5. Product packaging

### 5.1 Modules

| Module | Contents | Stage |
|---|---|---|
| **Core: Visit** | Offline app (white-label), content pack, offline map, "I'm here", local directory, 2 languages | MVP |
| **Core: Gate** | QR scanning at entry/exit, offline verification, rejection reasons, ticket integration | MVP |
| **Core: Flow** | Zone counts, capacity, green/yellow/red levels, "visit Zone C first", dashboard, alerts | MVP |
| **Core: Edge** | Local mini-server, site Wi-Fi, battery backup, sync when internet is available | MVP |
| **Add-on: Stories** | Monument info cards + multilingual audio (MVP), then AR labels, 3D views, reconstructions | MVP → Phase 2 |
| **Add-on: Immersive** | VR tours of closed areas, XR kiosks / AR experience points placed to draw visitors to quieter zones | Phase 3 |
| **Add-on: Twin** | 3D digital twin of the site for testing routes and closures | Phase 3 |
| **Add-on: Connect** | CCTV/counter connector, best-time tips, WhatsApp/web info, multi-site view | Phase 2–3 |

### 5.2 Packages for customers

| Package | Includes | Best for |
|---|---|---|
| **Starter** | Visit + Stories (info cards & audio) + Edge | Museums, small sites, CSR "amenity" projects |
| **Standard** | Visit + Gate + Flow + Stories + Edge | Busy ticketed monuments (the main product) |
| **Premium** | Standard + AR/3D Stories + Immersive + Twin | Flagship sites, state showcase projects |

---

## 6. Business model and pricing hypotheses

All prices are **[assumption]**, meant to start the team discussion. Validate them in customer interviews (Phase 0).

### 6.1 Revenue streams

| Stream | How it works | Indicative price **[assumption]** |
|---|---|---|
| **Pilot fee** | 90-day paid pilot at one site (can be CSR- or grant-funded) | ₹10–20 lakh |
| **Setup fee** | Site mapping, content pack, hardware install, training | ₹8–25 lakh per site (size-dependent) |
| **Annual licence** | Software, updates, support, content refresh | ₹5–15 lakh per site per year |
| **Story Packs** | Research, script, audio in 2+ languages, images per monument | ₹2–5 lakh per monument |
| **AR / 3D content** | 3D scan, AR model, reconstruction | ₹4–12 lakh per monument |
| **Immersive revenue share** | Paid VR/XR experiences sold to visitors on site | 20–40% share of ticket revenue |
| **Directory listings** | Local businesses pay for a verified listing or "featured" spot | ₹500–2,000 per business per month |
| **Hardware** | At cost + margin, or bundled into setup | Pass-through |

### 6.2 Rough cost per site **[assumption — get vendor quotes]**

| Item | Estimate |
|---|---|
| Edge mini-server + UPS/battery | ₹1–2 lakh |
| Outdoor Wi-Fi access points (5–15 depending on site size) | ₹1.5–6 lakh |
| Gate scanners (rugged Android handhelds/tablets, 4–8) | ₹1–3 lakh |
| Installation, cabling, site survey | ₹1–3 lakh |
| Content pack (map, listings, 10–20 monument cards, 2 languages, audio) | ₹3–8 lakh |
| **Total one-time cost per standard site** | **≈ ₹8–22 lakh** |
| Yearly running cost (support visits, content updates, spares) | ≈ ₹2–4 lakh |

**Takeaway for discussion:** setup fees should roughly cover one-time costs. The **annual licence is the profit engine**, and each additional site reuses the same software, so the margin improves with every site.

### 6.3 Simple scenario **[assumption]**

| | Year 1 (2027) | Year 2 (2028) | Year 3 (2029) |
|---|---|---|---|
| Live sites | 1 pilot | 5–8 (one circuit) | 20–30 (2–3 states) |
| Setup revenue | ₹10–20 L (pilot) | ₹60 L – 1.6 Cr | ₹2–5 Cr |
| Recurring (licence + content + listings) | — | ₹30–90 L | ₹1.5–4 Cr |

These figures show the shape of the business, not a forecast. Replace them once the pilot price and customer pipeline are known.

---

## 7. The roadmap

Timeline starts **December 2026**. Rajasthan's peak tourist season runs roughly **October–March**, and the monsoon months are quieter. **The pilot should run in peak season** so the results are convincing.

```
2026 Dec ─ 2027 Feb   PHASE 0  Validate & prepare
2027 Mar ─ 2027 Aug   PHASE 1  Build the MVP
2027 Sep              PHASE 1b Soft launch at the pilot site (staff only)
2027 Oct ─ 2027 Dec   PHASE 2  Pilot in peak season (90 days)
2028 Jan ─ 2028 Jun   PHASE 3  Commercial launch & first circuit
2028 Jul onwards      PHASE 4  Scale + immersive modules
```

### PHASE 0 — Validate & prepare (Dec 2026 – Feb 2027, ~3 months)

**Goal:** confirm someone will buy it, pick the pilot site, and remove early risks.

| Workstream | Activities | Output |
|---|---|---|
| Customer discovery | 15–20 interviews: site managers, trust officials, tourism dept officers, gate staff, CSR heads, tour guides | Interview notes; top 5 pains ranked; price reactions |
| Visitor research | Short surveys at 2–3 sites (phone usage, languages, connectivity, willingness to install an app) | Visitor needs summary |
| Pilot site selection | Shortlist 3 sites; check connectivity, footfall, ticketing setup, decision-maker | Signed letter of intent (LOI) or MoU with 1 site |
| Name & brand | Trademark search for "HeritageFlow" (clashes found); prepare alternative names | Cleared name |
| Regulations | Check permissions for installing equipment and drone survey at protected monuments (ASI/state rules); DPDP privacy obligations | Compliance checklist |
| Technical checks | Test Wi-Fi coverage through thick walls; test GPS accuracy at the site; check what ticket QR format is in use | Feasibility note |
| Funding | Identify a CSR partner (Adopt a Heritage 2.0) or grant/challenge to fund the pilot | Funding source agreed |
| Scope | Finalise the MVP list (from `mvp_feature_spec.md`) | Frozen MVP scope |

**Go / no-go gate:** one pilot site committed in writing, a funding source for the pilot, and no regulatory blocker. Without these, keep doing discovery rather than starting the build.

### PHASE 1 — Build the MVP (Mar – Aug 2027, ~6 months)

**Goal:** a working system that runs fully offline at one site.

| Month | Focus |
|---|---|
| Mar | Design: app screens, dashboard, zone map of pilot site; site survey & chokepoint measurement |
| Apr–May | Build: edge server, ticket QR + gate scanner app, offline map, content pack format |
| May–Jun | Build: crowd levels, suggested zones, dashboard, alerts, incident checklist |
| Jun–Jul | Content: monument cards, audio scripts & recordings (2 languages), directory listings |
| Jul–Aug | Testing: airplane-mode tests, load test (e.g. 5,000 visitors/day), power-cut test, security review |
| Sep | **Soft launch:** install on site, train staff, staff-only test, fix issues |

**Team for this phase [assumption]:**

| Role | People |
|---|---|
| Product manager / project lead | 1 |
| Mobile developers (Android + PWA) | 2 |
| Backend / edge-server developer | 1 |
| Dashboard (web) developer | 1 |
| UI/UX designer | 1 (part-time) |
| Content researcher & writer + translators + voice artists | 1 + freelancers |
| Field / hardware engineer | 1 |
| QA tester | 1 (part-time) |
| Business development / government liaison | 1 |

**Build budget for discussion [assumption]:** about ₹40–70 lakh for six months of this team (salaries plus freelancers), plus about ₹10–20 lakh for pilot hardware and content.

**Exit criteria:** every MVP feature works in airplane mode; gate scan under 2 seconds; the system survives a 4-hour power cut; staff are trained.

### PHASE 2 — Peak-season pilot (Oct – Dec 2027, 90 days)

**Goal:** prove the results with real numbers.

| Step | Detail |
|---|---|
| Baseline (2 weeks before go-live) | Measure current crowding: manual counts at chokepoints, gate queue times, visitor survey |
| Go-live | Visitor app promoted at the entrance (posters, staff, Wi-Fi landing page) |
| Weekly reviews | With the site manager: issues, feedback, content fixes |
| Festival test | Run through Diwali and the winter peak |
| Pilot report | Before/after comparison and case study |

**Pilot success measures (agree targets with the site before starting):**

| Measure | Example target **[assumption]** |
|---|---|
| Visitors who use the app or web page | ≥ 25% |
| Visitors who follow the "visit Zone X first" suggestion | ≥ 30% of app users |
| Peak occupancy in the busiest zone | Down 10–20% vs baseline |
| Gate scan time | < 2 seconds |
| System uptime without internet | ≥ 99% |
| Visitor satisfaction | ≥ 4 / 5 |
| Site manager would recommend / renew | Yes |

**Go / no-go gate:** the site renews or converts to a paid licence, and at least 3 of the targets are met.

### PHASE 3 — Commercial launch (Jan – Jun 2028)

**Goal:** turn one pilot into a repeatable business.

- Publish the pilot case study, with permission.
- Launch the website (per `website_architecture.md`), using real pilot results.
- **Circuit sale:** offer 5–8 sites on one tourism circuit, e.g. the Jaipur forts (Amer, Jaigarh and Nahargarh, which Rajasthan plans to link) or a Udaipur/Mewar circuit.
- Register on **GeM** (Government e-Marketplace) for easier government purchasing.
- Respond to state tenders and EOIs; partner with a larger system integrator for big tenders.
- **Phase 2 features:** ticketing integration, CCTV/counter connector, best-time tips, web/WhatsApp info, accessibility info, more languages, AR labels and 3D views.
- Build a reusable **content library** so each new monument costs less.

### PHASE 4 — Scale & immersive (Jul 2028 onwards)

- **Multi-site dashboard** for state tourism departments
- **Immersive module:** VR tours of closed areas, XR kiosks (using Plinkmind's XR hardware), AR experience points placed to draw visitors to quieter zones (the "AR/VR dispersal hubs" from the challenge entry)
- **Digital twin module:** a 3D site model to test new routes, closures and festival plans
- Optional **BLE beacons** and better indoor positioning for complex interiors
- New states (Gujarat, Madhya Pradesh), museums, pilgrimage sites, and later international heritage sites

---

## 8. Go-to-market plan

| Channel | Approach |
|---|---|
| **Private trusts & palace-museums** | Direct founder-led sales; offer a co-branded pilot |
| **CSR partners (Adopt a Heritage 2.0)** | Pitch HeritageFlow as a ready "digital amenity" package that a company can fund at an ASI monument |
| **State tourism departments** | Pilot-first proposal; attend tourism conclaves (e.g. KPMG/FICCI heritage tourism events) |
| **Challenges & grants** | Enter crowd-management and smart-tourism challenges for funding and visibility |
| **System integrators & CCTV vendors** | Partner rather than compete: they bring cameras and control rooms, we bring the visitor app, gates and offline edge |
| **Local businesses** | Free basic listing, paid featured listing; they promote the app to tourists |
| **Visitors** | Entrance posters, Wi-Fi landing page, tour guide referrals, hotel desks |

**Sales message by buyer:**
- *Site manager:* "Know how many people are inside each zone, right now, even with no signal."
- *Tourism department:* "Spread visitors across the whole site, with proof in the numbers."
- *CSR partner:* "A visible, modern amenity at a national monument that every visitor uses."
- *Trust / hotel:* "Turn your history into a premium experience guests pay for."

---

## 9. Partnerships to consider

| Partner type | Why |
|---|---|
| Ticketing providers (ONDC apps, state portals) | Read their QR tickets at our gates |
| CCTV / people-counting vendors | Feed accurate counts into our dashboard |
| Telecom / Wi-Fi hardware vendors | Reliable outdoor Wi-Fi at reasonable cost |
| Historians, universities, archaeology departments | Accurate, credible content |
| Voice artists & translators | Multilingual audio |
| Local tourism bodies & guide associations | Trust, adoption, content checks |
| 3D-scanning / drone survey firms | Digital twin and AR models |

---

## 10. Risks and how to reduce them

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Slow government buying | High | High | Start with private trusts and CSR-funded projects; register on GeM; pilot-first |
| Low app adoption by visitors | High | High | Wi-Fi landing page (no install needed), entrance staff help, tickets shown in the app, useful features (toilets, food) |
| Name conflict ("HeritageFlow") | Medium | Medium | Trademark search in Phase 0; prepare a backup name |
| Permissions at protected monuments | Medium | High | Early conversations with the site authority; small, non-invasive hardware |
| Wi-Fi coverage through thick walls | Medium | Medium | Site survey first; more access points; the app works fully offline anyway |
| Inaccurate crowd counts | Medium | Medium | Label as estimates; gate counts as the base; add CCTV/counter input later |
| Outdated offline content (prices, hours) | High | Low–Med | "Last updated" on every listing; monthly content refresh in the licence |
| Strong CCTV-AI competitors | High | Medium | Position as the visitor and offline layer; partner with them |
| Privacy & data law (DPDP) | Medium | High | Anonymous counting, opt-in location, data deletion, no facial recognition; main DPDP duties apply from **13 May 2027**, before the pilot |
| Cost overruns on 3D/AR content | Medium | Medium | Keep full AR out of the MVP; reuse a content library |
| Power cuts at site | Medium | Medium | Battery backup; offline-capable scanners |

---

## 11. Compliance checklist (to confirm in Phase 0)

- [ ] **DPDP Act 2023 & DPDP Rules 2025:** notified Nov 2025, phased over about 18 months; most obligations from **13 May 2027**. Covers consent, notices, deletion and breach reporting.
- [ ] Permission to install equipment at protected monuments (central / state archaeology authority)
- [ ] Drone survey permissions (for maps and 3D scans)
- [ ] Content accuracy sign-off by the site authority or historians
- [ ] Accessibility of the app (readable text, audio for low-literacy users)
- [ ] Security review of ticket QR signing and the dashboard

---

## 12. Success metrics by phase

| Phase | Key metrics |
|---|---|
| 0: Validate | Interviews done; LOI signed; funding source; name cleared |
| 1: Build | MVP features done; offline tests passed; staff trained |
| 2: Pilot | App adoption %, suggestion-follow %, peak zone reduction, scan time, uptime, satisfaction, renewal |
| 3: Commercial | Paid sites, pipeline value, revenue per site, cost per new site, content library size |
| 4: Scale | States, recurring revenue, renewal rate, immersive revenue share |

---

## 13. Decisions for the team

1. **Pilot customer type:** private trust, CSR-funded ASI monument, or state tourism department?
2. **Pilot site:** which 3 sites to shortlist?
3. **Tickets:** issue our own QR tickets, or read existing tickets (recommended), or both?
4. **Native app vs web app (PWA)** for the MVP. The web app needs no install; the native app is better offline.
5. **Languages at launch:** English + Hindi, plus which third?
6. **Name:** keep "HeritageFlow XR" after the trademark check, or rename?
7. **AR in the MVP:** keep it to info cards + audio (recommended), or include one AR showcase monument?
8. **Build in-house vs partner** for hardware installation and CCTV counting.
9. **Pricing model:** setup + licence (recommended), or per-visitor fee, or revenue share?
10. **Budget & team:** confirm the Phase 0–2 budget and hiring.
11. **Pilot funding:** customer-paid, CSR, or grant/challenge?
12. **Success targets:** agree the pilot targets in §7 with the pilot site.

---

## 14. Sources

**Market and policy**
- [KPMG India — Heritage reimagined: immersive, tech-enabled, experience-led tourism (Jul 2026)](https://kpmg.com/in/en/insights/2026/07/heritage-reimagined-driving-immersive-tech-enabled-and-experience-led-tourism.html)
- [KPMG India — Faith and flow: navigating crowds in India's sacred spaces (Aug 2025)](https://kpmg.com/in/en/insights/2025/08/faith-and-flow-navigating-crowds-in-indias-sacred-spaces.html)
- [Organiser — UP AI surveillance at Kashi, Ayodhya, Gorakhpur temples](https://organiser.org/2025/11/16/325923/bharat/up-to-install-ai-based-smart-surveillance-at-kashi-ayodhya-and-gorakhpur-temples-real-time-crowd-monitoring-planned/eOrganiser)
- [Free Press Journal — BMC proposes AI CCTV footfall system for tourist sites](https://www.freepressjournal.in/mumbai/mumbai-tourism-bmc-proposes-ai-powered-cctv-system-to-monitor-footfall-at-major-tourist-and-religious-sites)
- [Digit — How Varanasi is reimagining crowd flow](https://www.digit.in/features/general/smart-city-how-varanasi-is-reimagining-crowd-flow.html)
- [Toyota Mobility Foundation — Varanasi pilots AI crowd management (Jan 2026)](https://toyotamobilityfoundation.org/en/press-room/pressrelease01292026/)
- [WRI — Sustainable Cities Challenge finalists, Varanasi](https://www.wri.org/update/sustainable-cities-challenge-finalists-announced-transform-crowd-management-varanasi)
- [Intel — Vehant Technologies crowd detection case study](https://www.intel.com/content/www/us/en/content-details/852197/vehant-technologies-case-study-enhancing-crowd-detection-at-magh-mela-prayagraj-published-by-partner.html)
- [Context — Did AI fail to prevent the Kumbh stampede?](https://www.context.news/ai/did-ai-fail-to-prevent-fatal-stampede-at-indias-kumbh-festival)
- [NITI Aayog — Review of visitor facilities at ticketed monuments](https://www.niti.gov.in/sites/default/files/2023-03/Review%20of%20Visitor%20Facilities%20at%2050%20of%20116%20Ticketed%20Monuments%20in%20India.pdf)

**Rajasthan context**
- [NewKerala — Amer Fort / Hawa Mahal post-Diwali footfall (Nov 2026)](https://www.newkerala.com/news/a/from-amer-fort-hawa-mahal-jaipur-sees-post-diwali-851.htm)
- [Pink City Post — Jaipur heritage site fees from 1 Jan 2026](https://www.pinkcitypost.com/visiting-jaipurs-heritage-sites-to-cost-more-from-jan-1-what-tourists-should-know/)
- [ThePrint — Single smart card for entry to tourist sites in Rajasthan](https://theprint.in/india/single-smart-card-for-entry-to-tourist-sites-in-rajasthan-soon/1661432)
- [Construction World — Linking Amber, Jaigarh & Nahargarh forts](https://www.constructionworld.in/policy-updates-and-economic-news/rajasthan-govt-to-link-amber-jaigarh--nahargarh-forts-for-tourists/57292)
- [Infralens — RTDC Amber Fort light & sound tender (2026)](https://tenders.infralens.in/tender/concept-design-supply-installation-testing-and-commissioning-of-3-2026-rtdc-555454-1)

**Funding / CSR**
- [PIB — Adopt a Heritage 2.0 (Ministry of Culture)](https://pib.gov.in/PressReleasePage.aspx?PRID=2099146)
- [ThePrint — Adopt a Heritage 2.0: ASI ropes in corporates](https://theprint.in/india/adopt-a-heritage-2-0-asi-ropes-in-corporates-to-boost-infra-in-indias-3696-monuments/1746012)

**Competitors**
- [Smartify — Web & mobile apps for venues](https://smartify.org/partners/products/web-and-mobile-apps) · [Smartify offline downloads](https://smartify.org/partners/features/offline-downloads)
- [Locatify — museum & heritage guides](https://locatify.com/?p=32800)
- [izi.TRAVEL (App Store)](https://apps.apple.com/us/app/izi-travel-audio-tour-guide/id554726752)
- [YourStory — Augtraveler AR heritage](https://yourstory.com/2019/01/experience-india-heritage-ar-augtraveler)
- [Vihaar app (App Store)](https://apps.apple.com/in/app/vihaarapp/id6478943829)
- [CurlyTales — ASI online booking via ONDC apps](https://curlytales.com/india/trending/book-online-tickets-to-asi-monuments-like-taj-mahal-step-by-step-guide-inside/)

**Privacy law**
- [PIB — DPDP Rules 2025 notification (Nov 2025)](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf)
- [YourStory — DPDP Rules rollout over 18 months](https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months)

*Some figures come from news and vendor-published sources and haven't been independently verified. Re-check them before using them in proposals.*
