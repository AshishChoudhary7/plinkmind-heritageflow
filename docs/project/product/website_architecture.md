# HeritageFlow XR — Marketing Website Architecture

*Plinkmind · Prepared 21 Nov 2026 · Product: HeritageFlow XR platform (Edge Kit + upgrade tiers; see `product_strategy.md`)*

**Goal of the site:** turn heritage-site decision makers into **pilot enquiries**. It is a B2B/B2G sales site, not a consumer app store page.

**Primary conversion:** "Book a Pilot Walkthrough".
**Secondary conversions:** download the brochure (PDF), "Try the crowd simulator", WhatsApp chat.

---

## 1. Copywriting angle

### Core hook
> **Every visitor guided. Every crowd balanced. No internet needed.**

### Value proposition (one line)
> HeritageFlow XR is the offline-first system that guides visitors through your heritage site, brings its history to life in AR, and gives you live crowd data, even where there's no signal.

### Messaging by audience

| Audience | What they care about | Headline angle |
|---|---|---|
| Site managers / ASI circles | Safety, congestion, reporting | "See where your visitors are, right now." |
| Tourism departments | Footfall, visitor satisfaction, revenue | "Spread tourists across the whole site and the whole circuit." |
| Trusts & heritage hotels | Guest experience, premium revenue | "Turn every wall into a story guests pay to hear." |
| Museums | Engagement, younger audiences | "Museum 2.0: AR, VR and audio in 12 languages." |

### Tone
Confident, plain, India-first, matching Plinkmind's "XR Optimizers" positioning. Use the **resource-optimiser** idea: *"Your site already has room for everyone. We help visitors find it."*

### Proof to show
Pilot heatmaps (before/after), number of languages, average gate scan time, uptime with no internet, the AI hackathon award, partner logos.

---

## 2. Sitemap

```
/                         Home (single long scroll — the main sales page)
/how-it-works             Visitor journey + offline architecture, in depth
/demo                     Interactive: 3D twin + crowd simulator + mock dashboard
/solutions
   /heritage-sites        For ASI / tourism departments
   /museums               Museum 2.0 Story Packs
   /trusts-and-hotels     Premium AR/VR experiences
/pricing                  Three tiers + "start with a pilot"
/case-studies             Pilot results (heatmaps, metrics)
/privacy-and-security     Offline data, DPDP compliance, data deletion
/resources                Brochure, blog, FAQ
/book-a-pilot             Form + calendar booking
```

---

## 3. Home page flow (section by section)

| # | Section | Content | Interactive element |
|---|---|---|---|
| 1 | **Hero** | Hook headline, sub-line, "Book a Pilot" + "Try the Demo" buttons | A slowly rotating **3D model of an Indian monument** with crowd-density zones glowing red/yellow/green |
| 2 | **The problem** | 6 pain points from the leaflet, shortened to 3 cards: Crowded hotspots · Lost visitors · No signal | Scroll animation: crowd dots pile into one zone |
| 3 | **The solution** | One system, five parts: App · QR Tickets · Offline Maps · Crowd Monitoring · AR/XR | Clickable phone mockup that switches between app screens |
| 4 | **How it works** | The 8-step visitor journey from the leaflet, as a horizontal timeline | Each step animates as you scroll |
| 5 | **Offline-first explained** | Phone ↔ edge box ↔ gates ↔ dashboard diagram; "Works with zero internet" | Toggle **"Internet: ON / OFF"**: everything keeps working |
| 6 | **Crowd simulator teaser** | "Watch Zone B empty out." | Mini simulator (see §4.2) with a link to the full `/demo` |
| 7 | **AR Story Packs** | Bring history to life: reconstructions, audio, 12 languages | **"View in AR"** button: puts a 3D monument on the buyer's desk (on phones) |
| 8 | **For managers** | Dashboard screenshots: live count, heatmap, alerts, reports | Animated mock dashboard with sample data |
| 9 | **Who it's for** | Heritage sites · Museums · Trusts & hotels | Cards linking to `/solutions/*` |
| 10 | **Pricing preview** | Flow · Flow + Stories · Flow + Twin; "Start with a 90-day pilot" | — |
| 11 | **Proof** | Pilot metrics, award, partner logos, quote | Before/after heatmap slider |
| 12 | **Trust** | Privacy (opt-in, anonymised, deletable), works offline, honest estimates | — |
| 13 | **FAQ** | Hardware? Indoor accuracy? Content updates? Cost? Languages? | Accordion |
| 14 | **Final CTA** | "Bring HeritageFlow to your site" + booking form | Calendar embed |

---

## 4. Tech integration — making the website itself an XR experience

The idea: **the website is the first demo.** A buyer should *feel* the product before speaking to sales.

