# Visitor app: design guidelines and before/after handoff

> **Superseded on 26 December 2026.** The visitor app was redesigned: the map fills the screen with a sheet over it, there are three tabs, and colours
> and components changed (`web/visitor/visitor.css`). The words and behaviour rules below still apply.

**What this is:** the rules we're following for the visitor app's UI, what changed between the old and new version, and what's still open.
It's written so you can hand it to another designer or AI model, with the pictures in [compare/](compare/), and ask for their suggestions.
Everything here is self-contained; no code knowledge is needed.

- Old version: commit `5447dc3` · screenshots in [screens/](screens/)
- New version: commit `7d3d3db` (live online, web only, 2 Dec 2026) · screenshots in [screens-new/](screens-new/)
- Before/after pairs: [compare/](compare/) (12 images, made by `make_compare.py`)
- Background: [01-ux-audit.md](01-ux-audit.md) (what was wrong) · [02-journey-map.md](02-journey-map.md) (the visitor journey)

---

## 1. The product in one paragraph

**Plinkmind Audience Flow** is a crowd and visitor system for heritage sites and campuses in Rajasthan, India. Visitors scan a QR code on a poster and the **visitor app** opens in their phone's browser (no install, no sign-up). It gives them an entry **pass** (a QR code checked by staff at the gate), a **map** with walking directions, live **crowd levels** per area, building stories with audio, an **AR demo**, and a guide to the city around the site. Staff use separate screens (gate scanner, control room). The example site in the screenshots is **Campus Live**, a government campus in Jaipur with a Data Centre, the Rajasthan International Centre (RIC) and a startup hub (BTH). Fort sites use the same app with their own words ("monuments" instead of "buildings").

## 2. Who we design for

- **Main user:** a first-time visitor who knows nothing about the app or the place. They're on their own phone (often a mid-range Android), outdoors in bright sun, sometimes on a weak signal, often in a hurry, and may prefer **Hindi**.
- They **scan, they don't read**. They came for an event or a visit, not for an app.
- **Not our user here:** gate staff, the control room, testers. Their tools live elsewhere.

**The one sentence:** *"Campus Live gets you in, gets you around, and tells you where it's quiet. It keeps working even if the signal drops."*

## 3. Guidelines (the rules we're following)

### Structure
1. **One job per screen.** Each screen answers one question: *Pass* = "how do I get in?", *Map* = "how do I get there?", *Home* = "what should I do now?", *Explore* = "what else is there?".
2. **Home changes with the visit.** It puts first what the visitor needs at that moment:

   | Visitor's state | Home leads with |
   |---|---|
   | No pass yet | "Get your pass" |
   | Pass not used yet | "Your pass is ready" + Show my pass |
   | Inside | "Where to?" (every building, one tap to a route), then crowd, then a small pass card |
   | Left | "Thanks for visiting" + Around Jaipur |
   | Emergency | A red "leave now / way out" card on top of every screen |

3. **The main path comes first; extras come after.** Get in → find a building → see what's busy. The AR demo and the city guide are on a separate *Explore* tab, never in front of the main path.
4. **Four tabs:** Home · Map · Pass · Explore. "Me & my data" (privacy, delete data) is a round button in the header, because it's important but rarely used.
5. **One tap to go somewhere.** Any building can be reached with **Take me there** from Home, the Map and the building page. The start point is worked out automatically (GPS, or the last known position, or Gate 1).
6. **Every screen names its next step** (a button), so there are no dead ends.
7. **Staff and debug tools never appear to visitors** (e.g. the GPS accuracy test).

### Words
8. **One word per idea, in the visitor's words:**

   | We say | We don't say |
   |---|---|
   | Pass | Ticket, QR ticket |
   | Buildings (forts: Monuments) | POI, places, zones |
   | Area names: "RIC", "Data Centre" | Zone A / B / C |
   | Quiet · Busy · Crowded | Comfortable, "about 0% full" |
   | Take me there | Directions here, Go, Show me |
   | Around Jaipur | Explore Jaipur, Places worth a visit, Nearby, Close by |
   | Saved info (only when offline) | Site Wi-Fi, Offline mode |

9. **Plain, short, friendly.** No technical words (Wi-Fi, GPS accuracy, server) unless something is wrong, and then say what to do.
10. **Hindi is a full equal.** Every visitor-facing text has a Hindi version. The choice is offered as two big buttons on the very first screen and as a header button afterwards. Proper names (RIC, BTH, place names) may stay in English.

### Look
11. **Colours carry meaning:** green / amber / red only for crowd levels; gold for the one main action on a screen; navy for headings, the header and selected things; red card for emergencies only.
12. **Two button styles:** *gold* (main action, one per screen area) and *outlined* (second action). Links in headings ("Open map ›") for navigation.
13. **One card style:** white, thin sand border, 16 px rounded corners, 16 px padding.
14. **Icons:** simple line icons (Lucide style) for navigation. Emoji are being phased out (they look different on every phone). *Not finished yet.*
15. **Readable outdoors (target, not fully met yet):** body text 15–17 px, small text no smaller than 13 px, tap targets at least 44 px tall. Some chips and small links are still under 44 px.
16. **Pictures help people recognise places:** each building has a photo thumbnail in lists.

