# Visitor app: UX audit and screen inventory

**Step 1 of the UI polish plan.** This is documentation only. No code has changed.
Checked on 2 Dec 2026 against the Campus Live (RIC) site, at phone size (390 × 844), in English and Hindi, starting as a brand-new visitor.
Screenshots are in [screens/](screens/).

---

## 1. The short version

The app does a lot, and most of it works. It feels uneven to a new visitor for three reasons:

1. **There's no clear first step.** The app opens on the Ticket tab. Home then puts a long *Jaipur city guide* first, so the things you need on campus (map, ticket, crowd) sit near the bottom, about 5 screens down.
2. **The same idea shows up in several places, under different names.** "Places" appears as *Explore Jaipur*, *Places worth a visit*, *Nearby Places*, the *Close by* pop-up, and the numbered buildings on the map. "Crowd" appears in the advice banner, the Home tile, the Crowd tab and the map colours. Each version looks a little different.
3. **The visual language changes from screen to screen.** Icons come from three different sets (emoji, line icons, plain symbols). There are four button styles, and chips look different on every screen. The AR pages are dark and full-screen, while the rest of the app is light.

None of this is hard to fix. It's mostly *taking things away, reordering and making things consistent*, not new features.

---

## 2. Screen inventory

| # | Screen | Address | How a visitor gets there | What it's for | Screenshot |
|---|---|---|---|---|---|
| 1 | Welcome | any, first time only | Opening the app the first time | Explains privacy, location switch, **Start my visit** | [01](screens/01-welcome-en.png) |
| 2 | My Ticket (none yet) | `#/ticket` | Straight after Welcome; also the default on every launch | Get a QR ticket | [02](screens/02-ticket-empty-en.png) |
| 3 | My Ticket (QR) | `#/ticket` | After **Get my ticket** | Show at the gate | [03](screens/03-ticket-en.png), [Hindi](screens/14-ticket-hi.png) |
| 4 | Home | `#/home` | Home tab, logo | Welcome photo, Jaipur guide, On-campus tiles, "Start your visit" | [first view](screens/04b-home-first-view-en.png), [full page](screens/04-home-en.png), [Hindi](screens/12-home-hi.png) |
| 5 | Map & Guide | `#/map` | Map tab, Home tile, "Directions here", "Go" on Crowd | Pick From/To, route, steps, building list | [no route](screens/05-map-en.png), [with route](screens/06-map-route-en.png), [Hindi](screens/13-map-route-hi.png) |
| 6 | Live AR walking guide | `/visitor/ar/nav.html` | **AR guide** on the map | Camera view with arrows | not captured (needs a camera) |
| 7 | Building / place detail | `#/monument/<id>` | Map list, map pins, Home "Start your visit" | Photo, story, **Listen**, **Directions here** | [09](screens/09-place-detail-en.png) |
| 8 | Crowd Info | `#/crowd` | Crowd tab, Home tile | Zone map + busy level per zone | [07](screens/07-crowd-en.png) |
| 9 | Me & my data | `#/me` | Me tab | Location switch, what's stored, delete data | [08](screens/08-me-en.png) |
| 10 | Location test | `#/gps` | Small link on Me | GPS debugging (dots, accuracy table) | [11](screens/11-location-test-en.png) |
| 11 | AR demo | `#/ardemo` | Home tile "AR demo" | Video + two AR buttons | [10](screens/10-ar-demo-en.png) |
| 12 | AR: fort in your room | `/visitor/ar/castle.html` | AR demo button 1 | 3D fort over the camera | [15](screens/15-ar-fort.png) |
| 13 | AR: ruin restoration | `/visitor/ar/demo.html` | AR demo button 2 | Marker that restores a ruin | [16](screens/16-ar-restore.png) |
| 14 | "Close by" pop-up | sheet over Home | Appears once when the ticket is scanned at the gate | 3 nearest city places | not captured (needs a gate scan) |
| 15 | Emergency card | top of every screen | Control room presses Emergency | Leave now + way out | not captured (needs control room) |
| 16 | Advice banner | under the header | Server suggests a quieter zone | "Visit Zone X first" | not captured (needs a busy zone) |
| – | Nearby Places | `#/places` | Hidden on Campus Live (no entries) | Food / stay / transport | – |
| – | AR / XR (old) | `#/ar` | Off for Campus Live | Old fort video | – |

**The five tabs:** Home · Map · Ticket · Crowd · Me.
**Overlays:** the toast message, the Close-by sheet, the emergency card, the advice banner, the iPhone motion prompt on the AR pages.

---

## 3. What a new visitor goes through today

