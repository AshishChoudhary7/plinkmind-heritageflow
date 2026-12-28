// Where the visitor is: "I'm here" taps, GPS (only if they share their location), and distances to places in the city.
import { zoneAt } from "./route.js";
import { makeGeo, makeSmoother, MAX_ACCURACY_M } from "./geo.js";
import { IN_APP, api, app, currentTab, registerVisitor, site, siteName, store, ui, visitorId } from "./core.js";
import { dir } from "./directions.js";

// ------------------------------------------------------------------ location (only if switched on)
export async function sendPosition(x, y, method = "im_here") {
  store.set("here", { x, y, at: Date.now() });
  if (!store.get("locOptIn", false)) return null;
  try {
    const r = await api("/api/pings", { method: "POST", body: { visitor_id: visitorId(), x, y, method } });
    return r.zone;
  } catch (e) {
    if (e.status === 404) { await registerVisitor(); }
    return null;
  }
}

// ------------------------------------------------------------------ automatic position (GPS)
// With location sharing on and a map pinned to the earth (site.map.geo), the phone's GPS position goes on the map
// by itself and is sent every few seconds. Readings vaguer than MAX_ACCURACY_M are ignored.
const SEND_EVERY_MS = 5000;
export const gps = { watch: null, status: "off", log: [], last: null, shown: null, sentAt: 0, geo: null, smooth: null };

// the zone at x, y; a spot in a doorway or wall gap goes to the closest zone within 2 m (same rule as the server)
function nearZone(x, y) {
  const inside = zoneAt(site, x, y);
  if (inside || !site.paths?.metres_per_map_width) return inside;
  const asp = site.site.map.height / site.site.map.width;
  let best = null, bestD = 2 / site.paths.metres_per_map_width;
  for (const z of site.zones) {
    const pts = z.polygon;
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      const dx = bx - ax, dy = (by - ay) * asp, px = x - ax, py = (y - ay) * asp;
      const t = dx || dy ? Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy))) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d < bestD) { best = z.id; bestD = d; }
    }
  }
  return best;
}

export function gpsPossible() { return !!(site?.site?.map?.geo && navigator.geolocation); }

export function startGps() {
  if (gps.watch !== null || !gpsPossible() || !store.get("locOptIn", false) || !store.get("welcomed")) return;
  gps.geo = makeGeo(site.site.map.geo);
  if (!gps.geo) return;
  gps.smooth = makeSmoother((x, y) => nearZone(x, y));
  gps.status = "waiting";
  if (IN_APP && window.PlinkmindNative) {           // the Plinkmind app reads GPS itself and hands us each reading
    window.plinkmindLocation = (lat, lon, accuracy) => onGpsFix({ coords: { latitude: lat, longitude: lon, accuracy } });
    window.plinkmindLocationError = (code) => onGpsError({ code });
    gps.watch = "native";
    window.PlinkmindNative.start();
    return;
  }
  gps.watch = navigator.geolocation.watchPosition(onGpsFix, onGpsError,
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
}

export function stopGps() {
  if (gps.watch === "native") window.PlinkmindNative?.stop();
  else if (gps.watch !== null) navigator.geolocation.clearWatch(gps.watch);
  gps.watch = null; gps.status = "off"; gps.shown = null;
  gps.smooth?.reset();
}

async function onGpsFix(pos) {
  const { latitude: lat, longitude: lon, accuracy } = pos.coords;
  const raw = gps.geo.toMap(lat, lon);
  const acc = Math.round(accuracy);
  const inMap = raw.x >= -0.03 && raw.x <= 1.03 && raw.y >= -0.03 && raw.y <= 1.03;
  const reading = { at: new Date().toTimeString().slice(0, 8), lat, lon, acc, x: raw.x, y: raw.y, inMap,
                    zone: inMap ? nearZone(raw.x, raw.y) : null, used: false };
  gps.last = reading;
  gps.log.unshift(reading);
  gps.log.length = Math.min(gps.log.length, 15);
  if (!inMap) gps.status = "outside";
  else if (acc > MAX_ACCURACY_M) gps.status = "weak";
  else {
    gps.status = "ok";
    reading.used = true;
    const s = gps.smooth.add({ x: Math.min(1, Math.max(0, raw.x)), y: Math.min(1, Math.max(0, raw.y)) }, acc);
    gps.shown = { x: s.x, y: s.y, zone: s.zone, waiting: s.waiting, acc };
    if (site.paths?.metres_per_map_width > 60) store.set("here", { x: s.x, y: s.y, acc, gps: true, at: Date.now() });          // on a single floor GPS is off by more than the rooms are wide
    else if (store.get("here")?.gps) store.del("here");
    if (store.get("here") && dir.from !== "here" && !dir.to) dir.from = "here";
    if (Date.now() - gps.sentAt >= SEND_EVERY_MS) {
      gps.sentAt = Date.now();
      try { await api("/api/pings", { method: "POST", body: { visitor_id: visitorId(), x: +s.x.toFixed(4), y: +s.y.toFixed(4), method: "gps" } }); }
      catch (e) { if (e.status === 404) registerVisitor(); }
    }
  }
  // redraw for the new position, but not while the visitor is choosing in a dropdown (it would snap shut)
  const busy = document.activeElement?.tagName === "SELECT";
  if (["home", "map", "monument", "gps"].includes(currentTab()) && !ui.picking && !busy) app.render();
}

function onGpsError(err) {
  gps.status = err.code === 1 ? "denied" : err.code === 4 ? "phoneoff" : "unavailable";
  if (err.code === 1) {
    if (gps.watch === "native") window.PlinkmindNative?.stop(); else navigator.geolocation.clearWatch(gps.watch);
    gps.watch = null;
  }
  if (currentTab() === "gps") app.render();
}

export const GPS_WORDS = {
  off: "Location sharing is off.", waiting: "Waiting for the first GPS reading…",
  ok: "Using GPS.", weak: `GPS is too vague right now (worse than ${MAX_ACCURACY_M} m), so it isn't used.`,
  outside: "GPS puts you outside this map.", unavailable: "This phone can't get a GPS reading right now.",
  phoneoff: "The phone's Location is switched off. Turn it on in the quick settings, then come back.",
  denied: "Location is blocked for this page. Allow it in the browser's site settings (the lock icon by the address).",
};

export function siteOrigin() {
  const at = site?.site?.position;
  if (at) return { ...at, label: `from ${siteName()}` };
  const pts = site?.site?.map?.geo?.points || [];
  if (!pts.length) return null;
  return { lat: pts.reduce((a, p) => a + p.lat, 0) / pts.length, lon: pts.reduce((a, p) => a + p.lon, 0) / pts.length,
           label: `from ${siteName()}` };
}

export function kmBetween(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export async function findOrigin() {
  if (gps.last) return { lat: gps.last.lat, lon: gps.last.lon, label: "from you" };
  if (navigator.geolocation && store.get("locOptIn", false)) {
    try {
      const pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 4000, maximumAge: 60000 }));
      return { lat: pos.coords.latitude, lon: pos.coords.longitude, label: "from you" };
    } catch { /* fall back to the site */ }
  }
  return siteOrigin();
}
