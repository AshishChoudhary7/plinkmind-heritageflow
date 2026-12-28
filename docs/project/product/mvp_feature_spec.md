# HeritageFlow XR — MVP Feature Spec

*Plinkmind · Prepared 21 Nov 2026 · Source: the 9-slide HeritageFlow XR leaflet only*

---

## 1. Purpose

The leaflet describes the full product vision. This spec decides **what goes into version one**: the smallest product that can run at **one real heritage site, with no internet**, and still deliver the leaflet's main promise:

> *"To make visiting easier, more informative, and better organized — even without internet."*

Every feature the leaflet mentions is listed below and placed in one of three groups:

| Label | Meaning |
|---|---|
| **MVP** | Must work at the first site. Without it, the leaflet's main promise breaks. |
| **Phase 2** | Shown in the leaflet and valuable, but the first site can run without it. Build after the MVP is live. |
| **Later / Optional** | Long-term vision, or the leaflet itself calls it optional. Needs more hardware, cost or research. |

---

## 2. MVP in one sentence

> A visitor gets a QR ticket in an offline app, is scanned in and out at the gate, explores with an offline map that shows crowd levels and suggests a quieter zone, reads and hears the story of each monument, finds nearby food and facilities, and the site manager watches live visitor numbers on a dashboard. All of this runs on a local on-site network with no internet.

---

## 3. System parts (from the "Offline-First Architecture" slide)

| Part | What it is | MVP? |
|---|---|---|
| **Visitor app** | Phone app with all content stored on the device | MVP |
| **Local mini-server** | A small computer at the site that creates its own Wi-Fi network. No internet needed. | MVP |
| **Gate scanners** | Devices at entry and exit that scan ticket QR codes | MVP |
| **Management dashboard** | Screen for site staff, connected to the local Wi-Fi | MVP |
| **Pre-loaded content** | Maps, history, listings, tickets data, AR content packed into the app | MVP |
| **BLE beacons** | Small Bluetooth markers for better indoor positioning | Later / Optional (the leaflet says "not a core requirement") |

---

## 4. Feature list by module

### 4.1 Visitor app — core

| Feature (leaflet wording) | Priority | Notes |
|---|---|---|
| Works without internet | **MVP** | All screens must work in airplane mode once content is downloaded. |
| Downloaded maps, routes, history, images, listings | **MVP** | One "content pack" per site, downloaded in advance or over site Wi-Fi. |
| Home screen tiles: Map & Guide · AR/XR · My Ticket · Nearby Places · Crowd Info | **MVP** | Same five tiles as the leaflet's app mockup. |
| Multilingual information | **MVP** (2 languages) | Start with English + Hindi. More languages in **Phase 2**. |
| Easy and user-friendly | **MVP** | Large buttons, works on mid-range Android phones. |
| Search places | **MVP** | Simple text search over the content pack. |
| Saved places | Phase 2 | "Saved" tab in the bottom navigation. |
| User can delete their personal data | **MVP** | Leaflet promise (slide 4, step 8). One button in Settings. |

### 4.2 Ticket QR verification

| Feature | Priority | Notes |
|---|---|---|
| Unique QR ticket per visitor (e.g. "Ticket ID HF528763") | **MVP** | Shown under "My Ticket". |
| Ticket available in the app offline | **MVP** | |
| Entry scanning at the gate | **MVP** | Green "Entry Accepted" with ticket ID and entry time. |
| Exit scanning at the gate | **MVP** | Needed to know how many people are still inside. |
| Offline verification | **MVP** | Scanner checks the ticket against the local server, with no internet. |
| Rejection reasons: Invalid QR · Already Used · Signature Error · Invalid Ticket | **MVP** | Red "Rejected" screen with the reason, as in the leaflet. |
| Visitor record management | **MVP** (basic) | List of tickets with entry/exit times, for staff. |

### 4.3 Location and navigation

