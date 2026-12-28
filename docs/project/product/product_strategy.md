# HeritageFlow XR — Product Strategy

*Plinkmind · Prepared 21 Nov 2026*

---

## 1. Brand context (what Plinkmind already is)

Sources: plinkmind.world (Home, R&D, Glamify XR pages). There was no `plinkmind_context.md` in the workspace.

| Area | What the website shows |
|---|---|
| Positioning | "Building realities in AR and VR". The team calls itself **"XR Optimizers"**, backed by a Sanskrit verse about using every resource well. |
| Services | Custom AR/VR development, 360° virtual tours (real estate, retail, hospitality), manufacturing digital twins and simulation, defence VR training, curriculum-mapped XR education modules |
| Own products / R&D | XR-Mirror / Glamify XR (smart mirror for luxury retail), XR glasses with a 120° holographic display, custom AI solutions |
| Industries | Education, Real Estate & Horticulture, Tourism, Defence, Healthcare, Retail |
| Proof points | AI Hackathon winner (personalised learning platform), "Our Valued Partners" section |

**Why HeritageFlow XR fits:** it brings four existing strengths into one tourism product: AR content, 360°/VR tours, digital twins, and AI/data.

**Brand voice to use:** confident, practical, rooted in India. The "resource optimiser" idea suits a product about spreading crowds evenly. *Optimise the site, not just the screen.*

---

## 2. Leaflet deep-dive

### 2.1 Core message
> **"Explore Heritage. Avoid Crowds. Experience History." — even without internet.**

The leaflet sells **one offline-first system for the whole visitor journey**: open the app → QR ticket → entry scan → offline map → less-crowded route suggestions → AR/XR content → exit scan → live counts on a manager dashboard.

### 2.2 Primary problem
Popular heritage sites are **unevenly crowded**. A few hotspots overflow while other areas sit empty. Managers have **no reliable data on how visitors move**, and many sites have **no internet**, so ordinary cloud apps fail there.

The six pain points the leaflet lists:

| # | Pain | Who feels it |
|---|---|---|
| 1 | Overcrowded hotspots | Visitor + Manager |
| 2 | Hard to find places and routes | Visitor |
| 3 | No internet in remote areas | Visitor + Operator |
| 4 | Little historical context | Visitor |
| 5 | Hard to find food, transport and stays | Visitor |
| 6 | No visitor-flow data | Manager (**the buyer**) |

### 2.3 Target audience

**Who pays (B2G / B2B):**
- Government heritage bodies: ASI circles, state tourism and archaeology departments (Rajasthan, Gujarat, MP)
- Temple and fort trusts, private palace-museums and heritage hotels (for example, fort-palace properties)
- Smart City SPVs and tourism development corporations (RTDC, GTDC, etc.)
- Museums upgrading to "Museum 2.0"

**Who uses it (B2C):** domestic and international tourists, school groups, and pilgrims at sites with poor connectivity.

**Who influences the purchase:** site staff (gate operators), local businesses (food, stays, crafts) that want to be listed.

The leaflet's content (Solanki dynasty, dal baati churma, Chokhi Dhani, ₹ pricing) shows it is aimed at **Rajasthan and Gujarat heritage circuits first**.

### 2.4 The "big idea"
> **Turn every heritage site into a self-guiding, self-measuring space, with no internet dependency.**

- For visitors, the phone becomes a **guide, map and time machine** (AR reconstructions).
- For managers, every gate scan and every opted-in app location becomes **live occupancy data**. This lets them manage crowds by **steering visitors** instead of forcing timed-slot bookings.
- The underlying technology is an **on-site local network** (a mini-server creating local Wi-Fi), so it works where 4G doesn't.

### 2.5 Leaflet strengths and fixes

**Keep:**
- The honesty notes ("counts are estimates", "content needs periodic updates") build trust with government buyers.
- The visitor journey with numbered steps is clear.
- Optional BLE beacons (small Bluetooth markers for indoor positioning), not mandatory, which lowers the cost to start.

**Fix:**
- The hero image is **Petra (the Monastery, Jordan)**, which clashes with the Indian-heritage focus. Swap it for an Indian monument.
- Typo: "ank open routes" → "and open routes".
- No pricing, pilot offer, or call to action. Buyers don't know what to do next.
- Nine slides repeat the "offline" message. Merge them into about 5 for a sales deck.

---

## 3. Productisation — four offerings

### Idea 1 — HeritageFlow Edge Kit *(core platform)* ⭐ Recommended
**What:** a packaged system per site:
- **White-label visitor app** (Android/iOS/PWA; site branding, offline maps, multilingual)
- **Edge box**: a local mini-server and Wi-Fi mesh that runs with no internet and syncs to the cloud when a connection is available
- **QR gate scanners**: signed QR tickets that can be verified offline
- **Manager dashboard**: live occupancy, zone heatmaps, gate status, alerts