```
Open link ─► Welcome ─► Start my visit ─► Ticket (empty) ─► Get my ticket ─► QR
                                                                             │
                          (walks to gate, staff scan) ◄──────────────────────┘
                                     │
                                     ▼
                      auto-jump to Home + "You're checked in" + Close-by pop-up
                                     │
                         Home: Jaipur guide first …  scroll … scroll …  On campus tiles
                                     │
                     Map ─ choose From / To ─ route ─ (AR guide opens another page)
```

Where it goes wrong for a first-timer:

- **Before the gate:** fine. Welcome → ticket is short and clear. This is the best part of the app.
- **After the gate:** the visitor lands on Home and sees a big photo of the campus, then a *Jaipur pottery* feature. Nothing says "here's what to do now". The useful tiles are about 5 screens down.
- **Finding a building:** the visitor has to know that "Map" means "directions", then use two dropdowns. "From" defaults to *Gate 1* even after they're inside.
- **Every later visit:** the app always opens on Ticket, even after the ticket has been used.

---

## 4. Findings, most important first

Severity: **High** = confuses or blocks a new visitor · **Medium** = slows them down or looks unfinished · **Low** = polish.

### A. Structure and flow

| # | Severity | Finding | Where |
|---|---|---|---|
| A1 | High | **Home leads with the city guide, not the campus.** The "Explore Jaipur" section (filters, pottery feature, craft cards, 11 long place cards) comes before the *On campus* tiles. Home is about 4,600 px tall, roughly 5½ phone screens. | [04](screens/04-home-en.png) |
| A2 | High | **The app always opens on Ticket**, even after the visitor is inside or has left. After check-in, the useful start screen is Home or Map. | visitor.js start-up |
| A3 | High | **"Places" means five different things**: Explore Jaipur, Places worth a visit, Nearby Places (hidden here), the Close-by pop-up, and the numbered buildings ("monuments" in the code). A visitor can't tell which is which. | Home, Map, sheet |
| A4 | Medium | **Home's tiles repeat the tab bar.** Map, Ticket and Crowd are tabs *and* tiles. Only "AR demo" is unique, and it's buried. | [04](screens/04-home-en.png) |
| A5 | Medium | **Directions need two dropdowns and a checkbox before anything happens.** Most visitors think "take me to X", not "From … To …". "From" stays on Gate 1 unless GPS or "I'm here" is used. | [05](screens/05-map-en.png) |
| A6 | Medium | **The Map screen also has a full building list** that repeats the map pins, so the page is long and the map scrolls away. | [06](screens/06-map-route-en.png) |
| A7 | Medium | **The AR guide leaves the app** for a separate dark page with its own header and back arrow. The jump is jarring, and Back returns to the map in a different state. | Map → nav.html |
| A8 | Medium | **Location test is a staff/debug tool** that visitors can reach from Me (raw GPS dots, accuracy table, "skipped/used"). | [11](screens/11-location-test-en.png) |
| A9 | Low | **The tab bar shows on Welcome** but doesn't work there (every tab shows Welcome again). | [01](screens/01-welcome-en.png) |

### B. Words (labels and messages)

| # | Severity | Finding | Where |
|---|---|---|---|
| B1 | High | **"Zone A / B / C" is used as if visitors know it.** Visitors think in building names ("Data Centre", "RIC", "BTH"). Zone letters show on the map, Crowd, place chips and in route text ("Arrive at Zone C · BTH"). | Crowd, Map, Detail |
| B2 | Medium | **Route steps use survey wording**: "head north-west towards the south end of the west road". Visitors need landmarks: "Walk past the Data Centre, then turn right". | [06](screens/06-map-route-en.png) |
| B3 | Medium | **The header pill says "Site Wi-Fi"** even when the app is used over the internet (the RIC link is online). The "works without internet" claim on the hero is a tech detail, not something a visitor needs up front. | header, hero |
| B4 | Medium | **Crowd says "about 0% full"**. It reads like a broken number. "Plenty of space" is clearer. | [07](screens/07-crowd-en.png) |
| B5 | Low | **Me shows the raw ID** (`v_cebe9c80…`). It's honest, but it reads like an error code. | [08](screens/08-me-en.png) |
| B6 | Low | **Button text varies in style**: "Show me", "Go", "Directions here", "Directions ↗", "Start my visit", "🧊 Try it yourself: bring a fort into your room" (very long). | various |
| B7 | Low | The map legend is a sentence ("Dark circles are buildings…") instead of a small visual key. | [06](screens/06-map-route-en.png) |

### C. Look and consistency

