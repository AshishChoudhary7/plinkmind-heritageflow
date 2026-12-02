# Visitor app: the new-visitor journey

**Step 2 of the UI polish plan.** This is documentation only. No code has changed.
It builds on [01-ux-audit.md](01-ux-audit.md) (finding IDs like **A1** and **B4** point there).
The example site is Campus Live (RIC). Fort sites follow the same shape with their own words.

---

## 1. Who we're designing for

**Main audience: a first-time visitor who knows nothing about the app or the campus.**
- They're on their own phone, often outdoors in bright sun, sometimes on a weak signal.
- They came for an event, a meeting or a tour, not for the app. The app has to earn every second.
- They may prefer Hindi.
- They scan the screen. They don't read paragraphs.

**Second audience: the same visitor later in the day** (they know the basics now) and returning visitors.

**Not this app's audience:** gate staff, the control room, and anyone testing GPS. They get their own screens (scanner, control room, report). Staff and debug tools move out of the visitor app.

> **Decision:** design for "knows nothing". Anything advanced (location test, technical notes) is hidden or moved, not explained.

## 2. The one sentence (what the app is)

> **Campus Live gets you in, gets you around, and tells you where it's quiet. It keeps working even if the signal drops.**

Every screen should support one part of that sentence: *get in* (ticket), *get around* (map and directions), *where it's quiet* (crowd). Jaipur places and AR are extras that sit after the main path, not in front of it.

## 3. The journey at a glance

```mermaid
flowchart LR
  A["1 · Hear about it<br/>poster QR / link"] --> B["2 · Open<br/>Welcome (once)"]
  B --> C["3 · Get ticket<br/>QR saved on phone"]
  C --> D["4 · At the gate<br/>show QR, get scanned"]
  D --> E["5 · Inside<br/>'Where do I go?'"]
  E --> F["6 · Moving around<br/>take me to a building"]
  F --> E
  E --> G["7 · Extras<br/>AR demo · listen to a story"]
  E --> H["8 · Leave<br/>exit scan"]
  H --> I["9 · After<br/>Around Jaipur"]
  E -. "crowd changes" .-> J["Quieter-place tip"]
  E -. "emergency" .-> K["Way out (overrides everything)"]
```

## 4. Stage by stage