**Plinkmind tech used:** AR/VR development, spatial computing, AI (crowd forecasting).

**Business model:** one-time setup (hardware + content mapping) + **annual licence per site** + optional per-visitor fee on ticket sales.

**Why it scales:** the same kit is reused at every site. Each new site only needs new map data and content.

### Idea 2 — Heritage Digital Twin & Crowd Simulator *(planning tool)*
**What:** a 3D replica of the site, built from drone photogrammetry (stitching drone photos into a 3D model), with crowd-flow simulation. Managers can test one-way routes, closed paths, festival-day surges and emergency evacuation before trying them on the ground.

**Plinkmind tech used:** manufacturing digital-twin and simulation experience.

**Business model:** project fee per site + yearly simulation subscription. Can be sold before Idea 1 as a "planning study" to get a foot in the door.

**Buyers:** Smart City SPVs, ASI conservation teams, festival and event authorities (melas, temple festivals).

### Idea 3 — Museum 2.0 Story Packs *(content-as-a-service)*
**What:** per-monument AR packs (3D reconstructions of ruined or altered structures, labelled architectural features, multilingual audio narration) plus **VR tours of areas visitors can't enter** (restricted chambers, fragile interiors).

**Delivery options:**
- inside the HeritageFlow app (AR on the visitor's phone)
- **on-site XR kiosks** using Plinkmind's XR-Mirror hardware or holographic XR glasses (a paid premium experience the site can resell)
- **school field-trip modules** mapped to the history curriculum (reuses the education vertical)

**Business model:** per-monument content fee + revenue share on premium kiosk and VR experiences.

### Idea 4 — Visitor Intelligence *(data product)*
**What:** anonymised, aggregated visitor-flow analytics across sites:
- dwell time per zone, peak-hour curves, routes taken vs. recommended
- footfall forecasts (AI) for staffing and festival planning
- monthly reports for tourism boards; benchmarks across a heritage circuit

**Privacy by design:** opt-in location only, no personal data in reports, visitors can delete their own data (as the leaflet promises). Must be aligned with India's **DPDP Act 2023**.

**Business model:** analytics subscription per site or per state circuit. This is the stickiest, most recurring revenue.

### Comparison

| | Edge Kit | Digital Twin | Story Packs | Visitor Intelligence |
|---|---|---|---|---|
| Solves pains | 1,2,3,5,6 | 1,6 | 4 | 6 |
| Plinkmind fit | High | High | Very high | Medium-High |
| Time to pilot | 3–4 months | 2–3 months | 1–2 months / monument | Needs Edge Kit data |
| Revenue type | Setup + licence | Project + sub | Content + rev-share | Subscription |
| Scalability | High (repeatable kit) | Medium | High (content library) | Very high (software) |

---

## 4. Recommendation

**Lead with the HeritageFlow Edge Kit as the platform, and sell Ideas 2–4 as upgrade tiers on top of it.**

| Tier | Includes | Positioning |
|---|---|---|
| **Flow** | Edge Kit: app, QR gates, dashboard | "Know your crowd. Guide your visitors." |
| **Flow + Stories** | + Museum 2.0 Story Packs (AR/VR) | "Bring history to life." |
| **Flow + Twin** | + Digital Twin & Crowd Simulator + Visitor Intelligence | "Plan before you build. Prove it with data." |

**Go-to-market path:**
1. **Pilot:** one mid-size Rajasthan or Gujarat site, 90 days, at a subsidised price. Measure hotspot reduction, app adoption and visitor satisfaction.
2. **Case study:** before/after heatmaps, which become the main proof on the website.
3. **Circuit sale:** sell to a state tourism body for 5–10 sites on one circuit (e.g. a Rajasthan fort circuit).
4. **Expand:** museums, temple trusts, then international heritage sites (where the Petra-style imagery would then make sense).

**Pilot success metrics:**
- % of visitors using the app
- peak-zone occupancy before vs. after
- share of visitors who follow the suggested route
- average dwell time in under-visited zones
- gate verification time per visitor
- visitor satisfaction (NPS)

**Key risks and how to reduce them:**

| Risk | Mitigation |
|---|---|
| Slow government procurement | Start with private trusts and heritage hotels; list on GeM (Government e-Marketplace) |
| Low app adoption | QR ticket *requires* the app or PWA; free Wi-Fi landing page on the edge box opens the app automatically |
| Positioning accuracy indoors | GPS + phone sensors + "I'm here" fallback; BLE beacons as an add-on |
| Stale offline content | CMS with a "last updated" date on every listing; syncs whenever the edge box has internet |
| Privacy concerns | Opt-in, anonymised, DPDP-compliant; data-deletion button in the app |
