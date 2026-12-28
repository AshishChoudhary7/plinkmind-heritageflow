# Taking over this project

Read this first if you are going to build on the project. The [README](../README.md) says how to run it.

## Start in ten minutes

1. Install Python 3.12 (Windows). Clone the repository.
2. Double-click `RUN server.bat`. The Sites page opens at `https://localhost:8080/`.
3. Open **Office Floor**, then its **Phones & QR** page, and scan the first code with a phone on the same Wi-Fi.
4. Run the tests: `.venv\Scripts\python -m pytest server/tests -q`, and the phone code's tests as described at the top of
   `web_tests/index.html`.

Everything the app needs is in the repository, also the recognition models and the finished map of the office floor. A new ticket-signing key, a new
certificate and empty databases are made on the first run.

## How it fits together

- **One server** (`server/app/main.py`, FastAPI, one SQLite file per site) serves every site and all pages. No cloud, no build step.
- **A site is one JSON file** in `data/`, listed in `data/sites.json`: map picture, zones, gates, walkways, buildings, texts and Hindi. A new site needs no
  code.
- **The visitor app** (`web/visitor/`) writes its screens as HTML text and updates only what changed (`morph.js`). The top of `visitor.js` says what
  each file does.
- **After changing anything in `web/visitor/`, raise `VERSION` in `sw.js`.** Phones keep a saved copy, and that is how they learn there is a new one.
- **All visible text** is English in the code, with the Hindi in `i18n.js`.

## The camera features

[CAMERA_GUIDE.md](CAMERA_GUIDE.md) has the details and measurements. In short:

| Step | Where |
|---|---|
| A scan of the floor becomes a map | `server/app/look_import.py`, `look.py`, `look_ai.py` |
| A phone's pictures are recognised | the same, through `look_api.py` |
| The blue path stays on the floor | `web/visitor/ar/guide.js`, `hold.js`, `track.js` |
| The rebuilt wall stands still in the room | `web/visitor/ar/rebuild.js`, `hold.js`, `slam.js` |

iPhone browsers have no AR of their own, so `track.js` and `slam.js` do that work in plain JavaScript. `tools/ar_bench/` measures how well.

**Finding out why something went wrong on a phone:** Phones & QR page, **Watch a phone test**, before the test. It records what the phone saw and decided.

## Decisions already made

- Web app only for now. The Android app (`android/`) is paused.
- Runs on the local network, over https. No staff login yet: **anyone on the Wi-Fi can open the control room.** Add it before a public opening, together
  with longer gate codes (they have four digits).
- No posters to scan along the way; the phone recognises the place by itself. A printed code is an optional shortcut for the reconstruction.
- The reconstruction is real 3D in the camera view, never a video.
- After the visit, only the Pass button stays.

## Open work

1. Test the anchored wall (`slam.js`) on real iPhones. It has only been measured on film.
2. Scan the office again near the curved wall: furniture moved since the first scan, which turns the position there by a few degrees.
3. Scan inside Gyan Zone, Yellow Hall 2, Pink Room and Green Section, then the other sites.
4. Connect counting cameras and turnstiles ([HARDWARE.md](HARDWARE.md)).
5. Staff login, then hosting.
6. Rework the folder structure.

## Check before selling or publishing

- `web/shared/` holds a 3D fort by GSXNet with a **non-commercial** licence (CC BY-NC 4.0), used on the "Bring a fort into your room" page. Replace it.
- The recognition models: the originals allow commercial use, but nobody states who converted the files. See [models/README.md](../models/README.md).
- City photos come from Wikimedia Commons; credits are in `data/explore_*.json`.
- `android/demo-signing.jks` is a demo key. Make a private one for a store release.
- The repository has no licence file, so nobody else may reuse the code until you add one.

## Not in the repository

| What | Why | Where |
|---|---|---|
| Raw scans of the office (`scans/*.zip`, 1.3 GB) | Too large for GitHub (100 MB a file), and they show people | With the project's owner. Only needed to make the map again |
| Recordings of phone tests | They show people | `data/look/<site>/tests/` on the test computer |
| Ticket-signing key, certificates | Private, made on first run | `data/keys/`, `certs/` |
| Databases | Made on first run | `data/*.db` |
| Old demo, presentations, server notes | Not needed to build on the app | With the project's owner |