### Behaviour
17. **Works without signal.** The app, the pass, the map and site info are saved on the phone. The pass always shows instantly.
18. **Private by default.** No name, phone number or email. Location sharing is anonymous, explained in one line, and can be turned off.
19. **The app reacts to the gate.** When the pass is scanned in, Home switches to "Where to?" with a "You're checked in" message. When scanned out, it says thanks and suggests places around the city.
20. **Emergency overrides everything** (control room switch): red card, vibration, "Show me the way out".

### Current design tokens

| Token | Value | Used for |
|---|---|---|
| Navy | `#14213d` | Header, headings, selected chips/tabs |
| Gold | `#e0a458` | Main buttons, step numbers |
| Sand (background) | `#faf6ef` | Page background |
| Sand 2 | `#f1e8d8` | Soft fills (icons, notes) |
| Line | `#e4dccd` | Card borders |
| Text / Muted | `#1b2433` / `#5b6678` | Body / secondary text |
| Green / Amber / Red | `#3baa6a` / `#e8a93a` / `#d9534f` | Quiet / Busy / Crowded |
| Teal | `#2ba8b5` | "You are here" dot |
| Radius | 16 px cards, 12 px buttons, pill chips | |
| Font | System UI (Segoe UI / Roboto) | |

### Constraints any suggestion must respect
- **Phone-first web app**, plain HTML/CSS/JavaScript, no framework, no build step, no outside fonts or CDNs (it must work offline on the site's own network).
- Also wrapped in a simple **Android app** (same pages). The Android build is done last.
- Must stay fast on mid-range phones and slow connections (the online link has ~0.5 s per round trip).
- The same app serves several sites; words like "Buildings"/"Monuments" come from each site's settings.
- Hindi works by translating the English text as each screen is drawn, so new text needs a Hindi entry.

## 4. Before and after

| # | Screen | What changed | Picture |
|---|---|---|---|
| 1 | Welcome | English / हिंदी buttons up front; one "Get my pass" button; tab bar hidden until the visit starts | [compare/01](compare/01-welcome.png) |
| 2 | After the first tap | Old: empty ticket page and a second button. New: the pass is already made | [compare/02](compare/02-after-start.png) |
| 3 | Home, before entering | Old: city guide filled Home (~5 screens before the campus tiles). New: "Your pass is ready", crowd, buildings | [compare/03](compare/03-home-before-entry.png) |
| 4 | Home, inside | New: "Where to?" with **Take me there** per building | [compare/04](compare/04-home-inside.png) |
| 5 | Map | "Where to?" first, "Starting from" second; crowd by area above the map; colour key; building list removed | [compare/05](compare/05-map-route.png) |
| 6 | Crowd | Tab removed; one line on Home and Map; Quiet / Busy / Crowded; no "0% full" | [compare/06](compare/06-crowd.png) |
| 7 | Building page | "Take me there" is the main button; area name instead of Zone A | [compare/07](compare/07-building.png) |
| 8 | Pass | Ticket → Pass; status says what to do next ("Show it again when you leave") | [compare/08](compare/08-pass.png) |
| 9 | Me & my data | Tab → header button; GPS test link removed | [compare/09](compare/09-me.png) |
| 10 | City guide | Moved to Explore; invisible "Near me / Must visit" labels fixed | [compare/10](compare/10-city-guide.png) |
| 11 | Hindi | Same structure; only proper names in English | [compare/11](compare/11-home-hindi.png) |
| 12 | After the exit scan | New: thanks + "Around Jaipur" sheet (used to pop up on entry instead) | [compare/12](compare/12-after-visit.png) |

All new screens: [screens-new/](screens-new/) (English 01–10, Hindi 11–15).

## 5. Still open (known gaps)

1. **Route steps use road wording**: "head north-west towards the south end of the west road". They should use landmarks ("walk past the Data Centre, turn right").
2. **Mixed icon styles**: tabs and header use line icons, but emoji remain in buttons, lists and chips.
3. **AR pages look like a different app** (dark, small grey text, their own header).
4. **Home is still long** once inside (six buildings, crowd, pass, extras). A search box or grouping may help on bigger sites.
5. **The pass screen is plain**: no site branding, date or visitor count; no brightness boost.
6. **No loading/empty/error states designed** beyond simple text (e.g. while the site info first loads).
7. **Not yet tested by real visitors**: a 5-person first-use test at the site is planned.
8. **Android app** still has the old layout until it's rebuilt.

## 6. Prompt for another AI model

Attach this file and the 12 images in `compare/` (and optionally `screens-new/`), then paste:

> You're a senior mobile product designer. Attached are the design guidelines for a visitor web app used at heritage sites and campuses in India, plus before/after screenshots of a redesign.
>
> 1. Review the **guidelines** (section 3): which rules are strong, which are missing or wrong for first-time visitors on phones outdoors (bilingual English/Hindi, weak signal)?
> 2. Review the **after** screenshots against those guidelines: list the top 10 problems, most important first, each with the screen, what's wrong, and a concrete fix.
> 3. Suggest solutions for the **open gaps** in section 5, especially landmark-based walking directions, a single icon style that works offline, and making the AR pages feel like part of the same app.
> 4. Say what you'd do **differently** from our structure (4 tabs, Home that changes with the visit, crowd folded into Map), and why.
>
> Respect the constraints in section 3 (plain HTML/CSS/JS, no frameworks, no outside fonts or CDNs, works offline, mid-range Android phones). Keep suggestions practical and specific; avoid generic advice.

When the answers come back, paste them here and we'll compare them against our plan point by point.
