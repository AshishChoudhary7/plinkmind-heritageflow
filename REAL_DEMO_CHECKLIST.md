# From demo to a real site: what we need

This folder (`app/`, git branch `live`) is the working copy for the real deployment. The investor demo is in
`../archive/investor-demo/demo`.

**Already done in this copy**
- Runs over **https** (self-signed certificate: browsers warn once per site address; click Advanced, then Proceed).
- The **crowd simulator and "Reset day" are off**. `RUN demo.bat` turns them on: open a control room, press **D**.
- Start and stop with **`RUN server.bat`** / **`STOP server.bat`**. Each site keeps its own database in `data/`.
- **Gate scanning works with phones.** Turnstiles, fixed readers, cameras and door counters can be connected too
  (`docs/HARDWARE.md`); none has been tested with real equipment yet.
- The Android app opens the sites over https and accepts the laptop's own certificate on local network addresses only.

**Parked for later:** AR ruin restoration. It needs an accurate 3D model and accurate placement over the real ruin.

---

## 1. Site facts (from the site authority)
- [ ] Confirm the **zone names**. Jaigarh: only Aram Bagh is certain. Chittorgarh: all three are names from the photo.
- [ ] **Real capacity per zone**, ideally the figure the site or fire safety uses, not our estimate.
- [ ] **Gates**: exact positions, which are entry/exit/both, how many lanes (one phone per lane), and opening hours.
- [ ] **Walkways**: walk the site once to check our paths (they were drawn from the aerial photo).
- [ ] **Monument stories, photos and audio** that the site approves, plus the rights to use them.
- [ ] **Facilities** with positions: toilets, drinking water, first aid, parking, food, help desk. The two new forts have none yet.
- [ ] **Chittorgarh's official ODOP product**. Sources disagree, so the guide shows Bassi Kavad as the district's "signature craft".
- [ ] **Artisan and shop listings**: check each one, with the owner's consent, before marking it "Verified".

## 2. Tickets
- [ ] How do visitors buy tickets today (counter, the state's e-ticket site, ASI)? Do we **link to that system** or **issue our own**?
- [ ] Ticket types and prices (Indian / foreign / student / free), and whether one ticket covers several monuments.
- [ ] What happens at the gate when a phone has no ticket: counter staff link a paper ticket (already supported).

## 3. Network and hardware on site
- [ ] **Wi-Fi coverage survey**: thick walls block signal, so plan how many access points are needed and where.
- [ ] A **fixed address for the server** (DHCP reservation on the router), so QR codes and the app never go stale.
- [ ] Server: laptop or mini-PC, with **power backup (UPS)** and a safe, shaded place to keep it.
- [ ] **Gate phones** (Android), with chargers or power banks and a stand at each lane.
- [ ] **Counting hardware**: which areas get a camera or counter, which make, and who writes its bridge script.
- [ ] **Turnstiles**: hard-wired fire-alarm release, independent of this software.
- [ ] **Printed QR codes**: Wi-Fi join code and Plinkmind app code at the entrance, plaques at monuments (weatherproof).

## 4. Security and privacy (must do before real visitors)
- [x] **Staff login**: decided against for now (2026-11-28). The control room and gate scanner open without a login;
      anyone on the Wi-Fi can open them, so keep the Wi-Fi password to staff and visitors. **Revisit for the online
      address**: it is public, so anyone with the link can press Emergency or hold entry.
- [ ] **Certificate**: staff phones can install our `ca.crt` once (no more warnings). Visitors' phones need a real
      certificate (a company subdomain with a public certificate) or the Plinkmind app, which skips the warning.
- [ ] **Privacy notice** under India's DPDP Act 2023: what we collect (random ID, opt-in position), why, and for how long.
- [ ] **Backups** of each site's database at the end of the day, and a **daily reset/report** (visitor numbers, peak times).
- [ ] **Permission letter** from the site owner or authority for the pilot.

## 5. Counting and location
- [ ] Decide the source of truth for **"people inside"**: gate scans (in minus out), tracking, or both.
- [ ] **Geotagging** (see below): the real coordinates of each map, plus a GPS accuracy test at each fort.
- [ ] Test with real phones: how many visitors switch location sharing on, and how accurate it is inside the walls.

## 6. Before the first live day
- [ ] **Load test** at the expected peak (the simulator can do this at the real capacity).
- [ ] **Offline test**: turn the Wi-Fi off at a gate, keep scanning, turn it back on, and check the scans upload.
- [ ] **Staff walkthrough**: who watches the control room, and what "Recommend zone" and "Hold entry" mean on the ground.
- [ ] A **one-page guide** for staff and a sign for visitors ("Scan to get your ticket and map").

---

## Geotagging: what it is and how it fits

**Geotagging** means attaching a real-world location (latitude and longitude, usually with a time) to a piece of
data: a photo, a record, a visitor's position, a monument. Your phone's camera does it when it saves where a
photo was taken.

Today our maps use their own grid: every position is a fraction across the aerial photo (0 to 1). Visitors mark
where they are by tapping "I'm here" or scanning a monument plaque. Geotagging links that grid to real coordinates,
which opens up the following:

1. **Pin each map to the earth (georeferencing).** Take three or more points we can see on the aerial photo (for
   example the gate and two corners) and look up their latitude and longitude on Google Maps. From those, the app can
   convert any GPS reading into a position on our map, and back.
2. **Automatic visitor position.** With location sharing switched on, the phone's GPS position (via the browser's
   Geolocation API, which needs https: this copy now has it) lands on the map by itself, so zone counts update
   without anyone tapping "I'm here". Outdoors GPS is good to about 5-10 m; inside thick walls it gets worse, so plaque
   scans stay as a precise check-in.
3. **Geotagged places.** Monuments, gates, facilities and artisan shops get real coordinates. That means "Directions"
   can open Google Maps to an artisan's workshop, the app can show distances, and it can greet a visitor when they
   arrive near the fort.
4. **Geotagged reports from staff.** A staff member reports an issue (a blocked path, a medical case) with a photo, and
   it appears at that spot on the control room map.
5. **Geotagged gate scans.** Each scan carries the gate's location, so reports show exactly where people entered.

Privacy stays as it is now: location is opt-in, sent with a random ID only, and deleted after 30 minutes.

**What we need for it:** the latitude and longitude of three or more recognisable points on each fort's aerial photo,
and one visit with a phone to test GPS accuracy inside each zone.
