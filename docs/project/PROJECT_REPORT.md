# Project report: Plinkmind Audience Flow

*26 December 2026*

## Summary

The software for a first site is largely built: visitor app, gate scanning, control room, reports. Until now its
crowd numbers came only from the simulator or from visitors who share their phone's location. It can now also take counts
from cameras, door counters and turnstiles. **No real hardware has been connected yet**, and a few things must be settled
before real visitors use it (see "Before a live site").

## What the software does

| Part | Working today |
|---|---|
| **Control room** (staff) | People inside, live crowd per zone and building, map, alerts at 60% and 80%, scanner and device status. Actions: recommend a zone, hold entry, one-way walkways, emergency |
| **Daily report** | Entries and exits by hour, peaks per zone, alerts and actions, CSV export |
| **Gate scanner** (a phone) | Signed QR passes, entry and exit, four rejection reasons, saves scans when the network is down |
| **Visitor app** (browser) | Pass, map with directions, crowd levels, building stories with audio, city guide, English and Hindi, delete my data |
| **AR** | Demo pages: 3D fort, walking guide. Restoration over a real ruin is parked |
| **Android app** | Version 1.6 wraps the visitor pages; still has the layout from before the December redesign |
| **Simulator** | Normal day, festival rush, gate offline |

It is built with Python (FastAPI) and SQLite, with plain web pages, and runs without internet. Five sites are set up:
Campus Live (Jaipur), Jaigarh, Chittorgarh, an office-floor prototype and a fictional fort. According to `ops/README.md`,
Campus Live is also online through Tailscale; I didn't check whether it is up.

## How it got here

| When (2026) | What |
|---|---|
| 21-24 Nov | Strategy, specs, competitor review, decks and videos; investor demo built and packaged |
| 28 Nov | Separate `live` version: https, simulator idle, office prototype, GPS position, emergency mode, online server |
| 30 Nov - 1 Dec | Daily report, Hindi, one-way walkways, field-test checklist, 3D AR, Android 1.4 to 1.6 |
| 2 Dec | Visitor app redesigned around the visitor's journey (latest commit) |

## What changed on 26 December

**Folders.** `live` is now `app`, `server-ops` is now `ops`, specs are in `docs/product`, and everything the product
doesn't need is in `archive`. Files were moved, not deleted.

**Hardware support** (guide: `app/docs/HARDWARE.md`)
- Three kinds of device: area counters, door counters, and turnstiles or fixed readers. Each has its own key.
- Their counts drive the same map, alerts, visitor advice and reports as before.
- Network gaps, repeated messages and dead sensors are handled. A silent sensor raises an alert and doesn't make a crowded
  zone look empty.
- Turnstiles follow Hold entry and Emergency from the control room.
- A set-up tool, and a stand-in device for testing without hardware.

**Simulation is now separate.** On a normal start the simulator and "Reset day", which wipes the day's data, don't exist.
Before, anyone who could open the control room could use them. `RUN demo.bat` brings them back.

**Checks.** All automated tests pass. Emulated devices were also run against real server
processes over http and https, and the control room was checked in a browser.

**Later the same day: foundations for the new visitor app.** All five sites run from one https address with one Sites page, route
directions use true distances and angles, and the visitor app is split into small files that update only what changed. See
[PLAN.md](PLAN.md) for what comes next.

## Before a live site

Most important first.

1. **Anyone with the link can control the site.** The control room and scanner have no login (decided 28 November). That
   was a choice for site Wi-Fi, but the online address is public: a stranger could press Emergency or hold entry. Add a staff
   login, or keep those pages off the public address.
2. **Choose hardware and test it.** Most cameras and counters will need a small bridge script for their own format.
3. **Backups.** Nothing backs up the databases automatically.
4. **Real site facts.** Zone capacities are estimates and several names are unconfirmed. Alerts are only as good as these.
5. **"People inside" for the whole site** comes from ticket scans only, so anyone who enters without a scan is missed. Decide
   whether gate counters should feed it.
6. **Offline mode on phones.** Confirm on a real phone that the visitor app works with Wi-Fi off. It couldn't be checked in
   the browser used here.
7. **Load test** at the expected peak, and a privacy notice under the DPDP Act.
8. **Tickets.** Decide whether to issue our own or read an existing system's. There is no payment or outside ticketing link.
9. **Android app** needs a rebuild to get the current layout.

The full site checklist is in `app/REAL_DEMO_CHECKLIST.md`.

## Housekeeping

- The changes in `app` are **not committed**: git isn't installed on this computer. The online server is unchanged until
  someone commits and deploys.
- The original folder, `C:\claude code\heritageflow xr`, still has the layout from before this work. Every file outside
  the git and Python-environment folders matched when compared.