| Feature | Priority | Notes |
|---|---|---|
| GPS + offline map (outdoor areas, open routes) | **MVP** | GPS works without internet (leaflet "Key Points"). |
| Find attractions, facilities and routes on the map | **MVP** | Pins for monuments, toilets, water, medical help, exits. |
| User location and nearby places | **MVP** | Blue dot + "near me" list. |
| Manual "I'm here" option | **MVP** | Visitor taps their spot on the map when GPS is weak. Cheap and reliable fallback. |
| Route line on the map to a chosen place | **MVP** | Simple path drawn on the map. |
| Turn-by-turn navigation | Phase 2 | Step-by-step directions need detailed path data for the site. |
| Phone sensors for indoor estimates (accelerometer, gyroscope, compass) | Phase 2 | Needs testing per site; the leaflet notes it "depends on the device". |
| Camera-based positioning (match with visual map or 3D model) | Later / Optional | Needs a 3D scan of the site. |
| BLE beacons for indoor accuracy | Later / Optional | Needs installation and maintenance. |

### 4.4 Crowd monitoring and alternative routes

| Feature | Priority | Notes |
|---|---|---|
| Overall occupancy from entry/exit counts | **MVP** | Entries minus exits = people inside now. |
| Zone estimates from anonymous app location | **MVP** | Only from visitors who allow location. |
| Configured capacity limit per zone (e.g. Zone B 450/500) | **MVP** | Set by site staff on the dashboard. |
| Three crowd levels: Normal (0–60%) · Approaching limit (60–80%) · High (>80%) | **MVP** | Green / yellow / red, same as the leaflet. |
| Crowd heatmap in the app | **MVP** | Coloured zones on the offline map, refreshed when on site Wi-Fi. |
| "Suggested route: visit Zone C first (currently less crowded)" | **MVP** | Simple rule: suggest the least crowded zone the visitor hasn't visited yet. |
| All counts labelled as **estimates** | **MVP** | Required by the leaflet's "Important Note". |
| Balance visitor flow across the site | **MVP** (via the suggestion above) | |
| Recommended route with multiple stops ("Main Monument → Hidden Temple → Museum Gallery") | Phase 2 | A planned tour that updates with crowd levels. |
| No time-slot booking needed | **MVP** | Design principle: manage crowds by guidance, not slots. |

### 4.5 Management dashboard

| Feature | Priority | Notes |
|---|---|---|
| Live visitor count (current inside) | **MVP** | e.g. "Current Visitors 245". |
| Total visitors today | **MVP** | e.g. "Total Visitors Today 1,320". |
| Gate status (online/offline, scans per gate) | **MVP** | |
| Crowd heatmap by zone | **MVP** | Same zones and colours as the app. |
| Live crowd alerts | **MVP** | Alert when a zone crosses 80%. |
| Set zone capacity limits | **MVP** | |
| Recommend alternative routes (push a suggestion to the app) | **MVP** | Staff can force "Visit Zone C first" for all visitors. |
| Temporarily hold entry | Phase 2 | A switch that tells gate staff to pause entries. Staff can do this by hand in the MVP. |
| Apply one-way walking routes | Phase 2 | Needs map editing on the dashboard. |
| Follow safety and emergency procedures | **MVP** (as a checklist) | Link to the site's own emergency plan; no automation. |
| Visitor flow analytics (history, trends) | Phase 2 | MVP shows today only. |

### 4.6 AR / XR heritage guide

| Feature | Priority | Notes |
|---|---|---|
| Historical descriptions per monument ("Main Temple — built in the 11th century by the Solanki Dynasty") | **MVP** | Text + images in the content pack. |
| Audio narration, multilingual ("Play Audio") | **MVP** | Pre-recorded audio files stored on the phone. |
| Scan a monument to open its info card | **MVP** | Scan a QR plaque at each monument (simple, works on every phone). |
| AR labels and arrows on the camera view ("Carved Pillar — Sandstone, 12th Century") | Phase 2 | Needs AR-capable phones and per-monument setup. |
| "View 3D" — 3D model of a monument | Phase 2 | Needs 3D scans; models must be small enough to store offline. |
| Reconstructed architectural features (e.g. "Reconstructed Roof") | Later / Optional | Needs historical research + 3D modelling per monument. |
| VR — explore inaccessible areas | Later / Optional | Needs VR headsets or 360° content. |
| XR — combine real surroundings with virtual reconstructions | Later / Optional | |
| Digital twin — test crowd scenarios, routes and closed paths before using them | Later / Optional | Needs a full 3D model of the site + simulation. |

### 4.7 Offline local discovery guide