| # | Severity | Finding | Where |
|---|---|---|---|
| C1 | High | **Bug: the "📍 Near me" and "⭐ Must visit" buttons have invisible text.** They're `<button class="chip">`, which takes the default white button text on a white chip, so only the emoji shows. | [04c](screens/04c-home-places-en.png) |
| C2 | Medium | **Three icon styles are mixed**: emoji (🗺 🎟 🚦 ✨ 📍), line icons (the craft filters) and plain symbols in the tab bar (⌂ ◎ ▣ ◐ ☺). Emoji also look different on every phone brand. | everywhere |
| C3 | Medium | **Chips look different on each screen**: filled navy "Show all", outlined craft chips, outlined zone chips, coloured "Comfortable now" chips, and the broken guide chips. | Home, Detail |
| C4 | Medium | **Cards vary**: some have a coloured left border (Crowd), some don't; corner radius and padding differ (ticket card vs place cards vs AR card). | Crowd, Ticket, AR demo |
| C5 | Medium | **The AR pages are a different app visually**: dark, small grey text, own header. The motion prompt sits on top of half-loaded text ("Bringing in the fort…" shows through). | [15](screens/15-ar-fort.png), [16](screens/16-ar-restore.png) |
| C6 | Low | **The campus hero photo is the map image**, so Home and Map open on the same picture. | [04b](screens/04b-home-first-view-en.png) |
| C7 | Low | The craft filter row scrolls sideways and shows a scrollbar on desktop browsers. | [04b](screens/04b-home-first-view-en.png) |
| C8 | Low | "Powered by Plinkmind Audience Flow" repeats on Welcome, Home and Me. | – |
| C9 | Low | Text size is small in places (12–13 px for addresses, hours, captions), which is hard to read outdoors in sun. | Home cards |

### D. Hindi

| # | Severity | Finding | Where |
|---|---|---|---|
| D1 | Medium | **Place names, addresses and some details stay in English** inside Hindi cards, so you get half-and-half lines. Names in English are fine, but hours and addresses should follow the language. | [12](screens/12-home-hi.png) |
| D2 | Low | Hindi text is longer, so some tiles and buttons wrap to 3 lines. The layout holds, but it feels crowded. | [12](screens/12-home-hi.png) |
| D3 | Low | The AR pages only switch to Hindi if they're opened from the app with `?lang=hi`. | AR pages |

### E. Access and comfort

| # | Severity | Finding |
|---|---|---|
| E1 | Medium | Grey "muted" text (#5b6678) on the sand background passes, but the small sizes make it hard to read in sunlight. |
| E2 | Medium | Map pins are about 26 px. They're tappable, but the numbered pins sit close together on the RIC blocks. |
| E3 | Low | Several emoji-only bits (📍 ⭐ 🕒) are read aloud oddly by screen readers. |

### What already works well (keep these)

- The **Welcome → ticket** start is short, friendly and private ("we never ask your name").
- The **ticket screen** is clear: a big QR, a status pill and a typed fallback number.
- The **place detail** page has a good structure: photo, title, status chips, Listen and Directions.
- The **colours mean something** (green / amber / red for crowds; gold for the main action), and that should stay.
- **Offline saving and the Hindi switch** are strong features most visitor apps don't have.

---

## 5. What this means for the redesign (input to step 2)

1. **Pick one main path:** *Arrive → get ticket → get in → find a building → see what's nearby.* Every screen should help one step of that.
2. **Change what Home shows over the visit.** Before entry, Home is about the ticket. Once inside, it's about "where to go now". After leaving, it's the city guide.
3. **One word per idea:** *Buildings* (on campus), *Around Jaipur* (city places), *Crowd* (busy levels). No zone letters for visitors.
4. **"Take me to …" in one tap** from any building, with "From" worked out automatically.
5. **A small design kit** (one icon set, one chip, one card, two button styles, a type scale) used everywhere, the AR pages included.
6. **Move staff/debug tools out** (Location test) to the control room.

## 6. Quick wins (small, safe, could ship first)

- Fix the invisible **Near me / Must visit** text (C1).
- Open on **Home** instead of Ticket once the ticket has been scanned in (A2).
- Move **On campus** above **Explore Jaipur** on Home (A1, a reorder only).
- Hide the **tab bar on Welcome** (A9).
- Change "about 0% full" to plain words (B4).
- Hide **Location test** from visitors (A8).

## 7. Not covered yet

- Real phones: the live AR guide, camera AR, the Close-by pop-up, the emergency card and the advice banner need a real device or a live gate scan.
- Staff screens (scanner, control room, report): this audit is only about the visitor app.
- Speed on the slow online route: covered in earlier notes, not repeated here.

**Next documents:** `02-journey-map.md` (the ideal new-visitor journey) → `03-design-principles-and-kit.md` → `04-redesign-plan.md` (phased).
