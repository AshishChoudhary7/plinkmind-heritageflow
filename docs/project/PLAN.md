# Plan: AR navigation, new visitor UI, travel notifications

*26 December 2026 · Phases 1, 2 and 2b are built; Phase 3 is next*

Agreed limits: local only, over https. Staff login comes at the deploy stage. Hardware and digital reconstruction of
ruins come after this.

> **Decided 26 December: web app only for now.** Everything below that needs a native app (AR arrows fixed in place on iPhone,
> location alerts with the app closed) waits. In the web app, AR arrows can be fixed in place in Chrome on supported Android
> phones; other phones get a camera view with an arrow that points the right way. How the phone finds its position is in Phase 3.

## For later: what a native app would add

| | Web app (today) | Native app around the same web screens |
|---|---|---|
| Pass, map, crowd, guide | Yes | Yes |
| AR arrows that stay in place, Android | Partly (Chrome only, on supported phones) | Yes, on ARCore phones |
| AR arrows that stay in place, iPhone | No, Safari doesn't offer it | Yes |
| Notifications on the way, app closed | No | Yes |

If this is taken up later: keep the web app for everyone who just scans a QR code, and grow the existing Android app into the
full version, with an iPhone app after it. The screens are shared, so the new UI is built once. An iPhone app needs a Mac and an
Apple developer account.

## Phase 1: Foundations (done 26 December)

1. **One address for all sites.** Today each site has its own port, so a phone meets a certificate warning per site. Serve
   every site from one https address.
2. **One Sites page** with all five in a single list, each under its proper name, with no groups. The old investor demo stays archived: it is an
   earlier version of four of the same sites.
3. **Split the visitor app into screens.** `visitor.js` redraws the whole screen on each crowd or GPS update, which would
   break any gesture or animation in progress. This has to go before the new look.
4. **Fix route geometry.** Turn angles and nearest-point search ignore the map's shape, and turns are rounded to 90, 135
   or 180 degrees.

*Result:* all of the above. During a simulated rush the map screen makes about a dozen small changes in 9 seconds and rebuilds
nothing. Also fixed: in an emergency, a phone that doesn't know its position now asks "tap where you are" before showing a way out.

## Phase 2: New visitor UI (visitor app done 26 December)

*Result:* Home and Map became one screen: the map fills it, and a sheet you drag holds "Where to?", a place, or directions. Pass,
Explore and "Me" have the same look. Still to do: try it on real phones, take eye-level photos, and give the AR pages, scanner and
control room the same style.

| Now | New |
|---|---|
| Map is under a form: two dropdowns, a checkbox, a toggle | Full-screen map with pan and pinch, one "Where to?" button, a sheet you drag up |
| Home: a "Take me there" button per building, crowd shown twice | One next action, a swipeable row of places, crowd shown only when it matters |
| Roof photos | Photos from eye level, which also serve as landmarks |
| Screens swap instantly | Springy, interruptible motion; a card grows into its page |
| Emoji mixed with line icons | One icon set |

Rules:
- **Glass on small floating controls only**, with a solid fallback for slow phones. Directions, pass and emergency stay solid,
  because blur is hard to read in sun and slow on cheap phones.
- Every gesture also has a visible button. "Reduce motion" is respected.
- Text contrast of at least 4.5:1 (green "Quiet" is 2.9:1 today) and touch targets of at least 44 px.
- Fix the pass QR, which overflows its card on narrow phones.
- Then the same style for the scanner and control room, with less motion.

*Done when:* you approve a clickable version of Home, Map and Pass on your own phone, then the rest follows.

## Phase 2b: Visitor flow (done 26 December)

*Result:* the gate scans switch the guide between before, inside and after, at every site. Attractions, craft and food are back, search takes
types of place, typing mistakes and Hindi, and long lists open by kind and area. After the entry scan the app starts from that gate. Not built:
merged map pins (needed before a site has more than 40 places), and the "Needed later" list below. After a visit, suiting the time of day counts
as 3 km, so a famous fort next door still comes first.