| Feature | Priority | Notes |
|---|---|---|
| Categories: Heritage · Food · Shopping · Stay · Transport · Facilities | **MVP** | |
| Events (cultural events and entertainment) | Phase 2 | Event details go out of date quickly offline. |
| "More — other nearby attractions" | Phase 2 | |
| Listing fields: Name & location · Description · Price range · Opening hours · **Last updated** | **MVP** | All five fields from the leaflet. "Last updated" is required, because the app can't know if a place has closed. |
| Filter: Near Me | **MVP** | |
| Filter: Must Visit | **MVP** | |
| Filter: Local Favourites | Phase 2 | Needs curated content. |
| Filter: Recommended Route | Phase 2 | Same as the multi-stop route in 4.4. |
| Distance and walking time ("2.1 km, 10 min walk") | **MVP** | Calculated on the phone. |
| Content from reliable sources: tourism authorities, site managers, verified businesses | **MVP** | Process, not software: who collects and checks listings. |

---

## 5. The visitor journey, checked against the MVP

The leaflet's 8 steps (slide 4) all work in the MVP:

| Step | Leaflet | MVP feature that delivers it |
|---|---|---|
| 1 | Open the app | Offline visitor app + content pack |
| 2 | Access ticket QR code | My Ticket (unique QR, stored offline) |
| 3 | Scan at entry gate | Gate scanner + local server, offline verification |
| 4 | Explore with offline map | GPS offline map, facilities, "I'm here" |
| 5 | Get smart recommendations | Crowd levels + "Visit Zone X first" suggestion |
| 6 | Experience AR / XR content | Monument info cards, images, audio *(full AR is Phase 2)* |
| 7 | Scan at exit gate | Exit scan |
| 8 | Update visitor count & manage data | Dashboard live count + visitor data deletion |

Step 6 is the only one reduced in the MVP: it uses scan-to-open info cards and audio instead of full AR. The heritage story still reaches every visitor, on every phone.

---

## 6. Quality requirements

| Requirement | Target |
|---|---|
| Works with no internet | 100% of MVP features, tested in airplane mode on site Wi-Fi only |
| Gate scan speed | Accept or reject in under 2 seconds |
| Phones supported | Android 9+ mid-range phones; iPhone via web-app (PWA) |
| Content pack size | Under 300 MB per site (audio and images compressed) |
| Crowd data refresh | Every 1–2 minutes while on site Wi-Fi |
| Local server uptime | Runs on battery backup for at least 4 hours during power cuts |
| Privacy | Location sharing is opt-in; no names on dashboard; visitor can delete data |

---

## 7. Questions the leaflet doesn't answer (need decisions before building)

1. **How does a visitor get the app at a site with no internet?** Options: download before travelling, or download it from the local mini-server over site Wi-Fi via a QR poster at the entrance.
2. **How is a ticket bought?** Online before the visit, at a counter, or in the app? Who handles payment?
3. **How is the QR ticket made tamper-proof offline?** Proposed: each ticket is digitally signed by the server, so a scanner can spot a fake ("Signature Error").
4. **What devices are the gate scanners?** A phone or tablet in a stand is cheapest; a turnstile is more expensive.
5. **How are zones drawn?** Site staff and Plinkmind agree on zone boundaries and capacity for each area.
6. **Who updates offline content, and how often?** The leaflet notes prices and hours change; someone must own monthly updates.
7. **Which languages after English and Hindi?** Depends on the site's visitors (e.g. Gujarati, Rajasthani, French, German).
8. **iPhone support:** a full app or the web-app version only for the pilot?

---

## 8. Out of scope for the MVP

- BLE beacons, camera-based positioning, sensor-based indoor positioning
- Full AR overlays, 3D models, reconstructions
- VR, XR and the digital twin
- Turn-by-turn navigation and multi-stop recommended routes
- Events listings and local favourites
- Hold-entry and one-way-route controls on the dashboard
- Historical analytics beyond today's numbers
- More than one site

---

## 9. Summary

| Group | Features | What it proves |
|---|---|---|
| **MVP** | Offline app, QR tickets with entry/exit scans, offline map + "I'm here", crowd levels with suggested zone, live dashboard, monument info + audio, local directory | The core promise: guided, organised visits with no internet |
| **Phase 2** | Full AR labels, 3D view, turn-by-turn, sensor positioning, multi-stop routes, events, more languages, hold-entry/one-way controls, history reports | A richer experience once the basics work at the site |
| **Later / Optional** | BLE beacons, camera positioning, reconstructions, VR, XR, digital twin | The immersive "HeritageFlow XR" vision |