For each stage: what the visitor wants, what they feel, what the app should show (the screen's one job), the next step it offers, and what goes wrong today.

### Stage 1: Hear about it
| | |
|---|---|
| **Visitor wants** | To know what this QR or link is before opening it. |
| **Feeling** | Curious, a bit suspicious ("another app?"). |
| **App should** | Show a poster or invite that says what they get: *"Your entry pass and campus map. No sign-up."* |
| **Next step** | Scan the QR and the app opens in the browser (no install). |
| **Today** | No standard poster wording yet. *Outside the app; it's a print item to make.* |

### Stage 2: Open (first time only)
| | |
|---|---|
| **Visitor wants** | To get to the point fast, and know nothing creepy is happening. |
| **Feeling** | Impatient, privacy-aware. |
| **Screen's one job** | Welcome: build trust in one glance, then one button. |
| **Shows** | Site name and photo · "No name, no sign-up" · location switch (explained in one line) · language choice up front. |
| **Next step** | **Get my pass** (one button that leads straight into the ticket). |
| **Today** | Good already. The tab bar shows but does nothing (**A9**). Language is a small header button and easy to miss on first open. |

### Stage 3: Get the ticket
| | |
|---|---|
| **Visitor wants** | Their pass, ready for the gate. |
| **Feeling** | Task-focused. |
| **Screen's one job** | Ticket: show the pass and how to use it. |
| **Shows** | Big QR · status ("Ready for the gate") · which gates · "brightness up" tip · ticket number as a backup. |
| **Next step** | "See the map to the gate" (a small link) and Home. |
| **Today** | Works well. Wording is slightly long. |

### Stage 4: At the gate
| | |
|---|---|
| **Visitor wants** | To get through quickly. |
| **Feeling** | Rushed, maybe in a queue. |
| **App should** | Open straight on the pass when they're near or before entry. After the scan: a clear **"You're in"** moment. |
| **Next step** | Straight to stage 5 (Home in its "inside" state). |
| **Today** | The scan jumps to Home with a toast (good), and the "Close by" pop-up shows **Jaipur** places right as they walk in. Wrong moment: they need the campus first (**A1**, **A3**). |

### Stage 5: Inside, "Where do I go?" (the most important moment)
| | |
|---|---|
| **Visitor wants** | To find their building or event, and toilets, water and exits. |
| **Feeling** | Slightly lost. This is where a good app feels magic. |
| **Screen's one job** | Home (inside): answer "where do I go now?" in the first screen, with no scrolling. |
| **Shows, in order** | 1. **"Where to?"**: a short list of buildings, tap one → walking route. 2. **Crowd right now**: one line, e.g. "RIC is busy · Data Centre is quiet", with a tip if any. 3. **Your pass**: a small card ("Checked in 10:42"). 4. **Extras**: AR demo, Around Jaipur, each one card that links on. |
| **Next step** | Tap a building → stage 6. |
| **Today** | Home opens with the city guide, and the campus tiles are about 5 screens down (**A1**). The app opens on Ticket even after check-in (**A2**). Zone letters instead of names (**B1**). |

### Stage 6: Moving around
| | |
|---|---|
| **Visitor wants** | "Take me to the BTH." One tap, then simple steps. |
| **Feeling** | Focused on walking; glancing at the phone, not reading. |
| **Screen's one job** | Directions: get them to one place. |
| **Shows** | Map with the route · "3 min · 190 m" · steps that use landmarks ("Walk past the Data Centre, turn right") · start point worked out automatically (GPS, else "From Gate 1 · change") · a "Live camera guide" button for AR. |
| **Next step** | "You've arrived" → that building's page (story, Listen). |
| **Today** | Two dropdowns plus a checkbox before anything happens (**A5**). Steps say "north-west towards the south end of the west road" (**B2**). A building list repeats the map below it (**A6**). The AR guide opens as a separate dark page (**A7**). |

### Stage 7: Extras (when they have a minute)
| | |
|---|---|
| **Visitor wants** | Something interesting: the building's story, the AR demo. |
| **Feeling** | Relaxed and curious, often while waiting. |
| **Screens** | Building page (photo, story, **Listen**, **Take me there**) · AR demo (video + **Try it**). |
| **Next step** | Back to "Where to?" or to another building. |
| **Today** | Building page is good. AR is a tile buried at the bottom of Home. The AR pages look like a different app (**C5**). |

### Stage 8: Leave
| | |
|---|---|
| **Visitor wants** | The nearest way out, and (in an emergency) to be told clearly. |
| **App should** | After the exit scan: "Thanks for visiting" + a short "Around Jaipur" prompt. In an emergency: the way-out card takes over every screen (this already exists). |
| **Today** | Nothing changes after the exit scan except the ticket status. |

### Stage 9: After the visit
| | |
|---|---|
| **Visitor wants** | Maybe somewhere to eat or see in the city. |
| **Screen's one job** | Around Jaipur: the full city guide (filters, Must visit, Near me). |
| **Today** | This content is good but sits on Home for everyone at every stage (**A1**). The Near me / Must visit labels are invisible (**C1**). |

### Exceptions (any stage)
| Situation | What the visitor should see |
|---|---|
| **Emergency** | Red card on top of every screen: "Leave now · Way out" (already built, keep it). |
| **Signal drops** | Nothing breaks. A small quiet note: "Saved info, may be a few minutes old". No Wi-Fi jargon (**B3**). |
| **Location off or blocked** | Directions still work from a chosen start point. One friendly line on how to turn location on, shown only when it matters. |
| **Ticket from yesterday** | "This pass was for 1 Dec. Get today's pass." |

## 5. Home changes with the visit

One Home screen that changes what it puts first. This is the biggest single fix.

| Visitor's state | How the app knows | Home leads with | Then |
|---|---|---|---|
| **No pass yet** | No ticket saved | "Get your pass" card | Campus map preview, Around Jaipur teaser |
| **Has pass, not in** | Ticket status: not used | **Your pass** (big, tap to open) + "how to reach the gate" | Buildings, crowd |
| **Inside** | Ticket status: inside | **Where to?** buildings + crowd line | Pass (small), extras |
| **Left** | Ticket status: exited | "Thanks for visiting" + **Around Jaipur** | Visit again tomorrow |
| **Emergency** | Control room switch | Way-out card | – |

And the app should **open on Home**, not Ticket. When a pass is waiting to be used, Home shows it first anyway (**A2**).

## 6. Proposed structure (tabs and page jobs)

Today: Home · Map · Ticket · Crowd · Me. Crowd is a whole tab for something most visitors glance at once. Around Jaipur and AR have no tab, so they get pushed onto Home.

**Recommended (4 tabs):**

| Tab | One job | What moves here |
|---|---|---|
| **Home** | "What should I do now?" Changes with the visit (section 5). | Short crowd line and tips |
| **Map** | Find any building and get walked there. | Crowd colours as a map layer (the Crowd tab merges in here), building list as a search/sheet |
| **Pass** | Show the pass at the gate. | – |
| **Explore** | Things to see and do: AR demo, Around Jaipur. | Explore Jaipur section, AR demo, Nearby Places |

**Me** moves into a small icon in the header (privacy, delete data, language). It's important but rarely used, so it doesn't need a tab. **Location test** moves to the staff screens.

*Alternative if you want to keep 5 tabs:* Home · Map · Pass · Explore · Me, with Crowd merged into Map and Home either way.

## 7. One word per idea (vocabulary)

| Use | Instead of | Notes |
|---|---|---|
| **Pass** | Ticket / QR ticket | Shorter, and it's what you show. *(open question below)* |
| **Buildings** (campus) / site's own word on forts (*Monuments*) | monument, POI, places, zones | Already set per site in `words` |
| **Area names** ("RIC", "Data Centre", "BTH") | Zone A / B / C | Zone letters stay for staff only |
| **Quiet / Busy / Crowded** | Comfortable / about 0% full | "Quiet" reads more naturally than "Comfortable" |
| **Take me there** | Directions here / Go / Show me | One verb everywhere |
| **Around Jaipur** | Explore Jaipur / Places worth a visit / Nearby Places / Close by | One name for the city guide |
| **Saved info** | Offline: saved info / Site Wi-Fi | Only shown when it matters |
| **Live camera guide** | AR guide | Plain wording; "AR" stays only in the demo's title |

## 8. Moments that matter most

If we only get a few things perfect, these are the ones:
1. **The first 5 seconds after "You're in"**: Home must say what to do next.
2. **"Take me to X" in one tap**, from Home, from Map and from any building page.
3. **The pass at the gate**: instant, bright, no loading.
4. **Emergency**: already strong, so keep it as is.

## 9. Decisions I need from you

1. **Four tabs (Home, Map, Pass, Explore) with Me in the header, or keep five?** I recommend four.
2. **"Pass" or keep "Ticket"?** I recommend "Pass" for visitors. Staff screens can keep "ticket".
3. **Hide zone letters from visitors entirely?** I recommend yes (staff keep them).
4. **Should the "Close by" pop-up move to after the exit scan** (city ideas when they leave) instead of on entry? I recommend yes.
5. **Language choice on the Welcome screen** (two big buttons: English / हिंदी)? I recommend yes.

**Next document:** `03-design-principles-and-kit.md` (one icon set, buttons, chips, cards, type sizes, colours, and how the AR pages match), once these decisions are settled.