> **Updated 26 December.** The layouts are drawn in [flow/index.html](flow/index.html), and 36 attractions with coordinates are in
> `flow/attractions.json`. Where this section differs, the report wins: attractions lead before the visit, one strong suggestion leads after it
> (chosen by distance and time of day), listings carry no "not confirmed" labels, and toilets and first aid come later. Both forts now have
> a usable position, and Jawahar Kala Kendra's position in the app is about 1.8 km off and will be corrected in the build.

Three agents argued for "journey first", "wayfinding first" and "discovery first", attacked each other's plans and revised them.
This is the ruling.

**The order on the sheet never changes; only the city block comes and goes.**

| | Before the visit | Inside (pass scanned in) | After (scanned out, for 3 days) |
|---|---|---|---|
| Sheet opens | Half | **Low, so the site map fills the screen** | Half |
| 1 | Where to? | Where to? | Where to? |
| 2 | Pass: get it or show it | One suggestion at most | Thanks for visiting |
| 3 | Notices, opening hours, how busy | How busy, notices | Take home Blue Pottery: where to buy |
| 4 | Jaipur's product: Blue Pottery | Nearest places | Close by and worth a visit |
| 5 | Worth a visit in Jaipur (swipe) | All places | Food |
| 6 | Places on this site | Pass, "show it when you leave" | Places on this site |
| 7 | AR | One quiet line: "After your visit: Around Jaipur" | |

Product and city names come from each district's file (Chittorgarh: Bassi Kavad, "signature craft"). No pop-ups for promotion.
An emergency hides everything else; directions hide the city line.

**Picking a place, whatever the number**

| Places | What shows |
|---|---|
| Up to 12 | A plain list with a "Take me there" button on every row |
| 13 to 40 | Category buttons (only those that exist), the nearest 5, recent picks, then areas with counts |
| More | The same, but no full list until an area, category or search is chosen. Map pins merge into counts until you zoom in |

Search also accepts categories ("toilet"), small typos, and Hindi typed for English names. Exits, toilets, water and first aid are always
one tap away once a site has them. "Nearest" needs a known position; without one, "Mark where I am" shows instead.

**Recommendations: one at a time inside, always with the reason**
1. Staff advice: "RIC is crowded. Try Data Centre first." It says "quieter" only when that is true; today it always does.
2. Automatic: when the visitor's own area is busy, or somewhere is crowded and we don't know where they are. The nearest place in a quiet
   area: "Quiet now, 3 min away."
3. Before and after: the district's product, must-visit places, and the nearest places to buy the craft.

**Comes back from the old app:** "Take me there" on every row, picture cards for the city and AR, opening hours, every area's crowd level with
its time, the reason behind staff advice (on every tab), names of one-way paths, craft labels.

**Old faults to fix:** the exit suggestions never appear at Jaigarh and Chittorgarh (no map coordinates), the after-visit screen would vanish at
midnight, and Heritage Fort shows Jaipur's guide.

**How the disputes were settled**
- *City guide above or below the places list before a visit?* Above. Below it, nobody would see it. All three ended up agreeing.
- *City content inside?* One quiet line at the bottom. Two for; one wanted it only at the exit.
- *Sheet low or half after the scan?* Low, because the owner wants the map first. One agent disagreed, so the low position also shows the top
  suggestion or nearest place.
- *Photo cards for places on site?* No. The photos are rooftops and look alike. City sights get photos.
- *Later:* city map (no artwork, coordinates only good to about 500 m), 1-hour planner (no visit times), saved places.
- *Needs a yes:* counting taps on crafts and attractions as daily totals, with no visitor ID, to show whether promotion works. The
  privacy screen must say so first.

**Build order:** 1. stages and restored features, 2. picker and search, 3. recommendations, 4. merged pins, before the first site with more than
40 places.

