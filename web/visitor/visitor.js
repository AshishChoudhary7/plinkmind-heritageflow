import { places, planRoute, zoneAt } from "./route.js";
import { makeGeo, makeSmoother, MAX_ACCURACY_M } from "./geo.js";
import { tr, translateTree, setLanguage, language, addTranslations } from "./i18n.js";

// Audience Flow visitor app. Works on the site Wi-Fi with no internet, and keeps working if the Wi-Fi drops:
// the site content, images and the ticket are saved on the phone.
const $ = (sel, el = document) => el.querySelector(sel);
const view = $("#view");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const LEVEL_WORD = { green: "Quiet", amber: "Busy", red: "Crowded" };
const CATS = { food: "Food", shopping: "Shopping", stay: "Stay", transport: "Transport", facilities: "Facilities" };
const ICONS = { food: "☕", shopping: "🛍", stay: "🛏", transport: "🚌", facilities: "🚻" };

// Words and features that differ between sites (defaults = Heritage Fort); a site file can change them
const DEFAULT_WORDS = {
  place: "the fort", inside: "Inside the fort", inside_heading: "Inside the fort", poi: "monument", pois: "Monuments",
  map_tile: "Find monuments and facilities", at_gate: "Show this at the Sun Gate", rush: "Festival rush",
  welcome_line: "Your guide, ticket and map for the visit.",
};
const words = () => ({ ...DEFAULT_WORDS, ...(site?.site?.words || {}) });
const feature = (k) => site?.site?.features?.[k] !== false;
// Inside the Plinkmind Android app the AR pages are built into the app (a secure address, so the camera works)
const IN_APP = /PlinkmindApp/.test(navigator.userAgent);
const APP_AR = "https://appassets.androidplatform.net/visitor/ar/";
const siteName = () => site?.site?.name || "the site";

