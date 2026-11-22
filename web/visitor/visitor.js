// DemoFort visitor app. Works on the site Wi-Fi with no internet, and keeps working if the Wi-Fi drops:
// the site content, images and the ticket are saved on the phone.
const $ = (sel, el = document) => el.querySelector(sel);
const view = $("#view");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const LEVEL_WORD = { green: "Comfortable", amber: "Busy", red: "Crowded" };
const CATS = { food: "Food", shopping: "Shopping", stay: "Stay", transport: "Transport", facilities: "Facilities" };
const ICONS = { food: "☕", shopping: "🛍", stay: "🛏", transport: "🚌", facilities: "🚻" };

// ------------------------------------------------------------------ saved on the phone
const store = {
  get(k, d = null) { try { const v = localStorage.getItem("hf." + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("hf." + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
  del(k) { try { localStorage.removeItem("hf." + k); } catch { /* ignore */ } },
};

let site = store.get("site");
let crowd = store.get("crowd");
let explore = store.get("explore");
let plaqueNote = null;         // set when the app was opened from a monument plaque QR
let online = false;
let picking = false;           // "I'm here" mode on the map
let routeTo = null;            // monument or zone to draw a line to

function setOnline(v) {
  online = v;
  const n = $("#net");
  n.className = "net " + (v ? "on" : "off");
  n.textContent = v ? "Site Wi-Fi" : "Offline: saved info";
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
    store.set("site", site);
    // warm the offline cache with every image the app may show
    const imgs = [site.site.map.image, ...site.monuments.map((m) => m.image)].filter(Boolean);
    imgs.forEach((src) => fetch(src).catch(() => {}));
  } catch { setOnline(false); }
  try { explore = await api("/api/explore"); store.set("explore", explore); } catch { /* keep saved copy */ }
}

const monument = (id) => site.monuments.find((m) => m.id === id);
const zoneName = (id) => site.zones.find((z) => z.id === id)?.name || id;
const levelOf = (zoneId) => crowd?.zones?.find((z) => z.id === zoneId)?.level;

// ------------------------------------------------------------------ live crowd info
function listenCrowd() {
  const es = new EventSource("/api/stream/visitor");
  const meaning = (c) => JSON.stringify([c?.zones?.map((z) => [z.level, z.pct]), c?.recommend, c?.entry_on_hold]);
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
    if (store.get("welcomed") && ["crowd", "home", "map"].includes(currentTab()) && !picking) render();
  });
  es.onerror = () => setOnline(false);
}

function renderAdvice() {
  const box = $("#advice");
  const rec = crowd?.recommend;
  if (!rec?.zone) { box.hidden = true; return; }
  const busy = rec.busy.length ? `Zone ${rec.busy.join(", ")} is crowded right now. ` : "";
  box.innerHTML = `<span>🧭 ${esc(busy)}<b>Visit Zone ${esc(rec.zone)} (${esc(rec.name)}) first.</b></span>
    <button class="gold" data-go-zone="${esc(rec.zone)}">Show me</button>`;
  box.hidden = false;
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

// ------------------------------------------------------------------ screens
function currentTab() { return (location.hash.split("/")[1] || "home"); }

const LISTING_ICON = { artisan: "🏺", shop: "🛍", market: "🏮" };

function exploreSection() {
  if (!explore) return "";
  const o = explore.odop;
  return `
    <h3 style="margin-top:18px">Explore ${esc(explore.district)} <span class="small muted">· before &amp; after your visit</span></h3>
    <div class="odop"><div class="odop-tag">${esc(o.scheme)}</div>
      <b>${esc(explore.district)}'s product: ${esc(o.product)}</b>
      <p class="small">${esc(o.summary)}</p></div>
    <div class="hscroll">${explore.gi_crafts.map((g) => `
      <div class="craft"><span class="gi">${esc(g.tag)}</span><b>${esc(g.name)}</b><span class="small muted">${esc(g.summary)}</span></div>`).join("")}</div>
    <h3 style="margin-top:16px">Local artisans &amp; shops worth a visit</h3>
    <div class="list">${explore.listings.map((l) => `
      <div class="row listing"><span class="licon">${LISTING_ICON[l.category] || "📍"}</span><div><b>${esc(l.name)}</b>
        <span class="small muted"> · ${esc(l.area)}</span><br><span class="small">${esc(l.summary)}</span><br>
        <span class="badge">${esc(l.craft)}</span>
        <span class="badge ${l.verified ? "ver" : "demo"}">${l.verified ? "✓ Verified" : "Demo listing · not yet verified"}</span></div></div>`).join("")}</div>`;
}

function crowdMap() {
  const m = site.site.map;
  const W = 1000, H = Math.round(1000 * m.height / m.width);
  const COL = { green: "#3baa6a", amber: "#e8a93a", red: "#d9534f" };
  const shapes = site.zones.map((z) => {
    const c = crowd?.zones?.find((x) => x.id === z.id);
    const lv = c?.level || "green";
    const cx = z.polygon.reduce((s, p) => s + p[0], 0) / z.polygon.length * W;
    const cy = z.polygon.reduce((s, p) => s + p[1], 0) / z.polygon.length * H;
    return `<polygon points="${z.polygon.map(([x, y]) => `${x * W},${y * H}`).join(" ")}" fill="${COL[lv]}66" stroke="${COL[lv]}"
        stroke-width="3" vector-effect="non-scaling-stroke"/>
      <g transform="translate(${cx},${cy})"><rect x="-95" y="-26" width="190" height="52" rx="26" fill="#14213dd9"/>
        <text text-anchor="middle" dy="9" fill="#fff" style="font-size:28px;font-weight:700">Zone ${z.id} · ${LEVEL_WORD[lv]}</text></g>`;
  }).join("");
  return `<div class="map crowd-map"><img src="${esc(m.image)}" alt="Crowd map of DemoFort">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${shapes}</svg></div>`;
}

const screens = {
  home() {
    const t = store.get("ticket");
    const hero = monument("M01");
    return `
      <div class="hero"><img src="${esc(site.site.map.image)}" alt="DemoFort from above">
        <div class="cap"><b>Welcome to DemoFort</b><span class="small">Open ${esc(site.site.opening_hours)} · works without internet</span></div></div>
      ${exploreSection()}
      <h3 style="margin-top:20px">Inside the fort</h3>
      <div class="tiles">
        <a class="tile" href="#/map"><span class="ico">🗺</span><b>Map &amp; Guide</b><small>Find monuments and facilities</small></a>
        <a class="tile" href="#/ar"><span class="ico">✨</span><b>AR / XR</b><small>See the fort restored</small></a>
        <a class="tile" href="#/ticket"><span class="ico">🎟</span><b>My Ticket</b><small>${t ? "Ready to scan" : "Get your QR ticket"}</small></a>
        <a class="tile" href="#/places"><span class="ico">🍴</span><b>Nearby Places</b><small>Food, stay, transport</small></a>
        <a class="tile wide" href="#/crowd"><span class="ico">🚦</span><span><b>Crowd Info</b><br>
          <small>${crowd ? crowd.zones.map((z) => `Zone ${z.id}: ${LEVEL_WORD[z.level]}`).join(" · ") : "Live crowd levels in each zone"}</small></span></a>
      </div>
      <h3 style="margin-top:18px">Start your visit</h3>
      <a class="row" href="#/monument/${hero.id}"><img src="${esc(hero.image)}" alt=""><div><b>${esc(hero.title)}</b><br>
        <span class="small muted">${esc(hero.summary)}</span></div></a>`;
  },

  ticket() {
    const t = store.get("ticket");
    if (!t) {
      return `<h2>My Ticket</h2>
        <div class="card"><p>Get a QR ticket for today. It is saved on this phone, so it works at the gate even if the Wi-Fi drops.</p>
        <button class="gold block" id="getTicket">Get my ticket</button>
        <p class="small muted">Demo: tickets are free. At a real site this is where you pay, or link a ticket bought at the counter.</p></div>`;
    }
    const status = t.status || "valid";
    const word = { valid: "Not used yet", inside: "Inside the fort", exited: "Visit finished" }[status] || status;
    return `<h2>My Ticket</h2>
      <div class="ticket">
        <div class="qr">${store.get("qrsvg") || `<img src="/api/tickets/${esc(t.id)}/qr.svg" alt="Ticket QR code">`}</div>
        <p><span class="status ${status}">${esc(word)}</span></p>
        <p class="tid">${esc(t.id)} · ${esc(t.visit_date)}</p>
        <p class="small muted">Show this at the Sun Gate. Turn your screen brightness up.<br>Works without internet.</p>
      </div>`;
  },

  map() {
    const m = site.site.map;
    const W = 1000, H = Math.round(1000 * m.height / m.width);
    const here = store.get("here");
    const target = routeTo;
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
    const line = here && target ? `<line x1="${here.x * W}" y1="${here.y * H}" x2="${target.x * W}" y2="${target.y * H}"
        stroke="#e0a458" stroke-width="5" stroke-dasharray="14 10" stroke-linecap="round" vector-effect="non-scaling-stroke"/>` : "";
    const me = here ? `<g transform="translate(${here.x * W},${here.y * H})"><circle r="40" fill="#2ba8b555"/>
        <circle r="17" fill="#2ba8b5" stroke="#fff" stroke-width="3" vector-effect="non-scaling-stroke"/></g>` : "";
    return `<h2>Map &amp; Guide</h2>
      <div class="map ${picking ? "picking" : ""}" id="theMap">
        <img src="${esc(m.image)}" alt="Map of DemoFort">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${zonePolys}${line}${facilities}${mons}${me}</svg>
      </div>
      <div class="map-tools">
        <button class="${picking ? "gold" : "ghost"}" id="imHere">${picking ? "Tap where you are…" : "📍 I'm here"}</button>
        ${target ? `<button class="ghost" id="clearRoute">Clear route</button>` : ""}
      </div>
      ${target ? `<p class="small">Route line to <b>${esc(target.label)}</b>${here ? "" : ". Tap “I'm here” first."}</p>` : ""}
      <p class="small muted">Dark circles are monuments, blue circles are facilities. Zone colours show how busy each area is.</p>
      <div class="list">${site.monuments.map((mo, i) => `
        <a class="row" href="#/monument/${mo.id}"><span class="num">${i + 1}</span><div><b>${esc(mo.title)}</b><br>
          <span class="small muted">Zone ${mo.zone_id} · ${esc(zoneName(mo.zone_id))}</span></div></a>`).join("")}</div>`;
  },

  monument(id) {
    const m = monument(id);
    if (!m) return `<h2>Not found</h2><p>That monument isn't in this guide.</p>`;
    const lv = levelOf(m.zone_id);
    const note = plaqueNote && plaqueNote.id === m.id
      ? `<div class="plaque-note">📍 <span><b>You're at the ${esc(m.title)}</b><br>${esc(plaqueNote.text)}</span></div>` : "";
    return `${note}
      <img class="mon-img" src="${esc(m.image)}" alt="${esc(m.title)}">
      <h2 style="margin-top:14px">${esc(m.title)}</h2>
      <div class="chips"><span class="chip">Zone ${m.zone_id} · ${esc(zoneName(m.zone_id))}</span>
        ${lv ? `<span class="chip lvl ${lv}">${LEVEL_WORD[lv]} now</span>` : ""}</div>
      <p class="muted">${esc(m.summary)}</p>
      <div class="audio"><button class="gold" id="listen">▶ Listen</button>
        <button class="ghost" data-route="${m.id}">Show on map</button></div>
      <p class="story">${esc(m.story)}</p>`;
  },

  crowd() {
    if (!crowd) return `<h2>Crowd Info</h2><p class="muted">Waiting for crowd levels from the site…</p>`;
    return `<h2>Crowd Info</h2>
      ${crowd.entry_on_hold ? `<div class="card" style="border-color:var(--amber)"><b>Entry is paused for a few minutes</b> to keep everyone comfortable.</div>` : ""}
      ${crowdMap()}
      ${crowd.zones.map((z) => `
        <div class="zone-row ${z.level}"><span class="z">${z.id}</span>
          <div class="info"><b>${esc(z.name)}</b><br><span class="lvl ${z.level}">${LEVEL_WORD[z.level]}</span>
            <span class="small muted"> · about ${z.pct}% full</span></div>
          <button class="ghost" data-go-zone="${z.id}" style="padding:8px 12px">Go</button></div>`).join("")}
      <p class="small muted">These are <b>estimates</b> from visitors who chose to share their location anonymously.
        Updated ${esc((crowd.time || "").slice(11, 16))}.</p>`;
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

  ar() {
    const ruins = monument("M05");
    return `<h2>AR / XR</h2>
      <img class="mon-img" src="${esc(ruins.image)}" alt="">
      <div class="card" style="margin-top:12px"><b>See the fort as it once was</b>
        <p class="muted">Point your camera at a marked ruin to see it restored. This part of the demo arrives in a later build step.</p></div>`;
  },

  me() {
    const opt = !!store.get("locOptIn", false);
    return `<h2>Me &amp; my data</h2>
      <div class="card"><div class="switch"><span><b>Share my location anonymously</b><br>
        <span class="small muted">Helps everyone avoid crowds. Only a rough position on the fort map is sent, never your name or number.</span></span>
        <input type="checkbox" id="locToggle" ${opt ? "checked" : ""} aria-label="Share my location anonymously"></div></div>
      <div class="card"><b>What this app stores</b>
        <ul class="small"><li>A random ID made on this phone: <code>${esc(visitorId())}</code></li>
          <li>Your ticket for today</li><li>Your map position, only if sharing is on (deleted after 30 minutes)</li></ul>
        <p class="small muted">No name, phone number, email or photos. No cameras watch visitors.</p></div>
      <div class="card"><b>Delete my data</b><p class="small muted">Arrives in a later build step.</p></div>`;
  },

  welcome() {
    return `<div class="welcome"><img class="icon" src="icon.svg" alt="">
      <h2>Welcome to DemoFort</h2>
      <p>Your guide, ticket and map for the visit. Everything works on the fort's own Wi-Fi, with no internet.</p>
      <div class="note">🔒 We never ask your name. This phone gets a random ID.</div>
      <div class="card" style="margin-top:14px;text-align:left"><div class="switch"><span><b>Share my location anonymously</b><br>
        <span class="small muted">Helps us guide visitors away from crowded areas. You can change this any time.</span></span>
        <input type="checkbox" id="welcomeLoc" checked aria-label="Share my location anonymously"></div></div>
      <button class="gold block" id="startVisit">Start my visit</button></div>`;
  },
};

function paint(html) {
  if (view._html !== html) { view.innerHTML = html; view._html = html; }   // untouched if nothing changed
}

function render() {
  if (!site) { paint(`<div class="card">Connect to <b>DemoFort-WiFi</b> to load the guide.</div>`); return; }
  if (!store.get("welcomed")) { paint(screens.welcome()); return; }
  const [, tab = "", arg] = location.hash.split("/");
  const fn = screens[tab || "home"] || screens.home;
  paint(fn(arg));
  document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === (tab || "home")));
}

// ------------------------------------------------------------------ actions
async function getTicket() {
  try {
    await registerVisitor();
    const t = await api("/api/tickets", { method: "POST", body: { visitor_id: visitorId() } });
    store.set("ticket", t);
    await saveQr(t.id);
    render();
  } catch { toast("Couldn't reach the site server. Check you're on DemoFort-WiFi."); }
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
  if (t.visit_date < new Date().toLocaleDateString("en-CA")) {      // local date as YYYY-MM-DD
    store.del("ticket"); store.del("qrsvg"); return;   // yesterday's ticket
  }
  try {
    const r = await api(`/api/tickets/${t.id}`);
    if (r.status !== t.status) { store.set("ticket", { ...t, status: r.status }); if (currentTab() === "ticket") render(); }
  } catch { /* offline */ }
}

function listen(m) {
  if (!("speechSynthesis" in window)) { toast("Audio isn't available on this phone."); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(`${m.title}. ${m.story}`);
  u.lang = "en-IN"; u.rate = 0.95;
  speechSynthesis.speak(u);
}

function zoneCentre(id) {
  const z = site.zones.find((x) => x.id === id);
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
    if (new URLSearchParams(location.search).get("plaque")) { handlePlaque(); render(); return; }
    location.hash = "#/ticket";                 // the ticket comes first
    render();
  } else if (el.id === "getTicket") getTicket();
  else if (el.id === "listen") listen(monument(location.hash.split("/")[2]));
  else if (el.id === "imHere") { picking = !picking; render(); }
  else if (el.id === "clearRoute") { routeTo = null; render(); }
  else if (el.dataset.route) { const m = monument(el.dataset.route); routeTo = { x: m.x, y: m.y, label: m.title }; location.hash = "#/map"; }
  else if (el.dataset.goZone) { routeTo = zoneCentre(el.dataset.goZone); location.hash = "#/map"; if (currentTab() === "map") render(); }
  else if (el.id === "theMap" && picking) {
    const box = el.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    picking = false;
    const zone = await sendPosition(+x.toFixed(4), +y.toFixed(4));
    render();
    toast(store.get("locOptIn", false) ? (zone ? `Got it: you're in Zone ${zone}.` : "Position saved.") :
      "Position saved on your phone only (sharing is off).");
  }
});

document.addEventListener("change", async (e) => {
  if (e.target.id === "locToggle") {
    store.set("locOptIn", e.target.checked);
    try { await api(`/api/visitors/${visitorId()}`, { method: "PATCH", body: { location_opt_in: e.target.checked } }); }
    catch { await registerVisitor(); }
    toast(e.target.checked ? "Thanks! Your anonymous position helps manage crowds." : "Location sharing is off. Your past positions were deleted.");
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
      ? `Scanned from the plaque. Your position in Zone ${zone} helps the site manage crowds.`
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
});

// ------------------------------------------------------------------ start
(async () => {
  setOnline(false);
  // opening the app lands on the ticket; plaque links and other deep links keep their page
  if (!location.hash && !new URLSearchParams(location.search).get("plaque")) history.replaceState(null, "", "#/ticket");
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  render();
  await loadSite();
  render();
  if (site) {
    await registerVisitor();
    refreshTicket();
    listenCrowd();
    handlePlaque();
  }
  setInterval(() => { if (currentTab() === "ticket") refreshTicket(); }, 5000);
})();