### 4.1 3D monument and "View in AR"
- Show a lightweight 3D model of a sample monument (built by Plinkmind's photogrammetry/3D team) that the visitor can rotate.
- On phones, a **"View in AR"** button places it on the buyer's table using the phone camera. No app download needed: it uses the phone's built-in AR viewer (Android Scene Viewer / iPhone Quick Look).
- Tool: **`<model-viewer>`** by Google, which handles this with one HTML tag.

### 4.2 Interactive crowd simulator (the "wow" moment)
- A top-down map of a sample site split into Zones A/B/C, with hundreds of animated dots (visitors).
- The buyer can **close a path, add a festival surge, or turn on "suggested routes"** and watch the zone percentages and colours change (Normal < 60%, Approaching 60–80%, High > 80%, as in the leaflet).
- Runs entirely in the browser with simple agent rules (each dot picks the least-crowded next zone). No server needed.
- Tools: **MapLibre GL** (open-source map) + **deck.gl** (fast drawing of many points / heatmaps), or **React Three Fiber** for a 3D version.
- A small line chart next to the map shows zone occupancy over time.

### 4.3 Mock manager dashboard
- Same layout as the real product: live visitor count, gate status, zone heatmap, hourly footfall chart.
- Fed by **fake but realistic data** generated in the browser, so it always looks alive.
- Tool: **Recharts** or **Apache ECharts** for charts.

### 4.4 Virtual site tour (360°)
- Reuses Plinkmind's 360° virtual-tour service: a walk-through of a heritage site with AR labels ("Main Shrine, 11th century").
- Works with VR headsets through **WebXR** (the browser standard for VR/AR) for in-person demos at trade fairs.
- Tool: **Pannellum** or **Marzipano** for 360° images; React Three Fiber + `@react-three/xr` for headset mode.

### 4.5 AI assistant
- "Ask HeritageFlow" chat: answers buyer questions (hardware, cost, privacy) from the site content and brochure.
- Can qualify leads (site type, daily footfall, state) and hand them to the booking form.
- Tool: Claude API (model `claude-sonnet-5-5`) with the site's FAQ and brochure as reference material.

### 4.6 Trade-fair / kiosk mode
- A full-screen `/demo?kiosk=1` view for Plinkmind's **XR-Mirror** or a large touchscreen at tourism expos (e.g. SATTE, Rajasthan Domestic Travel Mart). Loops through the simulator and the AR monument.

---

## 5. Recommended tech stack (with plain-language explanations)

| Layer | Choice | What it is / why |
|---|---|---|
| Framework | **Next.js 15 (React)** | The website "engine". Pages load fast, rank well on Google, and it handles both simple pages and heavy 3D demos. |
| Styling | **Tailwind CSS** | Ready-made styling classes; makes it quick to match the dark-blue / neon leaflet look. |
| Animation | **Framer Motion** + **GSAP ScrollTrigger** | Scroll-driven animations (crowd dots moving, timeline steps appearing). |
| 3D | **React Three Fiber** (Three.js) + **drei** | Draws 3D models in the browser. |
| AR on phones | **`<model-viewer>`** | One tag gives "View in AR" on Android and iPhone. |
| VR headsets | **WebXR** via `@react-three/xr` | Lets the same 3D scene open in a VR headset. |
| Maps / heatmaps | **MapLibre GL** + **deck.gl** | Free, open-source map + fast heatmap/points layer for the simulator. |
| Charts | **Recharts** or **ECharts** | Dashboard charts. |
| Content (CMS) | **Sanity** | An editing panel so the marketing team can change text, case studies and blog posts without a developer. |
| 3D asset hosting | **Cloudflare R2** or Vercel Blob + **glTF/Draco** compression | Stores 3D models; compression keeps them small (<5 MB) for mobile. |
| Forms & booking | **Cal.com** embed + **HubSpot** (free CRM) | Pilot bookings land in the calendar; leads go into a CRM for follow-up. |
| Chat | **WhatsApp Business** link + Claude-powered assistant | WhatsApp is how Indian government and trust buyers often prefer to talk. |
| Analytics | **Plausible** or GA4 + **Microsoft Clarity** | Traffic, plus heatmaps of how buyers use the site (fitting for a crowd-heatmap product). |
| Hosting | **Vercel** | One-click deploys, global CDN, India edge locations. |
| Languages | **next-intl** | English + Hindi at launch; more regional languages later. |

**Why not stay on Wix?** Wix is easier to edit but can't run custom 3D, the crowd simulator, or WebXR well. Option if needed: keep plinkmind.world on Wix and host HeritageFlow on its own Next.js subdomain (`heritageflow.plinkmind.world`), linked from the main site.

**Performance targets:** Lighthouse score above 90 on mobile; 3D/simulator loads only when scrolled into view; a static image fallback for low-end phones.

---

## 6. Pricing page structure

| | **Flow** | **Flow + Stories** | **Flow + Twin** |
|---|---|---|---|
| Offline visitor app (white-label) | ✓ | ✓ | ✓ |
| QR tickets + gate scanners | ✓ | ✓ | ✓ |
| Edge box (local server + Wi-Fi) | ✓ | ✓ | ✓ |
| Manager dashboard | ✓ | ✓ | ✓ |
| AR Story Packs + multilingual audio | — | ✓ | ✓ |
| VR tours of restricted areas | — | ✓ | ✓ |
| Digital twin + crowd simulator | — | — | ✓ |
| Visitor Intelligence reports | Basic | Basic | Advanced + AI forecasts |
| CTA | Book pilot | Book pilot | Talk to us |

Show "**Custom quote, starts with a 90-day pilot**" instead of fixed prices. Government buyers expect a tender or quote, and per-site costs depend on size and hardware.

---

## 7. SEO and launch plan

- **Target keywords:** "heritage site crowd management", "smart heritage India", "offline museum guide app", "AR heritage tour", "digital twin heritage site", "ASI smart ticketing".
- **Content:** blog posts on crowd safety at festivals, Museum 2.0, offline tech explained; one case-study page per pilot.
- **Launch order:**
  1. **Week 1–3:** Home, How it works, Book a Pilot, `<model-viewer>` AR.
  2. **Week 4–6:** crowd simulator + mock dashboard (`/demo`).
  3. **Week 7–8:** Solutions pages, pricing, Sanity CMS, Hindi version.
  4. **After the first pilot:** case study with real before/after heatmaps.

---

## 8. Open decisions

- Which real monument to model for the demo (needs permission or an openly licensed 3D scan).
- Domain: subdomain of plinkmind.world vs. a standalone `heritageflow.in`-style domain.
- Who owns content updates after launch (marketing team via Sanity).