// ------------------------------------------------------------------ saved on the phone
const store = {
  get(k, d = null) { try { const v = localStorage.getItem("hf." + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("hf." + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
  del(k) { try { localStorage.removeItem("hf." + k); } catch { /* ignore */ } },
};

let site = store.get("site");
let crowd = store.get("crowd");
let explore = store.get("explore");
setLanguage(store.get("lang", "en"));
function loadTranslations() {
  addTranslations(site?.site?.translations?.hi);
  addTranslations(explore?.translations?.hi);
}
loadTranslations();
let plaqueNote = null;         // set when the app was opened from a monument plaque QR
let online = false;
let picking = false;           // "I'm here" mode on the map
// directions: from/to are place keys ("m:M03", "gate:G1", "z:C"...) or "here"; mode is map overview or visual guide
const dir = { from: store.get("here") ? "here" : "gate:G1", to: null, avoid: true, mode: "overview", step: 0 };
try { Object.assign(dir, JSON.parse(sessionStorage.getItem("dir") || "{}")); sessionStorage.removeItem("dir"); } catch { /* fine */ }  // back from the live guide

function setOnline(v) {
  online = v;
  const n = $("#net");                      // only shown when the server can't be reached
  n.hidden = v;
  n.className = "net off";
  n.textContent = tr("Saved info");
}

async function api(path, opts = {}) {
  const r = await fetch(path, {
    ...opts, headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!r.ok) { const e = new Error(`${r.status}`); e.status = r.status; throw e; }
  setOnline(true);
  return r.status === 204 ? null : r.json();
}

function toast(msg) {
  msg = tr(msg);
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// ------------------------------------------------------------------ identity: a random ID, nothing personal
function visitorId() {
  let id = store.get("vid");
  if (!id) {
    const b = crypto.getRandomValues(new Uint8Array(12));
    id = "v_" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    store.set("vid", id);
  }
  return id;
}

async function registerVisitor() {
  const optIn = !!store.get("locOptIn", false);
  try {
    await api("/api/visitors", { method: "POST", body: { id: visitorId(), location_opt_in: optIn } });
    await api(`/api/visitors/${visitorId()}`, { method: "PATCH", body: { location_opt_in: optIn } });
  } catch { /* offline: try again later */ }
}

// ------------------------------------------------------------------ site content
async function loadSite() {
  try {
    site = await api("/api/site");
    addTranslations(site?.site?.translations?.hi);
    store.set("site", site);
    // warm the offline cache with every image the app may show
    const imgs = [site.site.map.image, ...site.monuments.map((m) => m.image),
      feature("ar") ? "/static/shared/video/ar_reconstruction.mp4" : null].filter(Boolean);
    if (explore && feature("explore")) imgs.push(explore.odop.image, ...explore.gi_crafts.map((g) => g.image), ...explore.listings.map((l) => l.image));
    imgs.filter(Boolean).forEach((src) => fetch(src).catch(() => {}));
  } catch { setOnline(false); }
  if (site && !feature("explore")) return;
  try { explore = await api("/api/explore"); store.set("explore", explore); } catch { /* keep saved copy */ }
  loadTranslations();
}

const monument = (id) => site.monuments.find((m) => m.id === id);
const zoneName = (id) => site.zones.find((z) => z.id === id)?.name || id;
const levelOf = (zoneId) => crowd?.zones?.find((z) => z.id === zoneId)?.level;

// ------------------------------------------------------------------ live crowd info
function listenCrowd() {
  const es = new EventSource("/api/stream/visitor");
  const meaning = (c) => JSON.stringify([c?.zones?.map((z) => [z.level, z.pct]), c?.recommend, c?.entry_on_hold,
    c?.emergency?.id, (c?.one_way || []).map((o) => o.id)]);
  es.addEventListener("crowd", (e) => {
    const before = crowd;
    crowd = JSON.parse(e.data);
    store.set("crowd", crowd);
    setOnline(true);
    if (meaning(before) === meaning(crowd)) return;           // nothing a visitor would notice
    renderAdvice();
    if (crowd.recommend?.zone && crowd.recommend.zone !== before?.recommend?.zone && navigator.vibrate) {
      navigator.vibrate([80, 60, 80]);
    }
    if (crowd.emergency && crowd.emergency.id !== before?.emergency?.id) {      // just started: buzz, go to the top
      if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]);
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (before?.emergency && !crowd.emergency) { render(); return; }          // over
    if (store.get("welcomed") && ["crowd", "home", "map"].includes(currentTab()) && !picking) render();
  });
  es.onerror = () => setOnline(false);
}

function renderAdvice() {
  const box = $("#advice");
  const rec = crowd?.recommend;
  if (!rec?.zone) { box.hidden = true; return; }
  const name = (id) => (site ? zoneName(id) : id);
  const busy = rec.busy.length ? `${rec.busy.map(name).join(", ")} is crowded right now. ` : "";
  box.innerHTML = `<span>🧭 ${esc(busy)}<b>Try ${esc(rec.name || name(rec.zone))} first.</b></span>
    <button class="gold" data-go-zone="${esc(rec.zone)}">Take me there</button>`;
  box.hidden = false;
  translateTree(box);
}

// ------------------------------------------------------------------ location (only if switched on)
async function sendPosition(x, y, method = "im_here") {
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
const gps = { watch: null, status: "off", log: [], last: null, shown: null, sentAt: 0, geo: null, smooth: null };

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

function gpsPossible() { return !!(site?.site?.map?.geo && navigator.geolocation); }

function startGps() {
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

function stopGps() {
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
    store.set("here", { x: s.x, y: s.y, acc, gps: true, at: Date.now() });
    if (dir.from !== "here" && !dir.to) dir.from = "here";
    if (Date.now() - gps.sentAt >= SEND_EVERY_MS) {
      gps.sentAt = Date.now();
      try { await api("/api/pings", { method: "POST", body: { visitor_id: visitorId(), x: +s.x.toFixed(4), y: +s.y.toFixed(4), method: "gps" } }); }
      catch (e) { if (e.status === 404) registerVisitor(); }
    }
  }
  // redraw for the new position, but not while the visitor is choosing in a dropdown (it would snap shut)
  const busy = document.activeElement?.tagName === "SELECT" && view.contains(document.activeElement);
  if (["map", "gps"].includes(currentTab()) && !picking && !busy) render();
}

function onGpsError(err) {
  gps.status = err.code === 1 ? "denied" : err.code === 4 ? "phoneoff" : "unavailable";
  if (err.code === 1) {
    if (gps.watch === "native") window.PlinkmindNative?.stop(); else navigator.geolocation.clearWatch(gps.watch);
    gps.watch = null;
  }
  if (currentTab() === "gps") render();
}

const GPS_WORDS = {
  off: "Location sharing is off.", waiting: "Waiting for the first GPS reading…",
  ok: "Using GPS.", weak: `GPS is too vague right now (worse than ${MAX_ACCURACY_M} m), so it isn't used.`,
  outside: "GPS puts you outside this map.", unavailable: "This phone can't get a GPS reading right now.",
  phoneoff: "The phone's Location is switched off. Turn it on in the quick settings, then come back.",
  denied: "Location is blocked for this page. Allow it in the browser's site settings (the lock icon by the address).",
};

// ------------------------------------------------------------------ screens
function currentTab() { return (location.hash.split("/")[1] || "home"); }

const LISTING_ICON = { artisan: "🏺", shop: "🛍", market: "🏮", sight: "🏛", nature: "🐆", food: "🍲" };

// Craft filter for the district guide. Icons: Lucide (ISC licence), drawn inline so they work offline.
const svgIcon = (inner) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const CRAFT_KINDS = {
  all: ["Show all", '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>'],
  pottery: ["Pottery", '<path d="M10 2v5.632c0 .424-.272.795-.653.982A6 6 0 0 0 6 14c.006 4 3 7 5 8"/><path d="M10 5H8a2 2 0 0 0 0 4h.68"/><path d="M14 2v5.632c0 .424.272.795.652.982A6 6 0 0 1 18 14c0 4-3 7-5 8"/><path d="M14 5h2a2 2 0 0 1 0 4h-.68"/><path d="M18 22H6"/><path d="M9 2h6"/>'],
  textile: ["Textiles", '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>'],
  jewellery: ["Jewellery", '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>'],
  wood: ["Wood & toys", '<rect width="18" height="12" x="3" y="8" rx="1"/><path d="M10 8V5c0-.6-.4-1-1-1H6a1 1 0 0 0-1 1v3"/><path d="M19 8V5c0-.6-.4-1-1-1h-3a1 1 0 0 0-1 1v3"/>'],
  sights: ["Sights", '<path d="M10 18v-7"/><path d="M11.12 2.198a2 2 0 0 1 1.76.006l7.866 3.847c.476.233.31.949-.22.949H3.474c-.53 0-.695-.716-.22-.949z"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M3 22h18"/><path d="M6 18v-7"/>'],
  food: ["Food", '<path d="M2 22 16 8"/><path d="M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/>'],
  stone: ["Stone", '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>'],
};
let craftKind = "all";
const kindsOf = (item) => item.kinds || (item.kind ? [item.kind] : []);
const showKind = (item) => craftKind === "all" || kindsOf(item).includes(craftKind);

function craftFilter() {
  const present = new Set([explore.odop, ...explore.gi_crafts, ...explore.listings].flatMap(kindsOf));
  const kinds = ["all", ...Object.keys(CRAFT_KINDS).filter((k) => k !== "all" && present.has(k))];
  if (kinds.length < 3) return "";                 // only one kind of craft: nothing to filter
  if (!kinds.includes(craftKind)) craftKind = "all";
  return `<div class="chips craft-chips" role="group" aria-label="Filter by craft">${kinds.map((k) => `
    <button class="chip ${craftKind === k ? "on" : ""}" data-craft="${k}" aria-pressed="${craftKind === k}">
      ${svgIcon(CRAFT_KINDS[k][1])}<span>${CRAFT_KINDS[k][0]}</span></button>`).join("")}</div>`;
}

// "Near me" sorts places by distance from the phone (or from the site if the phone's position isn't known);
// "Must visit" keeps only the standouts.
const guide = { near: false, must: false, origin: null };

function siteOrigin() {
  const pts = site?.site?.map?.geo?.points || [];
  if (!pts.length) return null;
  return { lat: pts.reduce((a, p) => a + p.lat, 0) / pts.length, lon: pts.reduce((a, p) => a + p.lon, 0) / pts.length,
           label: `from ${siteName()}` };
}

function kmBetween(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

async function findOrigin() {
  if (gps.last) return { lat: gps.last.lat, lon: gps.last.lon, label: "from you" };
  if (navigator.geolocation && store.get("locOptIn", false)) {
    try {
      const pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 4000, maximumAge: 60000 }));
      return { lat: pos.coords.latitude, lon: pos.coords.longitude, label: "from you" };
    } catch { /* fall back to the site */ }
  }
  return siteOrigin();
}

function guideButtons() {
  return `<div class="chips guide-chips" role="group" aria-label="Sort and filter places">
    <button class="chip ${guide.near ? "on" : ""}" data-guide="near" aria-pressed="${guide.near}">📍 Near me</button>
    <button class="chip ${guide.must ? "on" : ""}" data-guide="must" aria-pressed="${guide.must}">⭐ Must visit</button></div>`;
}

function exploreSection() {
  if (!explore || !feature("explore")) return "";
  const o = explore.odop;
  const crafts = explore.gi_crafts.filter(showKind);
  let shops = explore.listings.filter(showKind).filter((l) => !guide.must || l.must_visit);
  const km = (l) => (guide.near && guide.origin && l.lat != null ? kmBetween(guide.origin, l) : null);
  if (guide.near && guide.origin) shops = [...shops].sort((a, b) => (km(a) ?? 1e9) - (km(b) ?? 1e9));
  const none = !showKind(o) && !crafts.length && !shops.length;
  return `
    <h3 style="margin-top:22px" id="exploreTop">Around ${esc(explore.district)} <span class="small muted">· before &amp; after your visit</span></h3>
    ${craftFilter()}
    ${showKind(o) ? `<div class="odop">${o.image ? `<img class="odop-img" src="${esc(o.image)}" alt="${esc(o.product)}" title="${esc(o.credit)}">` : ""}
      <div class="odop-body"><div class="odop-tag">${esc(o.scheme)}</div>
      <b>${esc(explore.district)}'s product: ${esc(o.product)}</b>
      <p class="small">${esc(o.summary)}</p></div></div>` : ""}
    ${crafts.length ? `<div class="hscroll">${crafts.map((g) => `
      <div class="craft">${g.image ? `<img src="${esc(g.image)}" alt="" title="${esc(g.credit)}">` : ""}
        <div class="craft-body"><span class="gi">${esc(g.tag)}</span><b>${esc(g.name)}</b><span class="small muted">${esc(g.summary)}</span></div></div>`).join("")}</div>` : ""}
    <h3 style="margin-top:16px">Places worth a visit</h3>${guideButtons()}
    ${guide.near && guide.origin ? `<p class="small muted">Nearest first, ${esc(guide.origin.label)} (straight-line distance).</p>` : ""}
    ${!shops.length ? `<p class="small muted">No places match these filters.</p>` : ""}
    ${shops.length ? `
    <div class="list">${shops.map((l) => `
      <div class="row listing">${l.image ? `<img class="limg" src="${esc(l.image)}" alt="" title="${esc(l.credit)}">`
        : `<span class="licon">${LISTING_ICON[l.category] || "📍"}</span>`}<div><b>${esc(l.name)}</b>
        <span class="small muted"> · ${esc(l.area)}</span><br><span class="small">${esc(l.summary)}</span>
        ${l.hours ? `<br><span class="small muted">🕒 ${esc(l.hours)}</span>` : ""}
        ${l.price ? `<br><span class="small muted">🎟 ${esc(l.price)}</span>` : ""}
        ${l.address ? `<br><span class="small muted">📍 ${esc(l.address)}</span>` : ""}<br>
        ${km(l) != null ? `<span class="badge dist">≈ ${km(l) < 1 ? "under 1" : km(l).toFixed(km(l) < 10 ? 1 : 0)} km</span>` : ""}
        ${l.must_visit ? `<span class="badge must">⭐ Must visit</span>` : ""}
        <span class="badge">${esc(l.craft)}</span>${l.verified ? `<span class="badge ver">✓ Verified</span>` : ""}
        <span class="lactions">${l.maps ? `<a class="small" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.maps)}" target="_blank" rel="noopener">Directions ↗</a>` : ""}
          ${l.phone ? `<a class="small" href="tel:${esc(l.phone.replace(/\s/g, ""))}">Call</a>` : ""}
          ${l.source ? `<a class="small muted" href="${esc(l.source)}" target="_blank" rel="noopener">Source</a>` : ""}</span></div></div>`).join("")}</div>
    ${explore.checked ? `<p class="small muted">Details from public sources, checked ${esc(explore.checked)}. Hours change by season: check before you go.</p>` : ""}` : ""}
    ${none ? `<p class="small muted">Nothing here for this craft yet.</p>` : ""}
    ${explore.image_note ? `<p class="credits">Photos: Wikimedia Commons contributors, free licences (tap and hold a photo for its credit).</p>` : ""}`;
}

// ------------------------------------------------------------------ directions drawing
function routeLayer(r, W, H) {
  const pts = r.path.map((p) => `${(p.x * W).toFixed(1)},${(p.y * H).toFixed(1)}`).join(" ");
  const active = dir.mode === "ar" ? r.steps[dir.step] : null;
  let highlight = "";
  if (active && active.to) {
    const i0 = r.path.findIndex((p) => p.id === active.node.id), i1 = r.path.findIndex((p) => p.id === active.to.id);
    const seg = r.path.slice(i0, i1 + 1).map((p) => `${p.x * W},${p.y * H}`).join(" ");
    highlight = `<polyline points="${seg}" fill="none" stroke="#2ba8b5" stroke-width="10" stroke-linecap="round"
      stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  }
  const marks = r.steps.map((s, i) => {
    const x = s.node.x * W, y = s.node.y * H;
    if (i === 0) return `<g transform="translate(${x},${y})"><circle r="22" fill="#2ba8b5" stroke="#fff" stroke-width="3"
      vector-effect="non-scaling-stroke"/><text text-anchor="middle" dy="8" class="rt">A</text></g>`;
    if (i === r.steps.length - 1) return `<g transform="translate(${x},${y})"><circle r="24" fill="#d9534f" stroke="#fff"
      stroke-width="3" vector-effect="non-scaling-stroke"/><text text-anchor="middle" dy="8" class="rt">B</text></g>`;
    const on = active === s;
    return `<g transform="translate(${x},${y})"><circle r="${on ? 22 : 17}" fill="${on ? "#2ba8b5" : "#e0a458"}" stroke="#14213d"
      stroke-width="2" vector-effect="non-scaling-stroke"/><text text-anchor="middle" dy="7" class="rt" fill="#14213d">${i + 1}</text></g>`;
  }).join("");
  return `<polyline points="${pts}" fill="none" stroke="#14213d" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"
      vector-effect="non-scaling-stroke" opacity=".55"/>
    <polyline points="${pts}" fill="none" stroke="#e0a458" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"
      stroke-dasharray="2 10" vector-effect="non-scaling-stroke" class="route-dash"/>${highlight}${marks}`;
}

// plain arrow characters: they show on every phone, unlike the emoji arrows
const ARROW = { start: "↑", straight: "↑", left: "←", right: "→", "left-sharp": "↙", "right-sharp": "↘", back: "↶", arrive: "⚑" };
// which way the ground arrows point for each kind of step
const GROUND = { start: 0, straight: 0, left: -70, right: 70, "left-sharp": -110, "right-sharp": 110, back: 180 };

// Inside the app, "AR guide" opens the live camera guide built into the app, with this route's steps
function liveGuideUrl(r, base = IN_APP ? APP_AR : "/visitor/ar/") {
  const last = r.steps[r.steps.length - 1];
  return `${base}nav.html#${encodeURIComponent(JSON.stringify({
    to: tr(last.landmark?.title || "") || last.text.replace(/^Arrive at (the )?|\.$/g, ""),
    steps: r.steps.map((x) => ({ t: tr(x.text), m: Math.round(x.metres || 0), k: x.kind || "straight" })) }))}`;
}
let lastRoute = null;

// AR-style guide: the phone camera (or a photo of the next landmark) with arrows painted "on the ground"
function arStep(r) {
  const s = r.steps[dir.step], n = r.steps.length;
  const ahead = r.steps[dir.step + 1]?.landmark || s.landmark;
  const fallback = ahead
    ? `<img class="ar-photo" src="${esc(ahead.image)}" alt="">`
    : `<div class="ar-photo map-zoom" style="background-image:url('${esc(site.site.map.image)}');background-position:${(s.node.x * 100).toFixed(1)}% ${(s.node.y * 100).toFixed(1)}%"></div>`;
  const arriving = s.kind === "arrive";
  if (navVideo) {                     // a recorded AR navigation clip, if one was added: it has its own arrows
    // wide clip: show it whole in a 16:9 frame, with the step card underneath so nothing covers the arrows
    return `<div class="ar-clip" id="navSlot"><span class="ar-badge">AR view</span></div>
    <div class="ar-step-card"><span class="ar-turn">${ARROW[s.kind] || "↑"}</span>
      <span class="ar-step-text"><b>${esc(s.text)}</b>${s.metres ? `<br><span class="ar-dist">${Math.round(s.metres)} m</span>` : ""}
        ${arriving ? `<br><span class="ar-done">🏁 You've arrived</span>` : ""}</span>
      <span class="ar-mini ar-mini-in" style="background-image:url('${esc(site.site.map.image)}');background-position:${(s.node.x * 100).toFixed(1)}% ${(s.node.y * 100).toFixed(1)}%"><i></i></span>
    </div>
    <div class="vnav ar-nav"><button class="ghost" id="stepPrev" ${dir.step === 0 ? "disabled" : ""}>‹ Back</button>
      <span class="small muted">Step ${dir.step + 1} of ${n}</span>
      <button class="gold" id="stepNext" ${dir.step === n - 1 ? "disabled" : ""}>Next ›</button></div>`;
  }
  const ground = arriving
    ? `<div class="ar-pin">🏁<span>You've arrived</span></div>`
    : `<div class="ar-ground"><div class="ar-track" style="--turn:${GROUND[s.kind] ?? 0}deg">
         <i></i><i></i><i></i><i></i></div></div>`;
  return `<div class="ar-view">
    <div class="ar-cam" id="arSlot">${fallback}</div>
    <div class="ar-top"><span class="ar-turn">${ARROW[s.kind] || "↑"}</span>
      <span><b>${esc(s.text)}</b>${s.metres ? `<br><span class="ar-dist">${Math.round(s.metres)} m</span>` : ""}</span></div>
    ${ground}
    <div class="ar-mini" style="background-image:url('${esc(site.site.map.image)}');background-position:${(s.node.x * 100).toFixed(1)}% ${(s.node.y * 100).toFixed(1)}%"><i></i></div>
    <div class="ar-cap">${camState === "live" ? "Live camera" : "Camera preview"}${ahead ? ` · next: ${esc(ahead.title)}` : ""}</div>
  </div>
  <div class="vnav ar-nav"><button class="ghost" id="stepPrev" ${dir.step === 0 ? "disabled" : ""}>‹ Back</button>
    <span class="small muted">Step ${dir.step + 1} of ${n}</span>
    <button class="gold" id="stepNext" ${dir.step === n - 1 ? "disabled" : ""}>Next ›</button></div>
  ${s.passes ? `<p class="small">You'll pass the <b>${esc(s.passes.title)}</b> on the way.</p>` : ""}`;
}

// Optional recorded AR navigation clip: drop it in web/shared/video/ar_navigation.mp4 and the AR guide uses it
const NAV_VIDEO = "/static/shared/video/ar_navigation.mp4";
let navVideo = false;
async function checkNavVideo() {
  try {
    const r = await fetch(NAV_VIDEO, { method: "HEAD", cache: "no-store" });
    navVideo = r.ok;
    // if the clip is swapped for a new one, load the new file instead of a copy the phone remembered
    const version = (r.headers.get("etag") || r.headers.get("last-modified") || "").replace(/\W/g, "");
    if (navVideo && version && !navClip.src.includes(version)) navClip.src = `${NAV_VIDEO}?v=${version}`;
  } catch { /* keep last answer */ }
  return navVideo;
}
// one player for the clip, moved into place after each redraw, so it keeps playing instead of restarting
const navClip = Object.assign(document.createElement("video"),
  { autoplay: true, muted: true, loop: true, playsInline: true, preload: "metadata" });
checkNavVideo();
function syncNavClip() {
  const slot = document.getElementById("navSlot");
  if (!slot) { if (navClip.isConnected) { navClip.pause(); navClip.remove(); } return; }
  if (navClip.parentElement !== slot) { slot.prepend(navClip); navClip.play().catch(() => {}); }
}

// The camera feed lives in one <video> that is moved into the AR view after each redraw, so it never restarts
let camState = "off";         // off | starting | live | denied
const camVideo = Object.assign(document.createElement("video"), { autoplay: true, muted: true, playsInline: true });
camVideo.className = "ar-live";
async function syncCamera() {
  const slot = navVideo ? null : document.getElementById("arSlot");
  if (!slot) { if (camVideo.srcObject && currentTab() !== "map") stopCamera(); return; }
  if (camState === "off" && window.isSecureContext && navigator.mediaDevices?.getUserMedia) {
    camState = "starting";
    try {
      camVideo.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      camState = "live";
      render();
    } catch { camState = "denied"; }
  }
  if (camState === "live" && camVideo.parentElement !== slot) {
    slot.prepend(camVideo);
    camVideo.play().catch(() => {});
  }
}
function stopCamera() {
  camVideo.srcObject?.getTracks().forEach((t) => t.stop());
  camVideo.srcObject = null;
  camVideo.remove();
  camState = "off";
}

// ------------------------------------------------------------------ pieces shared by several screens
const PASS_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
  stroke-linejoin="round" aria-hidden="true"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>`;

// where the visitor is in their visit: no pass yet, pass not used, inside, left
function visitState() {
  const t = store.get("ticket");
  if (!t) return "none";
  const s = t.status || "valid";
  return s === "valid" ? "pass" : s === "inside" ? "inside" : "left";
}

// every area and how busy it is, in one line (names, never zone letters)
function crowdLine(cls = "crowd-line") {
  if (!crowd?.zones?.length) return "";
  return `<div class="${cls}">${crowd.zones.map((z) => `<span><b>${esc(zoneName(z.id))}</b>
    <span class="lvl ${z.level}">${LEVEL_WORD[z.level]}</span></span>`).join("")}</div>`;
}
const holdNote = () => (crowd?.entry_on_hold
  ? `<div class="card" style="border-color:var(--amber)"><b>Entry is paused for a few minutes</b> to keep everyone comfortable.</div>` : "");

// the site's buildings (or monuments), each with a one-tap route
function buildingList() {
  return `<div class="list">${site.monuments.map((m) => {
    const lv = levelOf(m.zone_id);
    return `<div class="bld"><a href="#/monument/${m.id}"><img src="${esc(m.image)}" alt=""><span><b>${esc(m.title)}</b><br>
        <span class="small muted">${esc(zoneName(m.zone_id))}</span>${lv ? `<span class="small"> · </span><span class="lvl ${lv}">${LEVEL_WORD[lv]}</span>` : ""}</span></a>
      <button class="ghost go-btn" data-route="${m.id}">Take me there</button></div>`;
  }).join("")}</div>`;
}

function crowdCard() {
  if (!crowd?.zones?.length) return "";
  return `<div class="sec"><h3>Crowd now</h3><a href="#/map">See on map</a></div>
    ${holdNote()}
    <div class="card">${crowdLine()}
      <p class="small muted" style="margin:10px 0 0">Estimates from visitors who share their location. Updated ${esc((crowd.time || "").slice(11, 16))}.</p></div>`;
}

const hasExplore = () => !!((explore && feature("explore")) || site?.site?.features?.ar_demo === true || feature("ar") || site?.places?.length);

// small picture cards on Home that lead to the Explore tab
function extrasCards() {
  const items = [];
  if (site.site.features?.ar_demo === true) {
    items.push(`<a class="extra" href="#/explore"><img src="${AR_DEMO_POSTER}" alt="">
      <span><b>AR demo</b><small>See a ruined fort rebuilt</small></span></a>`);
  }
  if (feature("ar")) {
    items.push(`<a class="extra" href="#/ar"><img src="${esc(monument("M05")?.image || site.site.map.image)}" alt="">
      <span><b>AR / XR</b><small>See the fort restored</small></span></a>`);
  }
  if (explore && feature("explore")) {
    items.push(`<a class="extra" href="#/explore/around"><img src="${esc(explore.odop?.image || "")}" alt="">
      <span><b>Around ${esc(explore.district)}</b><small>Crafts, food and sights</small></span></a>`);
  }
  if (site.places.length) {
    items.push(`<a class="extra" href="#/places"><img src="${esc(site.site.map.image)}" alt="">
      <span><b>Nearby Places</b><small>Food, stay, transport</small></span></a>`);
  }
  if (!items.length) return "";
  return `<div class="sec"><h3>Explore</h3><a href="#/explore">See all</a></div><div class="extras">${items.join("")}</div>`;
}

const screens = {
  // Home puts first whatever the visitor needs at this point of their visit
  home() {
    const w = words();
    const state = visitState();
    const heroImg = site.monuments[0]?.image || site.site.map.image;
    const hero = `<div class="hero"><img src="${esc(heroImg)}" alt="">
        <div class="cap"><b>Welcome to ${esc(siteName())}</b><span class="small">Open ${esc(site.site.opening_hours)}</span></div></div>`;
    const where = `<div class="sec"><h3>${state === "inside" ? "Where to?" : esc(w.inside_heading)}</h3><a href="#/map">Open map</a></div>${buildingList()}`;
    if (state === "none") {
      return `${hero}
        <div class="now"><b class="big">Get your pass</b>
          <p>One tap, no sign-up. You'll show it at the gate.</p>
          <button class="gold" id="getTicket">Get my pass</button></div>
        ${crowdCard()}${where}${extrasCards()}`;
    }
    if (state === "pass") {
      return `${hero}
        <div class="now"><b class="big">Your pass is ready</b>
          <p>${esc(w.at_gate)}.</p>
          <a class="btn gold" href="#/ticket">Show my pass</a></div>
        ${crowdCard()}${where}${extrasCards()}`;
    }
    if (state === "inside") {
      return `${where}${crowdCard()}
        <div class="sec"><h3>My pass</h3></div>
        <a class="card pass-mini" href="#/ticket"><span class="pi">${PASS_ICON}</span>
          <span class="t"><b>Checked in</b><br><span class="small muted">Show it again at the gate when you leave.</span></span><span aria-hidden="true">›</span></a>
        ${extrasCards()}`;
    }
    const around = explore && feature("explore");      // left the site
    return `<div class="now"><b class="big">Thanks for visiting</b>
        <p>${around ? `Have some time? Here are places worth a visit around ${esc(explore.district)}.` : `We hope you enjoyed ${esc(siteName())}.`}</p>
        ${around ? `<a class="btn gold" href="#/explore/around">Around ${esc(explore.district)}</a>` : ""}</div>
      ${extrasCards()}${where}`;
  },

  ticket() {
    const t = store.get("ticket");
    if (!t) {
      return `<h2>My pass</h2>
        <div class="card"><p>Your pass for today. It's saved on this phone, so it works at the gate even without signal.</p>
        <button class="gold block" id="getTicket">Get my pass</button>
        <p class="small muted">Bought a ticket at the counter? Staff can link it to this phone.</p></div>`;
    }
    const status = t.status || "valid";
    const word = { valid: "Ready for the gate", inside: "Checked in", exited: "Visit finished" }[status] || status;
    const how = status === "valid" ? `${esc(words().at_gate)} with your screen brightness up.`
      : status === "inside" ? "Show it again at the gate when you leave." : "Thanks for visiting.";
    return `<h2>My pass</h2>
      <div class="ticket">
        <div class="qr">${store.get("qrsvg") || `<img src="/api/tickets/${esc(t.id)}/qr.svg" alt="Pass QR code">`}</div>
        <p><span class="status ${status}">${esc(word)}</span></p>
        <p class="tid"><span class="small muted">Pass number</span><br><b>${esc(t.id)}</b> · ${esc(t.visit_date)}</p>
        <p class="small muted">${how}<br>If the scanner can't read it, staff can type the pass number.</p>
      </div>`;
  },

  map() {
    const m = site.site.map;
    const W = 1000, H = Math.round(1000 * m.height / m.width);
    const here = store.get("here");
    const all = places(site);
    const fromPlace = dir.from === "here" ? null : all.find((p) => p.key === dir.from) || all[0];
    const toPlace = all.find((p) => p.key === dir.to);
    const levels = Object.fromEntries((crowd?.zones || []).map((z) => [z.id, z.level]));
    const r = toPlace ? planRoute(site, fromPlace || all[0], toPlace,
      { levels, avoid: dir.avoid, fromPoint: dir.from === "here" && here ? here : null, oneWay: crowd?.one_way || [] }) : null;
    if (r) dir.step = Math.min(dir.step, r.steps.length - 1);
    lastRoute = r;
    const opt = (p, sel) => `<option value="${esc(p.key)}" ${p.key === sel ? "selected" : ""}>${esc(p.label)}</option>`;
    const GROUP = { Gates: "Gates", Monuments: words().pois, Facilities: "Facilities", Zones: "Areas" };
    const grouped = (sel) => ["Monuments", "Gates", "Facilities", "Zones"].map((g) => {
      const items = all.filter((p) => p.group === g);
      return items.length ? `<optgroup label="${esc(GROUP[g])}">${items.map((p) => opt(p, sel)).join("")}</optgroup>` : "";
    }).join("");
    const routeSvg = r ? routeLayer(r, W, H) : "";
    const zonePolys = site.zones.map((z) => {
      const lv = levelOf(z.id) || "green";
      const col = { green: "#3baa6a", amber: "#e8a93a", red: "#d9534f" }[lv];
      return `<polygon class="zone-poly" points="${z.polygon.map(([x, y]) => `${x * W},${y * H}`).join(" ")}"
        fill="${col}22" stroke="${col}"/>`;
    }).join("");
    const mons = site.monuments.map((mo, i) => `
      <a href="#/monument/${mo.id}" class="mk"><g transform="translate(${mo.x * W},${mo.y * H})">
        <circle r="26" fill="#14213d"/><text text-anchor="middle" dy="8">${i + 1}</text></g></a>`).join("");
    const facilities = site.places.filter((p) => p.inside_site && p.x != null).map((p) => `
      <g class="mk" transform="translate(${p.x * W},${p.y * H})"><circle r="16" fill="#2ba8b5"/>
        <text text-anchor="middle" dy="7" style="font-size:18px">i</text></g>`).join("");
    const accR = here?.acc && site.paths ? Math.max(40, W * here.acc / site.paths.metres_per_map_width) : 40;
    const oneWaySvg = (crowd?.one_way || []).map((o) => {
      const a = site.paths.nodes[o.from], b = site.paths.nodes[o.to];
      if (!a || !b) return "";
      const ang = Math.atan2((b.y - a.y) * H, (b.x - a.x) * W) * 180 / Math.PI;
      const mx = (a.x + b.x) / 2 * W, my = (a.y + b.y) / 2 * H;
      return `<line x1="${a.x * W}" y1="${a.y * H}" x2="${b.x * W}" y2="${b.y * H}" stroke="#7c3aed" stroke-width="6"
          stroke-dasharray="14 10" vector-effect="non-scaling-stroke" opacity=".85"/>
        <g transform="translate(${mx},${my}) rotate(${ang.toFixed(1)})"><circle r="22" fill="#7c3aed"/>
          <path d="M-9,-8 L9,0 L-9,8 Z" fill="#fff"/></g>`;
    }).join("");
    const me = here ? `<g transform="translate(${here.x * W},${here.y * H})"><circle r="${accR.toFixed(0)}" fill="#2ba8b533" stroke="#2ba8b5" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
        <circle r="17" fill="#2ba8b5" stroke="#fff" stroke-width="3" vector-effect="non-scaling-stroke"/></g>` : "";
    const crowded = r ? r.crowdedZones.map(zoneName).join(", ") : "";
    return `<h2>Map</h2>
      ${holdNote()}
      <div class="card dir-card">
        <label class="dir-to">Where to?<select id="dirTo"><option value="">Choose a place…</option>${grouped(dir.to)}</select></label>
        <label class="dir-from">Starting from<select id="dirFrom">
          ${here ? `<option value="here" ${dir.from === "here" ? "selected" : ""}>📍 My position</option>` : ""}
          ${grouped(dir.from)}</select></label>
        <label class="avoid"><input type="checkbox" id="dirAvoid" ${dir.avoid ? "checked" : ""}> Avoid crowded areas</label>
        ${r ? `<div class="seg"><button class="${dir.mode === "overview" ? "on" : ""}" data-mode="overview">Route on map</button>
          <button class="${dir.mode === "ar" ? "on" : ""}" data-mode="ar">Camera guide</button></div>` : ""}
      </div>
      ${r ? `<div class="route-sum"><b>${r.minutes} min walk</b> · about ${r.metres} m · ${r.steps.length} steps
        ${crowded ? `<br><span class="warn-txt">Goes through ${esc(crowded)}, which is crowded. Tick “Avoid crowded areas” for a quieter way.</span>` : ""}
        <button class="link" id="clearRoute">Clear</button></div>` : ""}
      ${(crowd?.one_way || []).length ? `<div class="card oneway-note">↻ <b>One-way walking</b> is in place: ${crowd.one_way.map((o) =>
        `${esc(o.from_name)} → ${esc(o.to_name)}`).join("; ")}. Directions follow it.</div>` : ""}
      ${crowdLine("crowd-strip")}
      <div class="map ${picking ? "picking" : ""}" id="theMap">
        <img src="${esc(m.image)}" alt="Map of ${esc(siteName())}">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${zonePolys}${oneWaySvg}${facilities}${routeSvg}${mons}${me}</svg>
      </div>
      <div class="legend"><span><i style="background:#14213d"></i>${esc(words().pois)}</span>
        ${facilities ? `<span><i style="background:#2ba8b5"></i>Facilities</span>` : ""}
        <span><i style="background:#3baa6a"></i>Quiet</span><span><i style="background:#e8a93a"></i>Busy</span>
        <span><i style="background:#d9534f"></i>Crowded</span></div>
      ${r && dir.mode === "ar" ? arStep(r) : ""}
      ${r && dir.mode === "overview" ? `<ol class="steps">${r.steps.map((s, i) => `
        <li><span class="sn">${i + 1}</span><span>${esc(s.text)}${s.metres ? ` <span class="muted">· ${Math.round(s.metres)} m</span>` : ""}</span></li>`).join("")}</ol>` : ""}
      <div class="map-tools">
        <button class="${picking ? "gold" : "ghost"}" id="imHere">${picking ? "Tap where you are…" : "📍 I'm here"}</button>
      </div>`;
  },

  monument(id) {
    const m = monument(id);
    if (!m) return `<h2>Not found</h2><p>That ${esc(words().poi)} isn't in this guide.</p>`;
    const lv = levelOf(m.zone_id);
    const note = plaqueNote && plaqueNote.id === m.id
      ? `<div class="plaque-note">📍 <span><b>You're at the ${esc(m.title)}</b><br>${esc(plaqueNote.text)}</span></div>` : "";
    return `${note}
      <img class="mon-img" src="${esc(m.image)}" alt="${esc(m.title)}">
      <h2 style="margin-top:14px">${esc(m.title)}</h2>
      <div class="chips"><span class="chip">${esc(zoneName(m.zone_id))}</span>
        ${lv ? `<span class="chip lvl ${lv}">${LEVEL_WORD[lv]} now</span>` : ""}</div>
      <p class="muted">${esc(m.summary)}</p>
      <div class="audio"><button class="gold" data-route="${m.id}">Take me there</button>
        <button class="ghost" id="listen">▶ Listen</button></div>
      <p class="story">${esc(m.story)}</p>`;
  },

  // the old Crowd tab now lives on the map (colours, one-line summary) and on Home
  crowd() { return screens.map(); },

  explore() {
    const ar = feature("ar") ? `<div class="sec"><h3>AR / XR</h3></div>
      <a class="card pass-mini" href="#/ar"><span class="pi">✨</span><span class="t"><b>See the fort as it once was</b><br>
        <span class="small muted">Point your phone at a marked ruin</span></span><span aria-hidden="true">›</span></a>` : "";
    const near = site.places.length ? `<a class="card pass-mini" href="#/places"><span class="pi">🍴</span><span class="t"><b>Nearby Places</b><br>
        <span class="small muted">Food, stay, transport</span></span><span aria-hidden="true">›</span></a>` : "";
    return `<h2>Explore</h2>${arDemoCard()}${ar}${near}${exploreSection()}`;
  },

  places(cat) {
    const today = new Date();
    const list = site.places.filter((p) => !cat || p.category === cat);
    return `<h2>Nearby Places</h2>
      <div class="chips"><a class="chip ${!cat ? "on" : ""}" href="#/places">All</a>
        ${Object.entries(CATS).map(([k, v]) => `<a class="chip ${cat === k ? "on" : ""}" href="#/places/${k}">${ICONS[k]} ${v}</a>`).join("")}</div>
      ${list.map((p) => {
        const days = Math.floor((today - new Date(p.last_updated)) / 86400000);
        return `<div class="place"><div class="top"><b>${ICONS[p.category]} ${esc(p.name)}</b>
            <span class="small muted">${esc(CATS[p.category])}</span></div>
          <div class="small">${esc(p.description)}</div>
          <div class="meta"><span>Price</span><span>${esc(p.price)}</span><span>Hours</span><span>${esc(p.hours)}</span>
            <span>Where</span><span>${esc(p.location)}</span>
            <span>Updated</span><span class="${days > 30 ? "stale" : ""}">${esc(p.last_updated)}${days > 30 ? " · may be out of date" : ""}</span></div>
        </div>`;
      }).join("")}`;
  },

  ardemo() { return screens.explore(); },

  ar() {
    if (!feature("ar")) return screens.home();
    if (IN_APP) {                 // the app: live AR on the site card instead of the video
      return `<h2>AR / XR</h2>
        <div class="card"><b>See the fort as it once was</b>
          <p class="muted">Point the camera at the site card and watch the ruin rebuild, piece by piece, right on top of it.</p>
          <a class="ar-go" href="${APP_AR}card.html">🏛 Start AR restoration</a>
          <p class="small muted" style="margin-top:8px">Hold the whole card in view, then press Restore.</p></div>`;
    }
    // a short clip of the AR reconstruction (no sound), playing on a loop
    return `<h2>AR / XR</h2>
      <video class="ar-video" src="/static/shared/video/ar_reconstruction.mp4" autoplay muted loop playsinline
        preload="auto" poster="${esc(monument("M05").image)}"></video>
      <div class="card" style="margin-top:12px"><b>See the fort as it once was</b>
        <p class="muted">Point your phone at a marked ruin and the app shows it fully restored, right where it stood.</p></div>
      <p class="app-note">📲 For the full experience, download the Plinkmind app.</p>`;
  },

  gps() {
    if (!gpsPossible()) return `<h2>Location test</h2><p class="muted">This map isn't pinned to GPS yet, or this phone has no GPS.</p>`;
    const m = site.site.map;
    const W = 1000, H = Math.round(1000 * m.height / m.width);
    const on = !!store.get("locOptIn", false);
    const sh = gps.shown, last = gps.last;
    const perM = W / (site.paths?.metres_per_map_width || 100);
    const zones = site.zones.map((z) => `<polygon points="${z.polygon.map(([x, y]) => `${x * W},${y * H}`).join(" ")}"
        fill="#14213d14" stroke="#14213d88" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join("");
    const rawDot = last && last.inMap ? `<g transform="translate(${last.x * W},${last.y * H})">
        <circle r="${Math.max(10, last.acc * perM).toFixed(0)}" fill="#e8a93a22" stroke="#e8a93a" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
        <circle r="9" fill="#e8a93a"/></g>` : "";
    const dot = sh ? `<g transform="translate(${sh.x * W},${sh.y * H})"><circle r="17" fill="#2ba8b5" stroke="#fff" stroke-width="3"
        vector-effect="non-scaling-stroke"/></g>` : "";
    return `<h2>Location test</h2>
      <p class="small muted">Walk around holding the phone. The <b style="color:#2ba8b5">blue dot</b> is where the app places you
        (smoothed); the <b style="color:#c98a1c">orange dot and circle</b> are the raw GPS reading and how vague it is.</p>
      ${on ? "" : `<div class="card" style="border-color:var(--amber)">Location sharing is off. Switch it on in <a href="#/me">Me</a> to test.</div>`}
      <div class="card"><b>${esc(GPS_WORDS[gps.status] || gps.status)}</b>
        ${sh ? `<br>You're in <b>${sh.zone ? `Zone ${esc(sh.zone)} · ${esc(zoneName(sh.zone))}` : "a walkway"}</b>${sh.waiting ? " <span class=\"muted\">(checking the next reading before moving you)</span>" : ""}` : ""}
        ${last ? `<br><span class="small muted">Last reading ${esc(last.at)} · accurate to about <b>${last.acc} m</b> ·
          ${last.lat.toFixed(6)}, ${last.lon.toFixed(6)}</span>` : ""}</div>
      <div class="map"><img src="${esc(m.image)}" alt="Map of ${esc(siteName())}">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${zones}${rawDot}${dot}</svg></div>
      ${gps.log.length ? `<table class="gps-log"><tr><th>Time</th><th>Accuracy</th><th>Zone</th><th></th></tr>
        ${gps.log.map((r) => `<tr><td>${esc(r.at)}</td><td>${r.acc} m</td><td>${r.inMap ? esc(r.zone || "walkway") : "off map"}</td>
          <td class="muted">${r.used ? "used" : "skipped"}</td></tr>`).join("")}</table>` : ""}`;
  },

  me() {
    const opt = !!store.get("locOptIn", false);
    return `<h2>Me &amp; my data</h2>
      <div class="card"><div class="switch"><span><b>Share my location anonymously</b><br>
        <span class="small muted">Helps everyone avoid crowds. Only a rough position on the ${esc(words().place.replace(/^the /, ""))} map is sent, never your name or number.</span></span>
        <input type="checkbox" id="locToggle" ${opt ? "checked" : ""} aria-label="Share my location anonymously"></div>
</div>
      <div class="card"><b>What this app stores</b>
        <ul class="small"><li>A random ID made on this phone: <code>${esc(visitorId())}</code></li>
          <li>Your ticket for today</li><li>Your map position, only if sharing is on (deleted after 30 minutes)</li></ul>
        <p class="small muted">No name, phone number, email or photos. No cameras watch visitors.</p></div>
      <div class="card"><b>Delete my data</b><p class="small muted">Removes your ID, your position history and the link to
        your ticket from the site server, and clears this phone. It can't be undone.</p>
        <button class="ghost block" id="deleteData">Delete my data</button></div>
      <p class="powered">Powered by <b>Plinkmind Audience Flow</b></p>`;
  },

  welcome() {
    const hi = language() === "hi";
    return `<div class="welcome"><img class="icon" src="icon.svg" alt="">
      <h2>Welcome to ${esc(siteName())}</h2>
      <div class="lang-pick" role="group" aria-label="Language"><button data-lang="en" lang="en" class="${hi ? "" : "on"}"
        aria-pressed="${!hi}">English</button><button data-lang="hi" lang="hi" class="${hi ? "on" : ""}" aria-pressed="${hi}">हिंदी</button></div>
      <p>${esc(words().welcome_line)}</p>
      <div class="note">🔒 No sign-up. We never ask your name.</div>
      <div class="card" style="margin-top:14px;text-align:left"><div class="switch"><span><b>Share my location anonymously</b><br>
        <span class="small muted">Helps us guide visitors away from crowded areas. You can change this any time.</span></span>
        <input type="checkbox" id="welcomeLoc" checked aria-label="Share my location anonymously"></div></div>
      <button class="gold block" id="startVisit">Get my pass</button>
      <p class="powered">Powered by <b>Plinkmind Audience Flow</b></p></div>`;
  },
};

function paint(html) {
  if (view._html === html) return;                                    // untouched if nothing changed
  // Keep map pictures that are already on screen. Without this, every GPS reading or crowd update rebuilt the map
  // <img>, and the (large) aerial photo flashed and often never finished loading before the next rebuild.
  const KEEP = ".map img, video[data-keep]";
  const keep = new Map([...view.querySelectorAll(KEEP)].map((im) => [im.getAttribute("src"), im]));
  view.innerHTML = html;
  view._html = html;
  for (const im of view.querySelectorAll(KEEP)) {
    const old = keep.get(im.getAttribute("src"));
    if (old) { im.replaceWith(old); keep.delete(im.getAttribute("src")); }
  }
  if (language() === "hi") translateTree(view);
}

// header language button: English <-> Hindi
function applyLanguage() {
  const b = $("#langBtn");
  if (b) { b.textContent = language() === "hi" ? "English" : "हिंदी"; b.lang = language() === "hi" ? "en" : "hi"; }
  translateTree($(".tabs"));
  setOnline(online);                                    // rewrites the header pill in the current language
  translateTree($("#advice"));
}
document.addEventListener("click", (e) => {
  const pick = e.target.closest("[data-lang]");
  if (!e.target.closest("#langBtn") && !pick) return;
  setLanguage(pick ? pick.dataset.lang : language() === "hi" ? "en" : "hi");
  store.set("lang", language());
  view._html = null;                                  // redraw the screen in the new language
  render();
  applyLanguage();
});

function nameThePage() {
  if (!site) return;
  document.title = `${site.site.name} · Audience Flow`;
  const t = document.querySelector(".app-top .title");
  if (t) t.textContent = site.site.name;
}

function render() {
  nameThePage();
  if (!site) { paint(`<div class="card">Connect to the site Wi-Fi to load the guide.</div>`); return; }
  const em = emergencyCard();
  const welcomed = !!store.get("welcomed");
  document.body.classList.toggle("welcoming", !welcomed);
  if (!welcomed) { paint(em + screens.welcome()); return; }
  const [, tab = "", arg] = location.hash.split("/");
  const fn = screens[tab || "home"] || screens.home;
  paint(em + fn(arg));
  syncCamera();
  syncNavClip();
  const TAB_OF = { crowd: "map", monument: "map", ardemo: "explore", ar: "explore", places: "explore" };
  const active = TAB_OF[tab] || tab || "home";
  const ex = $('.tabs a[data-tab="explore"]');
  if (ex) ex.hidden = !hasExplore();
  document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === active));
  $(".me-btn")?.classList.toggle("on", active === "me" || active === "gps");
}

// ------------------------------------------------------------------ emergency
function exitGates() {
  return site.gates.filter((g) => g.node && (g.directions || []).includes("exit"));
}

function emergencyCard() {
  const em = crowd?.emergency;
  if (!em) return "";
  const onMap = currentTab() === "map" && dir.to?.startsWith("gate:");
  const exits = exitGates();
  return `<div class="em-card" role="alert">
      <div class="em-head">🚨 Emergency: please leave now</div>
      <p>${esc(em.message)}</p>
      ${exits.length ? `<p class="small">Exit${exits.length > 1 ? "s" : ""}: <b>${exits.map((g) => esc(g.name)).join(", ")}</b>. Don't run; help others if you can.</p>` : ""}
      ${onMap ? "" : `<button class="em-go" id="wayOut">Show me the way out</button>`}
    </div>`;
}

// the exit with the shortest walk from where this phone is (or the first exit if we don't know)
function showWayOut() {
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
  dir.to = "gate:" + best.id; dir.avoid = false; dir.mode = "overview"; dir.step = 0;
  if (currentTab() === "map") render(); else location.hash = "#/map";
}

// ------------------------------------------------------------------ actions
async function getTicket() {
  try {
    await registerVisitor();
    const t = await api("/api/tickets", { method: "POST", body: { visitor_id: visitorId() } });
    store.set("ticket", t);
    await saveQr(t.id);
    render();
  } catch { toast("Couldn't reach the server. Check your connection and try again."); }
}

async function saveQr(id) {
  try { store.set("qrsvg", await (await fetch(`/api/tickets/${id}/qr.svg`)).text()); } catch { /* shown live instead */ }
}

async function refreshTicket() {
  const t = store.get("ticket");
  if (!t) {                                            // maybe the app was reinstalled: recover today's ticket
    try { const r = await api(`/api/visitors/${visitorId()}/ticket`); store.set("ticket", r); await saveQr(r.id); } catch { /* none */ }
    return;
  }
  if (t.visit_date < new Date().toLocaleDateString("en-CA")      // yesterday's ticket (local date as YYYY-MM-DD)
      || (t.qr || "").startsWith("HF1.")) {                       // old long format: get a new, easier-to-scan one
    store.del("ticket"); store.del("qrsvg");
    if (currentTab() === "ticket") render();
    return;
  }
  try {
    const r = await api(`/api/tickets/${t.id}`);
    if (r.status !== t.status) {
      store.set("ticket", { ...t, status: r.status });
      if (r.status === "inside" && t.status === "valid") { arrived(); return; }       // just scanned in at the gate
      if (r.status === "exited" && t.status !== "exited") { leftSite(t.id); return; } // just scanned out
      if (currentTab() === "ticket") render();
    }
  } catch { /* offline */ }
}

// ------------------------------------------------------------------ AR demo on Home (sites that switch it on)
const AR_DEMO_VIDEO = "/static/shared/video/ar_restoration_jaipur.mp4";
const AR_DEMO_POSTER = "/static/shared/video/ar_restoration_jaipur.jpg";
const MODEL_URL = "/static/shared/models/castle_chinchilla.glb";
function arDemoCard() {
  if (site?.site?.features?.ar_demo !== true) return "";
  const base = IN_APP ? APP_AR : "/visitor/ar/";
  const live = `${base}demo.html?lang=${language()}`;
  const model = encodeURIComponent(new URL(MODEL_URL, location.href).href);      // public address, for Google's AR viewer
  const fort = `${base}castle.html?lang=${language()}&model=${model}`;
  return `<div class="sec" style="margin-top:4px"><h3>AR demo</h3></div>
    <div class="ar-demo">
      <video data-keep src="${AR_DEMO_VIDEO}" poster="${AR_DEMO_POSTER}" autoplay muted loop playsinline preload="metadata"
        aria-label="AR demo: a ruined fort rebuilt in augmented reality"></video>
      <div class="ar-demo-body"><b>See a ruined fort rebuilt in AR</b>
        <span class="small muted">At heritage sites, point your phone at a ruin and watch it restored on the spot.
          Try it yourself: bring a 3D fort into your room, turn it, resize it and walk around it.</span>
        <a class="btn gold" href="${fort}">🧊 Try it yourself: bring a fort into your room</a>
        <a class="btn ghost" href="${live}">📷 Watch a ruin restore on camera</a></div></div>`;
}

// ------------------------------------------------------------------ arrival: the pass was just scanned in
// Go to Home, say welcome, and for a moment suggest the nearest places from the district guide (once per ticket).
function arrived() {
  if (navigator.vibrate) navigator.vibrate(80);
  if (currentTab() === "home") render(); else location.hash = "#/home";
  toast("You're checked in. Enjoy your visit!");
}

// the pass was just scanned out: say thanks, and (once per pass) suggest places around the city
function leftSite(ticketId) {
  if (currentTab() === "home") render(); else location.hash = "#/home";
  toast("Thanks for visiting!");
  if (store.get("nearbyShownFor") === ticketId) return;
  store.set("nearbyShownFor", ticketId);
  setTimeout(showNearby, 1200);
}

function showNearby() {
  const origin = siteOrigin();
  const places = (explore && feature("explore") ? explore.listings : []).filter((l) => l.lat != null);
  if (!origin || !places.length) return;
  const near = places.map((l) => ({ l, km: kmBetween(origin, l) })).sort((a, b) => a.km - b.km).slice(0, 3);
  document.getElementById("nearbySheet")?.remove();
  const el = document.createElement("div");
  el.id = "nearbySheet";
  el.className = "nearby-sheet";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", `Around ${explore.district}: close by`);
  el.innerHTML = `<div class="grip" aria-hidden="true"></div>
    <div class="nearby-head"><b>Around ${esc(explore.district)}: close by</b><button class="nearby-x" aria-label="Close">✕</button></div>
    ${near.map(({ l, km }) => `<a class="nearby-item" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.maps || l.name)}"
        target="_blank" rel="noopener"><span class="licon">${LISTING_ICON[l.category] || "📍"}</span>
        <span><b>${esc(l.name)}</b><br><span class="small muted">≈ ${km < 1 ? "under 1" : km.toFixed(km < 10 ? 1 : 0)} km</span>
        <span class="small muted"> · ${esc(l.craft)}</span></span><span class="go">↗</span></a>`).join("")}
    <button class="ghost block nearby-all">See all places</button>`;
  document.body.appendChild(el);
  if (language() === "hi") translateTree(el);
  requestAnimationFrame(() => el.classList.add("open"));
  const close = () => { el.classList.remove("open"); setTimeout(() => el.remove(), 350); clearTimeout(timer); };
  let timer = setTimeout(close, 12000);
  el.addEventListener("pointerdown", () => { clearTimeout(timer); timer = setTimeout(close, 12000); });  // touching it keeps it up
  el.querySelector(".nearby-x").onclick = close;
  el.querySelector(".nearby-all").onclick = () => {
    close();
    guide.near = true; guide.origin = origin;
    if (location.hash !== "#/explore/around") location.hash = "#/explore/around";
    else { render(); document.getElementById("exploreTop")?.scrollIntoView({ behavior: "smooth" }); }
  };
  // swipe down to put it away
  let y0 = null;
  el.addEventListener("touchstart", (e) => { y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    if (y0 == null) return;
    const dy = e.touches[0].clientY - y0;
    if (dy > 0) el.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  el.addEventListener("touchend", (e) => {
    const dy = (e.changedTouches[0]?.clientY ?? y0) - y0;
    el.style.transform = "";
    y0 = null;
    if (dy > 60) close();
  });
}

// Once the ticket is scanned in, the site server walks this visitor around (no real GPS yet); show that position on the map.
let walkTick = 0;
async function followMyWalk() {
  const t = store.get("ticket");
  if (!t || !site) return;
  if (++walkTick % 3 === 0 && currentTab() !== "ticket") await refreshTicket();   // notice entry/exit scans
  if (store.get("ticket")?.status !== "inside") return;
  try {
    const p = await api(`/api/visitors/${visitorId()}/position`);
    store.set("here", { x: p.x, y: p.y, sim: true, at: Date.now() });
    if (dir.from !== "here" && !dir.to) dir.from = "here";
    if (currentTab() === "map" && !picking) render();
  } catch { /* not walking yet */ }
}

function listen(m) {
  if (!("speechSynthesis" in window)) { toast("Audio isn't available on this phone."); return; }
  speechSynthesis.cancel();
  const hi = language() === "hi";
  const u = new SpeechSynthesisUtterance(hi ? `${tr(m.title)}। ${tr(m.story)}` : `${m.title}. ${m.story}`);
  u.lang = hi ? "hi-IN" : "en-IN"; u.rate = 0.95;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(hi ? "hi" : "en-in"));
  if (voice) u.voice = voice;
  else if (hi) toast("Hindi voice isn't installed on this phone, so it may read in another voice.");
  speechSynthesis.speak(u);
}

function setDestination(key) {
  dir.to = key; dir.step = 0;
  if (store.get("here")) dir.from = "here";
  if (currentTab() === "map") render(); else location.hash = "#/map";
}

function zoneCentre(id) {
  const z = site.zones.find((x) => x.id === id);
  if (z.label) return { x: z.label[0], y: z.label[1], label: `Zone ${z.id} · ${z.name}` };
  return { x: z.polygon.reduce((s, p) => s + p[0], 0) / z.polygon.length,
           y: z.polygon.reduce((s, p) => s + p[1], 0) / z.polygon.length, label: `Zone ${z.id} · ${z.name}` };
}

document.addEventListener("click", async (e) => {
  const el = e.target.closest("button, a, #theMap");
  if (!el) return;
  if (el.id === "startVisit") {
    store.set("locOptIn", $("#welcomeLoc").checked);
    store.set("welcomed", true);
    await registerVisitor();
    startGps();
    if (new URLSearchParams(location.search).get("plaque")) { handlePlaque(); render(); return; }
    location.hash = "#/ticket";                 // the pass comes first
    render();
    if (!store.get("ticket")) getTicket();
  } else if (el.id === "getTicket") getTicket();
  else if (el.id === "deleteData") {
    if (!confirm("Delete your data? Your ticket stops being linked to this phone. This can't be undone.")) return;
    try { await api(`/api/visitors/${visitorId()}`, { method: "DELETE" }); }
    catch (err) { if (err.status !== 404) { toast("Couldn't reach the server. Check your connection and try again."); return; } }
    ["vid", "ticket", "qrsvg", "here", "locOptIn", "welcomed"].forEach((k) => store.del(k));
    toast("Your data has been deleted.");
    setTimeout(() => { location.hash = "#/ticket"; location.reload(); }, 1200);
  }
  else if (el.id === "listen") listen(monument(location.hash.split("/")[2]));
  else if (el.id === "imHere") { picking = !picking; render(); }
  else if (el.id === "wayOut") showWayOut();
  else if (el.dataset.guide === "must") { guide.must = !guide.must; render(); }
  else if (el.dataset.guide === "near") {
    guide.near = !guide.near;
    if (guide.near && !guide.origin) { guide.origin = siteOrigin(); render(); guide.origin = (await findOrigin()) || guide.origin; }
    render();
  }
  else if (el.dataset.craft) {
    craftKind = el.dataset.craft;
    const y = document.getElementById("exploreTop")?.getBoundingClientRect().top;
    render();
    const top = document.getElementById("exploreTop");
    if (top && y != null) window.scrollBy(0, top.getBoundingClientRect().top - y);
  }
  else if (el.id === "clearRoute") { dir.to = null; dir.step = 0; render(); }
  else if (el.dataset.mode === "ar" && lastRoute) {
    try { sessionStorage.setItem("dir", JSON.stringify({ ...dir, mode: "overview", step: 0 })); } catch { /* fine */ }
    location.href = liveGuideUrl(lastRoute);
  }
  else if (el.dataset.mode) {
    dir.mode = el.dataset.mode; dir.step = 0;
    if (dir.mode !== "ar") stopCamera();
    else if (!navVideo && await checkNavVideo()) stopCamera();      // a clip was added since the app opened
    render();
  }
  else if (el.id === "stepNext") { dir.step++; render(); }
  else if (el.id === "stepPrev") { dir.step = Math.max(0, dir.step - 1); render(); }
  else if (el.dataset.route) { setDestination("m:" + el.dataset.route); }
  else if (el.dataset.goZone) { setDestination("z:" + el.dataset.goZone); }
  else if (el.id === "theMap" && picking) {
    const box = el.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    picking = false;
    dir.from = "here";
    const zone = await sendPosition(+x.toFixed(4), +y.toFixed(4));
    render();
    toast(store.get("locOptIn", false) ? (zone ? `Got it: you're at ${zoneName(zone)}.` : "Position saved.") :
      "Position saved on your phone only (sharing is off).");
  }
});

