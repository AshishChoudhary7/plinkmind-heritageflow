// Audience Flow control room: live dashboard fed by the site server (Server-Sent Events).
const $ = (id) => document.getElementById(id);
const COLORS = { green: "#3baa6a", amber: "#e8a93a", red: "#d9534f" };
const REASONS = {
  invalid_qr: "Invalid QR", already_used: "Already used",
  signature_error: "Signature error", invalid_ticket: "Invalid ticket",
};
const fmt = (n) => Number(n).toLocaleString("en-IN");
const hhmmss = (iso) => (iso ? iso.slice(11, 19) : "");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Only touch the page when something changed, so buttons don't vanish mid-click
function setHTML(id, html) {
  const el = $(id);
  if (el._html !== html) { el.innerHTML = html; el._html = html; }
}

let site = null;
let last = null;
let mapW = 1000, mapH = 558;

// the page is at <site>/manager/, so ".." is the site
async function api(path, body) {
  const r = await fetch(".." + path, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return r.json();
}

// ------------------------------------------------------------------ map
function setupMap() {
  const m = site.site.map;
  mapH = Math.round(1000 * m.height / m.width);
  const name = site.site.name;
  $("siteTitle").textContent = `${name} Control Room`;
  document.title = `${name} Control Room · Audience Flow`;
  $("mapImg").alt = `Bird's-eye view of ${name}`;
  const portrait = m.height > m.width;
  document.querySelector(".map-card").classList.toggle("portrait", portrait);
  if (portrait) $("map").style.maxWidth = `calc(80vh * ${(m.width / m.height).toFixed(4)})`;   // whole map on screen
  const gateCounting = site.site.gate_counting !== false;
  document.querySelectorAll(".gate-count").forEach((el) => { el.hidden = !gateCounting; });
  document.querySelector(".kpis").classList.toggle("no-gates", !gateCounting);
  $("kInsideLabel").textContent = gateCounting ? "Visitors inside now" : "People on site now";
  $("btnRush").textContent = site.site.words?.rush || "Festival rush";
  const img = $("mapImg");
  img.src = m.image;
  const svg = $("zonesSvg");
  svg.setAttribute("viewBox", `0 0 ${mapW} ${mapH}`);
  const pts = (poly) => poly.map(([x, y]) => `${(x * mapW).toFixed(1)},${(y * mapH).toFixed(1)}`).join(" ");
  const centre = (poly) => [poly.reduce((s, p) => s + p[0], 0) / poly.length * mapW,
                            poly.reduce((s, p) => s + p[1], 0) / poly.length * mapH];
  svg.innerHTML = site.zones.map((z) => {
    const [cx, cy] = z.label ? [z.label[0] * mapW, z.label[1] * mapH] : centre(z.polygon);
    return `<polygon class="zone-shape" id="zs-${z.id}" points="${pts(z.polygon)}"
              fill="${COLORS.green}33" stroke="${COLORS.green}"></polygon>
            <g class="zone-label" transform="translate(${cx.toFixed(0)},${cy.toFixed(0)})">
              <rect x="-62" y="-15" width="124" height="30" rx="15"></rect>
              <text id="zl-${z.id}" text-anchor="middle" dy="5">Zone ${z.id} · 0%</text></g>`;
  }).join("") + (site.subzones || []).map((z) => {
    const [cx, cy] = centre(z.polygon);
    return `<polygon class="sub-shape" id="ss-${z.id}" points="${pts(z.polygon)}" stroke="${COLORS.green}"></polygon>
            <g class="sub-label" transform="translate(${cx.toFixed(0)},${(cy + 30).toFixed(0)})">
              <text id="sl-${z.id}" text-anchor="middle">${esc(z.id)} · 0%</text></g>`;
  }).join("") + site.gates.map((g) => `
      <g class="gate-mark" transform="translate(${(g.x * mapW).toFixed(0)},${(g.y * mapH).toFixed(0)})">
        <circle r="8"></circle><text x="12" y="4">${esc(g.name)}</text></g>`).join("") + `<g id="phonesLayer"></g>`;
  $("recZone").innerHTML = site.zones.map((z) => `<option value="${z.id}">Zone ${z.id} · ${esc(z.name)}</option>`).join("");
  fillOneWay();
  requestAnimationFrame(drawDots);
}

// Visitors as dots: one per person, coloured by how busy their zone is, gliding to each new position
const dots = new Map();          // id -> {sx, sy, tx, ty, t0, zone}
const GLIDE_MS = 3000;           // a bit longer than the 2 s between updates, so dots never stop dead

function updateDots(points) {
  const now = performance.now(), seen = new Set();
  for (const [x, y, zone, id] of points) {
    seen.add(id);
    const d = dots.get(id);
    if (d) {
      const k = Math.min(1, (now - d.t0) / GLIDE_MS), e = k * (2 - k);       // where it is right now
      d.sx = d.sx + (d.tx - d.sx) * e; d.sy = d.sy + (d.ty - d.sy) * e;
      d.tx = x; d.ty = y; d.t0 = now; d.zone = zone;
    } else {
      dots.set(id, { sx: x, sy: y, tx: x, ty: y, t0: now, zone, born: now });
    }
  }
  for (const id of dots.keys()) if (!seen.has(id)) dots.delete(id);           // left the site
}

function drawDots() {
  const canvas = $("heat"), box = $("map").getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(box.width * dpr)), h = Math.max(1, Math.round(box.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);
  const r = Math.max(3 * dpr, box.width * 0.0042 * dpr);                      // about 4 px on a laptop/TV
  const DOT = { green: "#5be08f", amber: "#ffc04d", red: "#ff5f57" };          // brighter than the zone tint
  const levels = Object.fromEntries((last?.zones || []).map((z) => [z.id, z.level]));
  const now = performance.now();
  ctx.lineWidth = Math.max(1, dpr * 0.9);
  ctx.strokeStyle = "rgba(13,22,40,0.9)";                                      // dark rim stands out on stone and tint
  for (const d of dots.values()) {
    const k = Math.min(1, (now - d.t0) / GLIDE_MS), e = k * (2 - k);
    const x = (d.sx + (d.tx - d.sx) * e) * w, y = (d.sy + (d.ty - d.sy) * e) * h;
    ctx.globalAlpha = Math.min(1, (now - d.born) / 600);                       // new arrivals fade in
    ctx.fillStyle = DOT[levels[d.zone]] || "#e6edf7";
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  requestAnimationFrame(drawDots);
}

// ------------------------------------------------------------------ render a snapshot
function render(s) {
  last = s;
  $("clock").textContent = hhmmss(s.time);
  const o = s.occupancy;
  // sites without head-counts at the gates count people from tracking instead
  const insideNow = s.gate_counting === false ? s.tracked_now : o.inside_now;
  $("kInside").textContent = fmt(insideNow);
  const pct = Math.min(100, 100 * insideNow / s.site_capacity);
  $("kInsideBar").style.width = pct + "%";
  $("kInsideBar").style.background = pct >= 80 ? COLORS.red : pct >= 60 ? COLORS.amber : COLORS.green;
  $("kInsideSub").textContent = `${pct.toFixed(0)}% of ${fmt(s.site_capacity)} site capacity` +
    (s.gate_counting === false ? " · from tracking" : "") +
    (o.inside_real ? ` · ${fmt(o.inside_real)} real phone${o.inside_real > 1 ? "s" : ""}` : "");
  $("kEntered").textContent = fmt(o.entries_today);
  $("kLeft").textContent = fmt(o.exits_today);
  $("kRejected").textContent = fmt(o.rejected_today);
  const rej = Object.entries(o.rejected_by_reason).filter(([, n]) => n).map(([k, n]) => `${REASONS[k]} ${n}`);
  $("kRejectedSub").textContent = rej.join(" · ") || "none today";
  const online = s.scanners.filter((x) => x.status === "online").length;
  $("kScanners").textContent = `${online}/${s.scanners.length}`;
  const off = s.scanners.filter((x) => x.status === "offline").map((x) => x.label);
  const waiting = s.scanners.filter((x) => x.status === "not_connected").length;
  $("kScannersSub").textContent = off.length ? `Offline: ${off.join(", ")}`
    : waiting ? `${waiting} not connected yet` : "all reporting";

  for (const z of s.zones) {
    const shape = $(`zs-${z.id}`);
    if (shape) {
      shape.setAttribute("fill", COLORS[z.level] + "33");
      shape.setAttribute("stroke", COLORS[z.level]);
      $(`zl-${z.id}`).textContent = `Zone ${z.id} · ${Math.round(z.pct)}%`;
    }
  }
  const subs = s.subzones || [];
  for (const z of subs) {
    const shape = $(`ss-${z.id}`);
    if (shape) {
      shape.setAttribute("stroke", COLORS[z.level]);
      $(`sl-${z.id}`).textContent = `${z.id} · ${Math.round(z.pct)}%`;
    }
  }
  setHTML("zoneCards", s.zones.map((z) => {
    const mine = subs.filter((x) => x.parent === z.id);
    const grounds = z.count - mine.reduce((n, x) => n + x.count, 0);
    const subRows = mine.length ? `<div class="subs">${mine.map((x) => `
        <div class="sub-row"><span>${esc(x.name)}</span><b class="lv-${x.level}">${fmt(x.count)} / ${fmt(x.capacity)}</b>
          <div class="bar"><div style="width:${Math.min(100, x.pct)}%;background:${COLORS[x.level]}"></div></div></div>`).join("")}
        <div class="sub-row"><span class="muted">Lawns and walkways</span><b class="muted">${fmt(Math.max(0, grounds))}</b><span></span></div></div>` : "";
    return `
    <div class="zone-card" style="border-left-color:${COLORS[z.level]}">
      <div class="name">Zone ${z.id} · ${esc(z.name)}</div>
      <div class="nums"><span class="pct lv-${z.level}">${Math.round(z.pct)}%</span>
        <span class="muted">${fmt(z.count)} / ${fmt(z.capacity)}</span></div>
      <div class="bar"><div style="width:${Math.min(100, z.pct)}%;background:${COLORS[z.level]}"></div></div>
      <div class="level lv-${z.level}">${{ green: "Comfortable", amber: "Busy", red: "Crowded" }[z.level]}</div>
      <div class="source${z.degraded ? " degraded" : ""}">${z.source === "sensors" ? "From sensors" : "From phones"}${z.degraded ? " · a sensor isn't reporting, may be too low" : ""}</div>${subRows}
    </div>`;
  }).join(""));

  // real phones on their (simulated) walk, shown so a live demo visitor is easy to spot
  $("phonesLayer").innerHTML = (s.phones || []).map((p) => `
    <g class="phone-mark" transform="translate(${(p.x * mapW).toFixed(1)},${(p.y * mapH).toFixed(1)})">
      <circle r="16" class="pulse"></circle><circle r="9"></circle>
      <text x="14" y="-10">Phone ${esc(p.id)}${p.heading_to ? " → " + esc(p.heading_to) : ""}</text></g>`).join("");

  renderAlerts(s);
  renderActions(s);
  renderGates(s);
  renderDevices(s);
  renderScans(s.recent_scans);
  updateDots(s.heat);
  renderDemoStatus(s.sim);
  $("demoToggle").hidden = !s.demo;
  if (!s.demo) $("demo").hidden = true;
}

function quietestZone(s, except) {
  return s.zones.filter((z) => z.id !== except).sort((a, b) => a.pct - b.pct)[0];
}

function renderAlerts(s) {
  const open = s.alerts.filter((a) => !a.resolved_at);
  $("alertCount").textContent = open.length;
  const recommending = s.actions.find((a) => a.kind === "recommend_zone");
  setHTML("alerts", s.alerts.length ? s.alerts.slice(0, 6).map((a) => {
    const cls = a.resolved_at ? "resolved" : a.kind === "zone_red" ? "red" : a.kind.endsWith("_offline") ? "gate" : "";
    let btns = "";
    if (!a.resolved_at) {
      if (!a.acknowledged_at) btns += `<button class="small ghost" data-ack="${a.id}">Acknowledge</button>`;
      if (a.kind.startsWith("zone_") && !recommending) {
        const q = quietestZone(s, a.ref);
        btns += `<button class="small" data-recommend="${q.id}">Recommend Zone ${q.id}</button>`;
      }
    }
    return `<li class="alert ${cls}"><div>${esc(a.message)}</div>
      <div class="meta">${hhmmss(a.created_at)}${a.acknowledged_at ? " · acknowledged" : ""}${a.resolved_at ? " · resolved " + hhmmss(a.resolved_at) : ""}</div>
      ${btns ? `<div class="btns">${btns}</div>` : ""}</li>`;
  }).join("") : `<li class="empty">No alerts. Everything is calm.</li>`);
}

// one-way walkways: pick a walkway point, then a neighbour to walk towards
function fillOneWay() {
  const nodes = site.paths?.nodes || {};
  const ids = Object.keys(nodes).filter((id) => site.paths.edges.some(([a, b]) => a === id || b === id))
    .sort((a, b) => nodes[a].name.localeCompare(nodes[b].name));
  $("owFrom").innerHTML = ids.map((id) => `<option value="${id}">${esc(nodes[id].name)}</option>`).join("");
  $("owFrom").onchange = fillOneWayTo;
  fillOneWayTo();
  if (!ids.length) $("btnOneWay").disabled = true;
}
function fillOneWayTo() {
  const nodes = site.paths?.nodes || {}, from = $("owFrom").value;
  const next = site.paths.edges.filter(([a, b]) => a === from || b === from).map(([a, b]) => (a === from ? b : a));
  $("owTo").innerHTML = next.map((id) => `<option value="${id}">${esc(nodes[id].name)} (${id})</option>`).join("");
}

function renderActions(s) {
  const label = (a) => a.kind === "recommend_zone" ? `Visitors advised: <b>visit Zone ${esc(a.payload.zone)} first</b>`
    : a.kind === "hold_entry" ? "<b>Entry on hold</b> at the gates"
    : a.kind === "emergency" ? "<b>🚨 Emergency</b>: entry stopped, phones told to leave"
    : a.kind === "one_way" ? `<b>One-way</b>: ${esc(site.paths?.nodes?.[a.payload.from]?.name || a.payload.from)} → ${esc(site.paths?.nodes?.[a.payload.to]?.name || a.payload.to)}`
    : esc(a.kind);
  setHTML("actions", s.actions.length ? s.actions.map((a) => `
    <li class="action-row"><span>${label(a)}<br><small class="muted">since ${hhmmss(a.created_at)}</small></span>
      <button class="small ghost" data-end="${a.id}">${a.kind === "hold_entry" ? "Release" : "End"}</button></li>`).join("")
    : `<li class="empty">No active actions.</li>`);
  const em = s.actions.find((a) => a.kind === "emergency");
  $("btnEmergency").hidden = !!em;
  $("emBanner").hidden = !em;
  if (em) {
    const o = s.occupancy;
    const inside = s.gate_counting === false ? s.tracked_now : o.inside_now;
    setHTML("emBanner", `<span class="em-icon">🚨</span>
      <span class="em-text"><b>EMERGENCY</b> since ${hhmmss(em.created_at)} · entry is stopped at every gate and all
        visitor phones are showing the way out.<br><span class="em-msg">“${esc(em.payload.message || "")}”</span></span>
      <span class="em-count"><b>${fmt(inside)}</b> still inside</span>
      <button class="em-end" data-end-emergency="${em.id}">End emergency</button>`);
  }
  const holding = s.actions.some((a) => a.kind === "hold_entry");
  $("btnHold").disabled = holding;
  $("btnHold").textContent = holding ? "Entry on hold" : "Hold entry";
}

function renderGates(s) {
  const word = { online: "Online", offline: "Offline: saving scans", not_connected: "Not connected" };
  setHTML("gates", s.scanners.map((g) => `
    <li class="gate-row"><span class="st ${g.status}"></span>
      <span class="info">${esc(g.label)}<small>${word[g.status]}${g.last_scan_at ? " · last scan " + hhmmss(g.last_scan_at) : ""}</small></span>
      <span class="nums"><span class="ok">${fmt(g.accepted)} ✓</span><br><span class="bad">${fmt(g.rejected)} ✗</span></span></li>`).join(""));
}

function renderDevices(s) {
  const list = s.devices || [];
  $("devicesCard").hidden = !list.length;
  const word = { online: "Online", offline: "Offline", not_connected: "Not connected yet" };
  const names = Object.fromEntries([...site.zones, ...(site.subzones || [])].map((z) => [z.id, z.name]));
  const what = (d) => d.kind === "gate" ? `Gate device for ${d.scanner_id}`
    : d.kind === "flow" ? `Door counter: ${names[d.area] || d.area}${d.other_area ? " ↔ " + (names[d.other_area] || d.other_area) : ""}`
    : `Counts ${names[d.area] || d.area}`;
  setHTML("devices", list.map((d) => `
    <li class="gate-row"><span class="st ${d.status}"></span>
      <span class="info">${esc(d.label)}<small>${esc(what(d))} · ${word[d.status]}${d.status === "offline" ? " since " + hhmmss(d.last_seen_at) : ""}</small></span>
      <span class="nums">${d.last_count === null ? "" : fmt(d.last_count)}</span></li>`).join(""));
}

function renderScans(list) {
  setHTML("scans", list.length ? list.map((x) => `
    <li${x.source === "real" ? ' class="real"' : ""}><span>${x.source === "real" ? "Phone · " : ""}${hhmmss(x.scanned_at)} · ${esc(x.scanner_id)} · ${x.direction}${x.offline ? " · <i>uploaded later</i>" : ""}</span>
      <span class="${x.result === "accepted" ? "ok" : "bad"}">${x.result === "accepted" ? "Accepted" : REASONS[x.reason]}</span></li>`).join("")
    : `<li class="empty">No scans yet today.</li>`);
}

function renderDemoStatus(sim) {
  const names = { normal: "Normal day", festival_rush: site?.site.words?.rush || "Festival rush" };
  $("demoStatus").textContent = sim.running
    ? `Simulating: ${names[sim.scenario] || sim.scenario}, ${fmt(sim.inside)} virtual visitors` +
      (sim.offline_scanner ? ` · ${sim.offline_scanner} offline for ${sim.offline_seconds_left}s` : "")
    : "Simulation paused";
}

function toast(a) {
  const el = document.createElement("div");
  el.className = "toast " + (a.kind === "zone_red" ? "red" : a.kind.endsWith("_offline") ? "gate" : "");
  el.textContent = a.message;
  const box = $("toasts");
  box.appendChild(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => el.remove(), 7000);
}

// ------------------------------------------------------------------ live connection
function connect() {
  const es = new EventSource("../api/stream/manager");
  es.onopen = () => { $("conn").className = "pill pill-live"; $("conn").textContent = "Live"; };
  es.onerror = () => { $("conn").className = "pill pill-wait"; $("conn").textContent = "Reconnecting…"; };
  es.addEventListener("snapshot", (e) => render(JSON.parse(e.data)));
  es.addEventListener("alert", (e) => toast(JSON.parse(e.data)));
  es.addEventListener("scan", (e) => {               // real scanner phones show up instantly
    if (!last) return;
    last.recent_scans = [JSON.parse(e.data), ...last.recent_scans].slice(0, 8);
    renderScans(last.recent_scans);
  });
}

async function refresh() { try { render(await api("/api/dashboard")); } catch (e) { console.error(e); } }

// ------------------------------------------------------------------ buttons
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  try {
    if (b.dataset.ack) await api(`/api/alerts/${b.dataset.ack}/ack`, {});
    else if (b.dataset.recommend) await api("/api/actions", { kind: "recommend_zone", payload: { zone: b.dataset.recommend } });
    else if (b.dataset.end) await api(`/api/actions/${b.dataset.end}/end`, {});
    else if (b.id === "btnRecommend") await api("/api/actions", { kind: "recommend_zone", payload: { zone: $("recZone").value } });
    else if (b.id === "btnHold") await api("/api/actions", { kind: "hold_entry", payload: {} });
    else if (b.id === "btnOneWay") await api("/api/actions", { kind: "one_way", payload: { from: $("owFrom").value, to: $("owTo").value } });
    else if (b.id === "btnEmergency") {
      const msg = prompt("EMERGENCY: stop all entry and tell every visitor phone to leave.\n\n" +
        "Message for visitors (you can change it):", "Please leave calmly by the nearest exit and follow staff instructions.");
      if (msg === null) return;                                   // cancelled
      await api("/api/actions", { kind: "emergency", payload: { message: msg } });
    }
    else if (b.dataset.endEmergency) {
      if (!confirm("End the emergency? Visitor phones go back to normal and the gates let people in again.")) return;
      await api(`/api/actions/${b.dataset.endEmergency}/end`, {});
    }
    else if (b.dataset.sim) await api("/api/demo/sim", { action: b.dataset.sim });
    else if (b.dataset.scenario) await api("/api/demo/scenario", { name: b.dataset.scenario });
    else if (b.id === "btnReset") { if (!confirm("Reset the day? This clears all visitors, scans and alerts.")) return; await api("/api/demo/reset", {}); }
    else if (b.id === "demoToggle") { $("demo").hidden = !$("demo").hidden; return; }
    else return;
    refresh();
  } catch (err) { toast({ kind: "zone_red", message: "Action failed: " + err.message }); }
});
document.addEventListener("keydown", (e) => {
  if (last?.demo && e.key.toLowerCase() === "d" && !e.target.closest("input,select,textarea")) $("demo").hidden = !$("demo").hidden;
});

// ------------------------------------------------------------------ start
(async () => {
  site = await api("/api/site");
  setupMap();
  await refresh();
  if (last?.demo && new URLSearchParams(location.search).has("demo")) $("demo").hidden = false;
  connect();
})();
