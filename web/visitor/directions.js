// Directions: what the visitor asked for, drawing the route on the map, the way out, and the camera guide's address.
import { places, planRoute } from "./route.js";
import { tr } from "./i18n.js";
import { APP_AR, IN_APP, SITE_KEY, app, currentTab, site, store, toast, ui } from "./core.js";

// from/to are place keys ("m:M03", "gate:G1", "z:C"...) or "here"
export const dir = { from: store.get("here") ? "here" : "gate:G1", to: null, avoid: true };
export const plan = { last: null };                    // the route on screen (route.js)
const KEPT = "dir." + SITE_KEY;                        // survives a trip to the camera guide and back
try { Object.assign(dir, JSON.parse(sessionStorage.getItem(KEPT) || "{}")); sessionStorage.removeItem(KEPT); } catch { /* fine */ }

// At a scanned site, and on a floor small enough for steps alone: the blue path on the floor (ar/guide.html).
// Elsewhere: the arrow with the steps (ar/nav.html).
const SMALL_M = 60;
// iPhones ask once before a page may use the motion sensors, and only from a tap: asked here, the camera page can start by itself
export const allowMotion = async () => { for (const k of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) if (typeof k?.requestPermission === "function") await k.requestPermission().catch(() => {}); };

export async function openCameraGuide() {
  if (!plan.last) return;
  if (!IN_APP) await allowMotion();
  try { sessionStorage.setItem(KEPT, JSON.stringify(dir)); } catch { /* fine */ }
  const scanned = !IN_APP && await fetch("../api/look", { signal: AbortSignal.timeout(2500) }).then((r) => r.json()).then((s) => s.ready).catch(() => false);
  const small = !IN_APP && site.paths.metres_per_map_width <= SMALL_M;
  if (scanned || small) { location.href = `ar/guide.html?go&to=${encodeURIComponent(dir.to)}`; return; }
  location.href = liveGuideUrl(plan.last);
}

// Inside the app, "AR guide" opens the live camera guide built into the app, with this route's steps
function liveGuideUrl(r, base = IN_APP ? APP_AR : "ar/") {
  const last = r.steps[r.steps.length - 1];
  return `${base}nav.html#${encodeURIComponent(JSON.stringify({
    to: tr(last.landmark?.title || "") || last.text.replace(/^Arrive at (the )?|\.$/g, ""),
    steps: r.steps.map((x) => ({ t: tr(x.text), m: Math.round(x.metres || 0), k: x.kind || "straight",
      b: x.bearing == null ? null : Math.round(x.bearing) })) }))}`;
}

export function exitGates() {
  return site.gates.filter((g) => g.node && (g.directions || []).includes("exit"));
}

// the exit with the shortest walk from where this phone is (or the first exit if we don't know)
export function showWayOut() {
  const exits = exitGates();
  if (!exits.length) { location.hash = "#/map"; return; }
  const all = places(site);
  const here = store.get("here");
  const from = !here ? all.find((p) => p.key === dir.from) || all[0] : null;
  let best = exits[0], bestM = Infinity;
  for (const g of exits) {
    const to = all.find((p) => p.key === "gate:" + g.id);
    if (!to) continue;
    const r = planRoute(site, from || to, to, { fromPoint: here || null });
    if (r && r.metres < bestM) { best = g; bestM = r.metres; }
  }
  if (here) dir.from = "here";
  else {                         // we don't know where they are, so any route could be wrong: ask first
    ui.picking = true;
    toast("Tap where you are on the map to see the way out.");
  }
  dir.to = here ? "gate:" + best.id : null; dir.avoid = false;
  if (currentTab() === "map") app.render(); else location.hash = "#/map";
}

export function setDestination(key) {
  dir.to = key;
  store.set("recent", [key, ...store.get("recent", []).filter((k) => k !== key)].slice(0, 3));
  if (store.get("here")) dir.from = "here";
  if (currentTab() === "map") app.render(); else location.hash = "#/map";
}