**Needed later:** toilets, water and first aid for the real sites; exact positions; eye-level photos; Hindi names for places at both forts.

## Phase 3: Real AR navigation

> **Decided 26 December: camera matching ("Look"), no posters.** Built and tested on a pretend BTH floor: scan page, map maker,
> matching, blue path, portals, and a hand-set start as backup. See [CAMERA_GUIDE.md](../CAMERA_GUIDE.md). Next: scan the
> real floor and test 20 spots with an Android phone and an iPhone. The comparison is in [navigation/index.html](navigation/index.html).

**About the reference clip.** It is Google's ARCore Geospatial promo, and its navigation shot is labelled "Simulated". The
real service matches the camera view to Google's Street View data. Google documents that it depends on that coverage, so
it can't be relied on inside forts or without internet.

**Rule: visitors never have to scan signs as they walk.** They raise the phone, and it knows where they are.

No navigation is fail-proof, Google's included. What we can promise is that it never points the wrong way with confidence: when it
isn't sure, it shows the map and a photo of the next landmark instead.

How the phone knows where it is, best source first. Nobody has to do anything for any of them:

| Source | Where | What it gives |
|---|---|---|
| 1. **The gate scan** | At entry | The pass was just scanned at Gate 1, so the visitor is at Gate 1. Already in the system, not used yet |
| 2. **"Look" positioning** | Indoors and out | The phone sends a camera picture to *our own site server*, which matches it to a 3D map we made earlier and answers with position and direction. The same idea as Google's, but ours, offline, and working inside. It only needs the camera, so it can work on iPhone too |
| 3. **Tracking between looks** | While the camera is up | Android Chrome's AR mode follows each step; on iPhone, turning sensors plus a new look every couple of seconds |
| 4. **GPS and compass** | Outdoors | A rough position, and a check on the others |
| 5. **The walkway map** | Everywhere | People walk on paths, so a position is pulled onto the nearest path |

If all of these fail: the map, a landmark photo, and "tap where you are". A few signs may stay as a backup, never as a requirement.

**How a site gets its 3D map:** someone walks it slowly while filming, at different times of day. Software turns the video into the map.
Large changes, such as scaffolding or decorations, need a new walk.

**What could stop this, so we test it first**
- Plain walls, crowds blocking the view, darkness and strong sun all make matching harder.
- The server needs a graphics card, and how many visitors it can serve at once is unknown.
- The licence of the matching software must allow commercial use. A ready-made alternative is MultiSet, which says it supports browsers
  and on-site servers; its price is by quote.
- Camera pictures leave the phone for the site server. They must be deleted at once, the visitor must agree, and the app's text
  "No cameras watch visitors" needs rewording.

**Steps, each with a stop point**
1. *Office trial:* film the floor, build the map, test 20 marked spots with an Android phone and an iPhone.
   Go on only if at least 18 of 20 are within 1 m and 10 degrees, in under 2 seconds.
2. *Guide:* arrows, distance and destination pin on top, with automatic steps and "wrong way" detection. Three people who don't know the
   floor follow a route with no wrong turns.
3. *Campus Live,* outdoors and indoors, morning, noon and evening, with a crowd.
4. *A fort,* after its survey.

If step 1 fails, we fall back to GPS and compass outdoors with signs indoors, or decide on a native app.

**Safety:** AR is for "stop, look, confirm". While walking, the map, vibration and voice lead. Warnings near stairs and drops.
AR switches off in an emergency.

**Data needed on site**

| Site | Today | Needed |
|---|---|---|
| Campus Live | 5 GPS pins that miss by 4-15 m; 29 path points | Re-survey, filmed walk, photos. **Second pilot** |
| Office | 3 pins; rooms smaller than GPS error | Filmed walk. **First trial here** |
| Jaigarh, Chittorgarh | No GPS pins, no north, some names unconfirmed | Full survey, filmed walk |
| Heritage Fort | Fictional | Stays a demo |