document.addEventListener("change", async (e) => {
  if (e.target.id === "dirFrom") { dir.from = e.target.value; dir.step = 0; render(); return; }
  if (e.target.id === "dirTo") { dir.to = e.target.value || null; dir.step = 0; render(); return; }
  if (e.target.id === "dirAvoid") { dir.avoid = e.target.checked; dir.step = 0; render(); return; }
  if (e.target.id === "locToggle") {
    store.set("locOptIn", e.target.checked);
    try { await api(`/api/visitors/${visitorId()}`, { method: "PATCH", body: { location_opt_in: e.target.checked } }); }
    catch { await registerVisitor(); }
    toast(e.target.checked ? "Thanks! Your anonymous position helps manage crowds." : "Location sharing is off. Your past positions were deleted.");
    if (e.target.checked) startGps(); else { stopGps(); store.del("here"); }
    render();
  }
});

async function handlePlaque() {
  // A plaque QR opens /visitor/?plaque=M03#/monument/M03: the visitor is standing at that monument
  const id = new URLSearchParams(location.search).get("plaque");
  if (!id || !site) return;
  history.replaceState(null, "", "/visitor/" + location.hash);
  const m = monument(id);
  if (m && store.get("welcomed")) {
    const zone = await sendPosition(m.x, m.y);
    plaqueNote = { id: m.id, text: zone
      ? `Scanned from the plaque. Your position at ${zoneName(zone)} helps the site manage crowds.`
      : "Scanned from the plaque. (Location sharing is off, so your position stays on this phone.)" };
    render();
    setTimeout(() => { plaqueNote = null; }, 60000);
  }
}

window.addEventListener("hashchange", async () => {
  const [, tab] = location.hash.split("/");
  if (tab === "ticket") refreshTicket();
  render();
  window.scrollTo(0, 0);
  if (location.hash === "#/explore/around") document.getElementById("exploreTop")?.scrollIntoView();
});

// ------------------------------------------------------------------ start
(async () => {
  applyLanguage();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  render();
  await loadSite();
  render();
  if (site) {
    await registerVisitor();
    refreshTicket();
    listenCrowd();
    handlePlaque();
    startGps();
  }
  setInterval(() => { if (currentTab() === "ticket") refreshTicket(); }, 5000);
  setInterval(followMyWalk, 4000);
})();
