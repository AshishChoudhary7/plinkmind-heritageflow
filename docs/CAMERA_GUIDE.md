# Camera guide: a blue path on the floor

The visitor picks a place, holds up the phone and turns slowly. The app recognises the room, and a blue path appears on the floor. Each
door on the way is a glowing portal: the next one green, later ones blue. Nothing is fixed to the walls and nothing has to be scanned while walking.

## How the phone knows where it is

1. **Look around.** About four pictures go to the site server, which matches them to the site's scan. The answer is a position *and* the
   direction the phone faces. The compass isn't used, because metal in buildings throws it off.
2. **Walk.** The phone's own sensors carry the position on.
   - *Android, in Chrome, with Google Play Services for AR:* every movement is followed. The path stays fixed to the floor.
   - *iPhone and other Android phones:* the page follows about 90 spots of the room in the camera picture itself, 30 times a second
     (`hold.js`, `track.js`). Where there is nothing to see, such as a bare wall right in front of the lens, turns and steps take over.
3. **Check.** Every two seconds or so, one more picture corrects small errors.
4. **Not sure?** After about 14 m without a good check (45 m with full tracking) the path goes away and the app asks for another look.
   "I'll set it myself" always works: choose where you are, point the phone at the named door, tap.

Visitors' pictures are used for the answer and never saved, unless a test is being watched (below), which the phone then shows. The scan's own pictures are kept in `data/look/`, so scan when few people are there.

## Try it on a PC, without a phone or a scan

Start with **RUN demo.bat**, open a site's **Phones & QR** page (`/office/setup/`), then:

1. **Try the practice floor** walks through a pretend version of the floor and makes a map of it (about two minutes).
2. **Try the camera guide** opens it there. Press **Start**, drag to look around, then **Walk it for me**.

The practice floor shows that everything fits together. It says nothing about how well the real floor is recognised.

## Watch a real phone

On the server computer open `/office/setup/live.html` (from **Phones & QR**, *Watch a phone test*) and press **Start watching**. Then use the camera on the
phone. The page shows what the camera sees, which lens it is, where the app thinks the phone is, and why a look failed. The phone shows a red
note that it is being recorded. Only the server computer can start this or see it, and it stops by itself after 30 minutes. Recordings are in
`data/look/<site>/tests/`; **Delete recordings** removes them.

How this compares with other systems: [NAVIGATION_COMPARISON.md](NAVIGATION_COMPARISON.md).

## Scan the real floor

**One scan serves every visitor, on iPhone and Android.** Make it with either phone.

**How to walk:** lights on as usual, few people. Hold the phone upright at chest height and walk at half speed. Go into every room, and along
the hall in both directions. Turn slowly at doors and corners. Point at doors, signs and furniture: bare walls say nothing.

### With an iPhone Pro or iPad Pro

1. Install **Stray Scanner** from the App Store (free, needs LiDAR). Safari itself can't record how the phone moves.
2. Record one walk, starting and finishing at the same spot. A few minutes is enough for one floor.
3. Send the recording to the server computer (share menu or Files app).
4. On that computer open `/office/setup/`, tap **Scan this site** and choose the zip, or `rgb.mp4` and `odometry.csv`.
5. Move the slider through the pictures. Wherever you know the spot, tap it on the map: at least five, spread over the floor.

### With an Android phone

It needs Chrome and Google Play Services for AR, on the same Wi-Fi, over https (RUN server.bat).

1. On the phone, open `/office/setup/` and tap **Scan this site**.
2. Walk as above. When you stand on a spot shown on the small map, tap it. At least five, spread over the floor. This also measures how wide the floor
   really is, so the plan doesn't need to be exact.
3. **Finish**. Making the map takes a minute or two.

Then test it: 20 marked spots, one Android phone and one iPhone. It is good enough when 18 of 20 are within 1 m and 5 degrees.

Scan again after moving a lot of furniture or repainting. The old map stays in use until the new one has worked.

## The BTH floor

`data/look/office/main/map.npz` joins three scans: 26 December, and two of 28 December 2026 (660 pictures). It holds
points and their descriptions, no pictures. The site's map picture, areas and walkways were redrawn from the same scans, so a spot on the plan is that spot on the floor.
They are made by `site_sources/office/make_office_plan.py`; change names, doors or walkways there and run it again.

Measured with film the map wasn't made from, same day: 48 of 48 looks found, typically 4 cm off, 32 cm at worst. With only the older scans, which
cover part of the floor, 10 of 48 were found.

**First test on an iPhone (28 December, Safari 27, main camera).** Path and wall both worked, but not steadily. The recording showed why:

| Seen | Cause | Now |
|---|---|---|
| The path was rarely locked to the room and ran on steps | Safari's video clock moves on 60 times a second, the camera 30: the phone forgot its pictures before the answer came | Counts real pictures only (`hold.js`) |
| Things moved while the phone was still | Each look measured the lens anew (0.70 to 0.76), and each correction was taken over whole | The lens is learnt once per phone; corrections are averaged |
| Places up to 2 m off were believed | Look-alike furniture | The angle between the sensors' "ahead" and the map hardly changes during a visit: an answer more than 5 degrees off is refused |
| "Turn left" right at the wall | The hint aimed at the wall's middle | It looks at the whole wall |
| 30 of 71 looks found nothing, the first lock took up to 23 s | The scans never saw those places from there | Better: two small neural networks do the first look (below) |
| The room seemed turned by 8 to 13 degrees near the wall | It recognised an office chair that had been moved since the scan of 26 December | Low things count a quarter. **Still happens there:** scan the open office again |

### The first look

The first look uses ALIKED and LightGlue (`server/app/look_ai.py`, `models/README.md`), which recognise a place from sides the scan never stood on.
They run on the server computer, about two seconds a look. Once a place is known, the quick method takes over. Without the model files the quick method
does everything. A new scan makes both maps: `map.npz` and `ai.npz`.

The 71 looks of the iPhone test, each without knowing the one before:

| | Right | Right place, turned 8 to 21 degrees | Wrong place |
|---|---|---|---|
| Quick method | 18 | 3 | 0 |
| With the networks | 29 | 5 | 0 |

"Right" is judged against a path put together from the scan, the steps and both methods, so take it as a good estimate.

Teaching the map from such recordings was tried and dropped: pictures put in a slightly wrong place went on to confirm each other.

**Not scanned inside:** Gyan Zone, Yellow Hall 2, Pink Room (seen only through its glass) and Green Section. The path leads through their doors, but
the phone can't check its place in there. Scan each by walking in from the hall and out again, so that it joins the rest. The separate scan of a closed
room (`d6b364ad44`) can't be joined, because it never passes a door.

## Digital reconstruction on the BTH floor

Tap **Digital reconstruction** on the start page. The camera opens, the phone recognises the place, and the curved wall between the panelled wall and the blue
meeting pod rises from the floor when it comes into view. Nothing is drawn before the place is recognised. Two ways to start, both on by default:

- **By itself:** look around.
- **Printed code:** on the **Phones & QR** page (`/office/setup/`), under *Digital reconstruction code*. The phone's own camera app opens it too. The code only says
  what to rebuild; the place is still recognised from the room, so the code may hang anywhere near the wall.

### How it stays in its place on an iPhone

`web/visitor/ar/slam.js` draws its own map of the room while the camera runs. The server only says where the wall stands: after three looks that agree,
about two seconds, the wall is anchored, and later answers don't move it. From then on the phone goes by fixed spots it has seen itself. It remembers them, so
turning away and back, or covering the camera, doesn't lose the wall. It moves only if most of the last seven answers say it stands more than 35 cm or
7 degrees elsewhere.

Spots on the floor count most. The phone knows how high it is held, so their distance is exact; without them, walking towards something came out 10 to 15%
too short.

Measured on 30 seconds of film near the wall, with server answers made as unsteady as in the first iPhone test (`tools/ar_bench`). Distance between where the
wall is drawn and where it usually stands:

| | Half the time under | 9 of 10 under |
|---|---|---|
| Before (each answer moved it) | 13 cm | 24 cm |
| Anchored | 6 cm | 14 cm |
| Anchored, and the server never asked again | 6 cm | 14 cm |

Spinning round quickly in front of bare walls can still put it off by a metre or more for a moment. It returns to its place at the next thing it recognises.
**Not measured on a real phone yet.**

To allow only one, set `ar_wall.start` in `data/office.json` to `"auto"` or `"code"`.

- The wall's place, curve and what may hide it are set in `make_office_plan.py`.
- The wall is drawn over people who stand in front of it. iPhone browsers don't give a web page any depth.

## Other sites

The same pages exist for every site. Floors up to 60 m wide use the blue path even before a scan, with the position set by hand. Larger
sites keep the arrow with steps until they are scanned. Dark rooms and bare walls are hard for any camera method.

## Where things are

| | |
|---|---|
| `server/app/look.py` | Makes the map from a scan, and finds a phone from its pictures |
| `server/app/look_ai.py`, `models/` | The first look, with neural networks |
| `server/app/look_api.py` | The addresses `/api/look/...` |
| `web/visitor/ar/guide.js` | The camera guide |
| `web/visitor/ar/path3d.js` | The path, portals and hidden walls |
| `web/visitor/ar/sense.js`, `xrcam.js` | Phone sensors, and full tracking on Android |
| `web/visitor/ar/hold.js`, `track.js` | Holds things in place on iPhones |
| `web/visitor/ar/slam.js` | Anchors the reconstruction in the room |
| `tools/ar_bench/` | Measures how firmly it stands |
| `web/visitor/ar/rebuild.js` | The Digital reconstruction |
| `web/visitor/ar/practice.js` | The practice floor |
| `web/setup/scan.js` | The scan page, and bringing in a recording |
| `server/app/look_import.py` | Reads Stray Scanner recordings |

Before staff login exists, anyone on the Wi-Fi who knows the address can start a scan, as with the control room.