*Done when:* on a real phone, three people who don't know the place follow a route at the office, then at Campus Live, with no
wrong turns.

## Phase 4: On the way to the site (Delhi to Jaipur)

**Possible, but not with a website alone, and not offline before arrival.** Neither Android nor iPhone lets a website
watch location while it is closed.

| Option | Visitor does | Works for | Weak point |
|---|---|---|---|
| **A. Trip messages** (WhatsApp or SMS) | Gives a number, start city and travel date when booking | Every phone, no install | Timed by plan, not real position. Costs per message, needs consent |
| **B. App with location areas** | Installs the app, allows location "all the time" | True "you're near Neemrana" alerts | Many people won't install or allow it |
| **C. Wallet pass** | Adds the pass to Google Wallet | Alerts near set places | Google controls timing and wording |

Technical limits for B: Android allows 100 areas per app and iPhone 20, so the app loads the ones on the chosen route.
Android alerts can arrive a couple of minutes late, which is over 3 km at highway speed. Areas must be several kilometres
wide and placed *before* the turn-off. Google Play reviews apps that use location in the background.

**Handover at the fort:** the trip guide, pass and site pack download while there is internet. Location is compared on the phone
and never sent. On the site's Wi-Fi the app switches to the offline server.

**In real life:** the technology is the easy part. The hard part is reaching people *before* they leave Delhi, which needs a
link from ticket booking, hotels or the tourism department. Without that, neither A nor B reaches anyone. It also needs a small
online service, so only a simulated trip can be tested while we are local-only.

**Recommendation:** start with A plus a web trip guide (choose start, date and travel mode, get stops along the way). Add B once
the app exists. Limit it to 2-4 useful alerts per trip.

## Tools

**Already installed here:** frontend design, UI review and polish, web animation, interface-feel, accessibility and Figma skills;
a Three.js viewer; Blender.

**To consider from GitHub** (I would read each one before installing, and ask you first):
- `emilkowalski/skills`, "apple-design": Apple's fluid motion rules for the web. Listed as MIT; to be confirmed in the repo.
- `LottieFiles/motion-design-skill`: timing and choreography.
- Liquid-glass libraries: only for looks. The bending-light effect works reliably only in Chrome-type browsers, so plain blur
  is the base.

**In the product:** a small spring and gesture library stored locally (no internet at run time), ARCore, later ARKit.

## Order

1. Foundations → 2. New UI → 3. AR at the office → 4. AR at Campus Live → 5. Web trip guide → then hardware, login and
deployment. A native app, with location alerts, is a separate decision for later. Surveying and photographing Campus Live can start now, alongside 1 and 2.

## Test with real people early

- Do visitors want AR, or is a map with landmark photos faster? Time both.
- Do people find the sheet and swipes without help, including older and Hindi-first visitors?
- Are the screens readable at midday on a ₹10-15k phone, and does it stay cool after 15 minutes of camera?
- Would travellers really give a number, or install an app, before the trip? Ask 20.

## Sources

[ARCore Geospatial](https://developers.google.com/ar/develop/geospatial) ·
[ARCore Augmented Images](https://developers.google.com/ar/develop/java/augmented-images/guide) ·
[Browser AR support](https://threejsresources.com/webxr/browsers) ·
[Android geofencing](https://developer.android.com/training/location/geofencing) ·
[Android background location](https://developer.android.com/training/location/background) ·
[iPhone region limit](https://developer.apple.com/forums/thread/736099) ·
[iPhone web push](https://webkit.org/?p=13878) ·
[Google Wallet notifications](https://developers.google.com/wallet/generic/use-cases/trigger-push-notifications) ·
[WhatsApp pricing](https://developers.facebook.com/docs/whatsapp/pricing) ·
[apple-design skill](https://skills.sh/emilkowalski/skills/apple-design)
