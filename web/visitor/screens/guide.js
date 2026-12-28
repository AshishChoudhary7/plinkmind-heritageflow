// The guide: the map of the site, and the sheet over it. The sheet holds one thing at a time: "Where to?", a place,
// directions, or the welcome. The map behind never goes away; it only moves to what the sheet is about.
import { bestRoute, metres, places, planRoute, zoneAt } from "../route.js";
import { hindi, language } from "../i18n.js";
import { icon, turnIcon } from "../icons.js";
import { CATS, IN_APP, LEVEL_WORD, crowd, esc, explore, feature, levelOf, monument, site, siteName, store, ui, visitState, words, zoneName } from "../core.js";
import { dir, plan } from "../directions.js";
import { advice, search, strongest } from "../suggest.js";
import { city, cityRow, far, listings, mapsLink, photoCards, photoRow, shortName } from "../city.js";
import { AR_DEMO_POSTER } from "../core.js";
import { exploreBody } from "./explore.js";

export const W = 1000;
export const mapHeight = () => Math.round(W * site.site.map.height / site.site.map.width);
const px = (p) => ({ x: p.x * W, y: p.y * mapHeight() });
const placeName = (p) => p.monument?.title || p.label;

// ------------------------------------------------------------------ the chosen route, worked out once per redraw
export function route() {
  plan.last = null;
  if (!dir.to) return null;
  const all = places(site), here = store.get("here");
  const to = all.find((p) => p.key === dir.to);
  if (!to) return null;
  const from = all.find((p) => p.key === dir.from) || all[0];
  const levels = Object.fromEntries((crowd?.zones || []).map((z) => [z.id, z.level]));
  plan.last = planRoute(site, from, to, { levels, avoid: dir.avoid, fromPoint: dir.from === "here" && here ? here : null, oneWay: crowd?.one_way || [] });
  return plan.last && Object.assign(plan.last, { to });
}

function minutesFromHere(m) {
  const here = store.get("here");
  if (!here || !site.paths || !m.node) return null;
  const r = planRoute(site, null, { node: m.node, label: m.title }, { fromPoint: here });
  return r && r.metres > 5 ? r.minutes : null;
}

// ------------------------------------------------------------------ what the map shows
// -> { html, focus: a box in map pixels to bring into view, key: changes when the view should move }
export function scene(name, arg, r) {
  const H = mapHeight(), here = store.get("here");
  const poly = (z) => z.polygon.map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`).join(" ");
  const zones = site.zones.map((z) => `<polygon data-k="z${z.id}" class="zone ${levelOf(z.id) || "green"}" points="${poly(z)}"/>`).join("");
  const oneWays = (crowd?.one_way || []).map((o) => {
    const a = site.paths?.nodes[o.from], b = site.paths?.nodes[o.to];
    if (!a || !b) return "";
    const A = px(a), B = px(b), turn = Math.atan2(B.y - A.y, B.x - A.x) * 180 / Math.PI;
    return `<g data-k="ow${o.id}" class="oneway"><line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}"/>
      <path style="transform:translate(${(A.x + B.x) / 2}px,${(A.y + B.y) / 2}px) rotate(${turn.toFixed(0)}deg) scale(var(--k))" d="M-7,-9 L8,0 L-7,9 Z"/></g>`;
  }).join("");
  // dotted: from where you stand to the walkway, and from its end to the door
  const goal = r && (r.to.monument || site.gates.find((g) => "gate:" + g.id === r.to.key) || site.places.find((p) => "p:" + p.id === r.to.key));
  const links = r ? [[dir.from === "here" && here, r.path[0]], [r.path[r.path.length - 1], goal]].filter(([a, b]) => a && b && a.x != null && b.x != null) : [];
  const line = r && r.path.length > 1 ? r.path.map((p) => `${(p.x * W).toFixed(1)},${(p.y * H).toFixed(1)}`).join(" ") : "";
  const chosen = name === "monument" ? "m:" + arg : name === "map" ? dir.to : null;
  const at = (o) => `left:${(o.x * 100).toFixed(2)}%;top:${(o.y * 100).toFixed(2)}%`;
  const pin = (key, o, label, glyph, small, act) => `<${act.startsWith("href") ? "a" : "button"} data-k="p${key}" class="mpin ${small ? "small" : ""} ${chosen === key ? "chosen" : ""}"
      style="${at(o)}" ${act}><span class="mk">${icon(glyph)}</span><span class="lb">${esc(label)}</span></${act.startsWith("href") ? "a" : "button"}>`;
  const pins = site.monuments.map((m) => pin("m:" + m.id, m, m.title, "landmark", false, `href="#/monument/${m.id}"`)).join("")
    + site.gates.filter((g) => g.x != null).map((g) => pin("gate:" + g.id, g, g.name, "door", true, `data-to="gate:${g.id}"`)).join("")
    + site.places.filter((p) => p.inside_site && p.x != null).map((p) => pin("p:" + p.id, p, p.name, p.category, true, p.node ? `data-to="p:${p.id}"` : "disabled")).join("");
  const spread = here?.acc && site.paths ? Math.min(260, W * here.acc / site.paths.metres_per_map_width) : 0;
  const me = here ? `<div data-k="me" class="me-dot" style="transform:translate(${(here.x * W).toFixed(1)}px,${(here.y * H).toFixed(1)}px)">
      ${spread ? `<i class="acc" style="width:${(spread * 2).toFixed(0)}px;height:${(spread * 2).toFixed(0)}px"></i>` : ""}<i class="dot"></i></div>` : "";
  const html = `<img data-k="img" src="${esc(site.site.map.image)}" alt="Map of ${esc(siteName())}" draggable="false">
    <svg data-k="svg" viewBox="0 0 ${W} ${H}" aria-hidden="true">${zones}${oneWays}
      ${line ? `<g data-k="route">${links.map(([a, b]) => `<line class="rlink" x1="${a.x * W}" y1="${a.y * H}" x2="${b.x * W}" y2="${b.y * H}"/>`).join("")}<polyline class="rcase" points="${line}"/><polyline class="rline" points="${line}"/></g>` : ""}</svg>
    ${pins}${me}`;

  const box = (pts, min) => {
    const xs = pts.map((p) => p.x * W), ys = pts.map((p) => p.y * H);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const gw = Math.max(0, min - w), gh = Math.max(0, min - h);
    return { x: x0 - gw / 2, y: y0 - gh / 2, w: w + gw, h: h + gh };
  };
  const everything = site.zones.flatMap((z) => z.polygon.map(([x, y]) => ({ x, y })));
  if (r) return { html, focus: box([...r.path, ...links.flat()], 160), key: `route/${dir.to}/${dir.from}/${dir.avoid}` };
  const m = name === "monument" && monument(arg);
  if (m) return { html, focus: box([m], 300), key: "place/" + arg };
  return { html, focus: box(everything, 200), key: "all" };
}

// ------------------------------------------------------------------ what the sheet shows
// -> { kind, html, stops, start }
// The start screen follows the visit: before it, the pass and the city; inside, the map and the next place to walk to;
// after it the map is gone and a page about the city takes its place (after() below). The scans at the gate change it.
export function sheet(name, arg, r) {
  if (name === "welcome") return { kind: "welcome", html: welcome(), stops: ["fit"], start: "fit" };
  if (name === "monument") return { kind: "place/" + arg, html: place(arg), stops: ["peek", "half", "full"], start: "half" };
  if (r) return { kind: "route/" + dir.to, html: directions(r), stops: ["peek", "half", "full"], start: "half" };
  if (name === "all") return { kind: "all", html: searchBox() + (ui.q.trim() ? results(ui.q) : everything()), stops: ["peek", "tall", "full"], start: "tall" };
  const stage = visitState() === "none" ? "pass" : visitState();          // getting the pass doesn't move anything
  const say = ui.q.trim() ? results(ui.q) : crowd?.emergency ? leaving() : { pass: before, inside }[stage === "inside" ? stage : "pass"]();
  return { kind: "start/" + stage, html: searchBox() + say,
    ...(stage === "inside" ? { stops: ["low", "half", "full"], start: "low" } : { stops: ["peek", "tall", "full"], start: "tall" }) };
}

const levelTag = (lv) => (lv && lv !== "green" ? `<span class="lvl ${lv}">${LEVEL_WORD[lv]}</span>` : "");
const glyph = (name) => `<span class="gl">${icon(name)}</span>`;
const goPill = `<span class="go">${icon("go")}<span>Go</span></span>`;
const heading = (text, k) => `<h2 class="sec" data-k="${k}">${text}</h2>`;
const inCity = () => (city() ? esc(explore.district) : "");

const searchBox = () => `<div class="search" data-k="search">${icon("search")}<input id="q" type="text" inputmode="search" enterkeyhint="search" autocomplete="off"
    placeholder="Where to?" aria-label="Where to?">${ui.q.trim() ? `<button id="clearQ" class="icon-btn" aria-label="Clear">${icon("close")}</button>` : ""}</div>`;

// ------------------------------------------------------------------ every place on the site, as one kind of thing
// { key, title, cat, zone, node, m (if it has a page), names (for search) }
const CAT_ICON = { pois: "landmark", gates: "door" };
function allPlaces() {
  const zone = (node) => { const n = site.paths?.nodes[node]; return n ? zoneAt(site, n.x, n.y) : null; };
  const one = (key, title, cat, node, more = {}) => ({ key, title, cat, node, zone: zone(node), names: [title, hindi(title)], ...more });
  return [
    ...site.monuments.map((m) => one("m:" + m.id, m.title, "pois", m.node, { m, zone: m.zone_id, about: [m.summary, zoneName(m.zone_id)] })),
    ...site.places.filter((p) => p.inside_site && p.node).map((p) => one("p:" + p.id, p.name, p.category, p.node, { about: [p.description] })),
    ...site.gates.filter((g) => g.node).map((g) => one("gate:" + g.id, g.name, "gates", g.node, { names: [g.name, hindi(g.name), "gate " + (g.directions || []).join(" ")],
      sub: g.directions?.length === 1 ? (g.directions[0] === "exit" ? "Exit only" : "Entrance only") : "Entrance and exit" })),
  ].filter((p) => p.node);
}

// nearest first, with the walk in minutes; in the site's own order when we don't know where the visitor is
function byDistance(list, many = list.length) {
  const here = store.get("here");
  if (!here || !site.paths) return list.slice(0, many);
  const metresTo = (p) => { const n = site.paths.nodes[p.node]; return n ? metres(site, here, n) : 1e9; };
  return list.map((p) => [metresTo(p), p]).sort((a, b) => a[0] - b[0]).slice(0, many + 3)
    .map(([, p]) => ({ ...p, min: minutesFromHere(p) })).sort((a, b) => (a.min ?? 0) - (b.min ?? 0)).slice(0, many);
}

function row(p, opt = {}) {
  const min = p.min ?? minutesFromHere(p), area = p.sub || zoneName(p.zone) || "";
  const sub = [opt.lead ? "" : area !== p.title && area, min && `${min} min walk`].filter(Boolean);
  const inner = `${p.m ? `<img src="${esc(p.m.image)}" alt="" loading="lazy">` : glyph(CAT_ICON[p.cat] || p.cat)}<span class="tx"><b>${opt.lead ? `<span>${opt.lead}</span> ` : ""}<span>${esc(p.title)}</span></b>
    <small>${sub.map((s) => `<span class="dot-sep">${esc(s)}</span>`).join("")}${levelTag(levelOf(p.zone))}</small></span>`;
  return `<div class="row two" data-k="r${esc(p.key)}" ${opt.low ? "data-low" : ""}>${p.m ? `<a class="main" href="#/monument/${p.m.id}">${inner}</a>` : `<button class="main" data-to="${esc(p.key)}">${inner}</button>`}
    <button class="go-btn" data-to="${esc(p.key)}" aria-label="Go to ${esc(p.title)}">${goPill}</button></div>`;
}
const rows = (list, k) => `<div class="rows" data-k="${k}">${list.map((p) => row(p)).join("")}</div>`;
const allLink = () => `<a class="more-link" data-k="alllink" href="#/all">All ${allPlaces().length} places</a>`;
const markMe = () => `<button class="quiet-btn" id="imHere" data-k="here">${icon("pin")}<span>${ui.picking ? "Tap where you are…" : "Mark where I am"}</span></button>`;

// ------------------------------------------------------------------ before the visit
function before() {
  const has = visitState() === "pass", hours = opening(), around = photoRow();
  const strip = `<div class="strip" data-k="strip">${icon("ticket")}<span class="tx"><b>${has ? "Your pass is ready" : "Get your pass"}</b><small>${esc(hours)}</small></span>
      ${has ? `<a class="btn gold" href="#/ticket">Show</a>` : `<button class="gold" id="getTicket">Get it</button>`}</div>`;
  const outside = city() ? [] : site.places.filter((p) => !p.inside_site).slice(0, 4);
  return `${strip}${dir.to ? resume() : ""}${hold()}${note(staffAdvice())}
    ${around.length ? heading("Worth a visit nearby", "h-city") + photoCards(around, "city") : ""}
    ${city() ? heading(`Made in ${inCity()}`, "h-craft") + craftCard() : ""}
    ${heading(esc(words().inside), "h-site")}${liveAr() ? arButton() : ""}${routeCard()}${levels()}${liveAr() ? "" : arCard()}
    ${outside.length ? heading("Nearby Places", "h-near") + `<div class="rows" data-k="near">${outside.map((p) => `<a class="row" data-k="o${p.id}" href="#/places/${p.category}">${glyph(p.category)}<span class="tx"><b>${esc(p.name)}</b><small>${esc(p.location)}</small></span>${icon("next", "chev")}</a>`).join("")}</div>` : ""}
`;
}

function craftCard() {
  const o = explore.odop;
  return `<a class="craft" data-k="craft" href="#/craft">${o.image ? `<img src="${esc(o.image)}" alt="">` : ""}<span class="tx"><b>${esc(o.product)}</b><small>${esc(o.short || o.summary)}</small>
      <span class="soft">Where to buy it</span></span></a>`;
}

const liveAr = () => site.site.ar_wall && !IN_APP && site.site.ar_view;
const arButton = () => `<div class="ar-pair" data-k="ar"><button class="soft big" id="openAr">${icon("cube")}<span>Digital reconstruction</span></button><a class="soft" href="#/ar" aria-label="More AR">More</a></div>`;
const arCard = () => `<a class="craft ar-link" data-k="ar" href="#/ar"><img src="${esc(AR_DEMO_POSTER)}" alt=""><span class="tx"><b>Digital reconstruction</b><small>See how the ruins looked when they were new.</small><span class="soft">See it</span></span></a>`;

// ------------------------------------------------------------------ the recommended route, or choosing a place instead: one card
// tour: { ids, i }, saved, so it can be picked up again after a look at something else
export function tour() {
  const t = store.get("tour"), r = bestRoute(site);
  return r && t && t.i < r.stops.length && t.ids.join() === r.stops.map((s) => s.m.id).join() ? { ...t, r } : null;
}

// the whole walk on a small map, with the stops numbered as in the list
function routeMap(r, done) {
  const spot = (s) => site.paths.nodes[s.m.node];                             // where the walk stops, which is not always where the pin is
  const H = mapHeight(), pts = [...r.path, ...r.stops.map(spot)].map(px), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), wide = 400, tall = 168;
  const k = Math.max((Math.max(...xs) - Math.min(...xs)) / (wide - 56), (Math.max(...ys) - Math.min(...ys)) / (tall - 48), .1), w = wide * k, h = tall * k;          // map units per screen pixel
  const mid = (a, size, all) => { const c = (Math.min(...a) + Math.max(...a)) / 2; return size >= all ? (all - size) / 2 : Math.max(0, Math.min(all - size, c - size / 2)); };
  const x0 = mid(xs, w, W), y0 = mid(ys, h, H), line = r.path.map((p) => { const q = px(p); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(" ");
  return `<svg class="rt-map ${site.site.map.plain ? "plain" : ""}" data-k="map" viewBox="${[x0, y0, w, h].map((v) => v.toFixed(1)).join(" ")}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Map of the route">
      <image href="${esc(site.site.map.image)}" width="${W}" height="${H}" preserveAspectRatio="none"/><polyline points="${line}" stroke="#fff" stroke-width="${8 * k}"/><polyline points="${line}" stroke="#1a66d6" stroke-width="${4.5 * k}"/>
      ${r.stops.map((s, i) => { const p = px(spot(s)); return `<g class="${i < done ? "done" : ""}"><circle cx="${p.x}" cy="${p.y}" r="${11.5 * k}" stroke-width="${2 * k}"/><text x="${p.x}" y="${p.y + 4.6 * k}" font-size="${13 * k}">${i + 1}</text></g>`; }).join("")}</svg>`;
}

function routeCard(low = false) {
  const r = bestRoute(site), t = tour(), i = t ? t.i : 0;
  if (!r) return allLink();
  return `<section class="route" data-k="route"><div class="rt-head" ${low ? "data-low" : ""}><span class="tx"><b>Recommended way to explore</b><small>${t ? `Next: stop ${i + 1} of ${r.stops.length}` : `<span>${r.stops.length} places</span><span class="dot-sep">${r.minutes} min walk</span>`}</small></span>
      <button class="${low ? "gold" : "dark"}" id="startTour">${icon("go")}<span>${t ? "Continue" : "Start"}</span></button></div>
    ${routeMap(r, i)}
    <details class="rt-list" data-k="list"><summary><span>${r.stops.length === 1 ? "Show the stop" : `See all ${r.stops.length} stops`}</span>${icon("down", "chev")}</summary><ol class="stops">${r.stops.map((s, k) => `<li data-k="s${s.m.id}" class="${t && k < i ? "done" : t && k === i ? "next" : ""}"><a href="#/monument/${s.m.id}"><i>${t && k < i ? icon("check") : k + 1}</i><b>${esc(s.m.title)}</b>${levelTag(levelOf(s.m.zone_id))}<small>${Math.round(s.metres)} m</small></a></li>`).join("")}</ol></details>
    <a class="choose" href="#/all">${icon("pin")}<span>Choose a place instead</span>${icon("next", "chev")}</a></section>`;
}

// "Open 09:00 to 19:00. Quiet now."
function opening() {
  const [from, to] = (site.site.opening_hours || "").split("-");
  if (!to) return "One tap, no sign-up.";
  const now = new Date().toTimeString().slice(0, 5);
  return now < from || now >= to ? `Closed now. Open ${from} to ${to}.` : `Open ${from} to ${to}. ${crowdLine()}.`;
}

// how busy it is, in a few words
function crowdLine() {
  const zones = crowd?.zones || [], at = (lv) => zones.filter((z) => z.level === lv).map((z) => zoneName(z.id));
  const red = at("red"), amber = at("amber");
  return red.length ? `Crowded in ${red.join(", ")}` : amber.length ? `Busy in ${amber.join(", ")}` : "Quiet now";
}

// ------------------------------------------------------------------ inside
// Low: the search, and advice if there is any, else the route. Pulled up: the route, how busy it is, AR, the pass and the way out.
function inside() {
  const near = byDistance(allPlaces().filter((p) => p.m)).filter((p) => !store.get("here") || p.min), tip = staffAdvice() || quieter(near);
  return `${tip ? note(tip, true) : ""}${dir.to && dir.to !== "m:" + tour()?.r.stops[tour().i].m.id ? resume() : ""}${hold()}${liveAr() ? arButton() : ""}${routeCard(!tip)}${levels()}${liveAr() ? "" : arCard()}
    <div class="pair" data-k="pair"><a class="soft" href="#/ticket">${icon("ticket")}<span>My pass</span></a><button class="soft" id="wayOut">${icon("door")}<span>Way out</span></button></div>
    ${city() ? `<a class="later" data-k="later" href="#/explore"><span>After your visit: around ${inCity()}</span>${icon("next", "chev")}</a>` : ""}`;
}

// what staff switched on, with the reason
function staffAdvice() {
  const a = advice(crowd?.zones || [], crowd?.recommend, myZone());
  if (a?.by !== "staff") return null;
  const why = a.busy.map(zoneName);
  return { key: "z:" + a.zone, why: why.length ? `${why.join(", ")} ${why.length > 1 ? "are" : "is"} crowded.` : "", text: `Try ${crowd.recommend.name || zoneName(a.zone)} first.` };
}
// the visitor is somewhere busy, or somewhere is crowded: the nearest quiet place
function quieter(near) {
  const a = advice(crowd?.zones || [], null, myZone());
  const p = a && near.find((x) => levelOf(x.zone) === "green" && x.zone !== myZone());
  if (!p) return null;
  const why = a.busy.map(zoneName), red = a.busy.some((id) => levelOf(id) === "red");
  return { key: p.key, why: `${why.join(", ")} ${why.length > 1 ? "are" : "is"} ${red ? "crowded" : "busy"}.`, text: p.min ? `${p.title} is quiet, ${p.min} min away.` : `${p.title} is quiet.` };
}
const myZone = () => { const h = store.get("here"); return h ? zoneAt(site, h.x, h.y) : null; };
const note = (t, low) => (t ? `<div class="note" data-k="rec" ${low ? "data-low" : ""}>${icon("people")}<span>${t.why ? `<b>${esc(t.why)}</b> ` : ""}<span>${esc(t.text)}</span></span>
    <button class="go-btn" data-to="${esc(t.key)}" aria-label="Go">${goPill}</button></div>` : "");
const hold = () => (crowd?.entry_on_hold && !crowd.emergency ? `<div class="note amber" data-k="hold">${icon("clock")}<span><b>Entry is paused for a few minutes</b> <span>to keep everyone comfortable.</span></span></div>` : "");

// how busy each area is: says what it is and how it is now; tap it for every area
function levels() {
  if (!crowd?.zones?.length) return "";
  const worst = crowd.zones.some((z) => z.level === "red") ? "red" : crowd.zones.some((z) => z.level === "amber") ? "amber" : "green";
  return `<details class="crowd" data-k="crowd"><summary>${icon("people")}<span class="tx"><b>Crowd overview</b><small>${worst === "green" ? "Tap to see every area" : esc(crowdLine())}</small></span><span class="lvl ${worst}">${LEVEL_WORD[worst]}</span>${icon("down", "chev")}</summary>
    <div class="lv-list">${crowd.zones.map((z) => `<p data-k="z${z.id}"><span>${esc(zoneName(z.id))}</span><span class="lvl ${z.level}">${LEVEL_WORD[z.level]}</span></p>`).join("")}
      <small>Updated ${esc((crowd.time || "").slice(11, 16))}</small></div></details>`;
}

function resume() {
  const p = places(site).find((x) => x.key === dir.to);
  return p ? `<a class="note" data-k="resume" href="#/map">${icon("go")}<span>Back to directions to ${esc(placeName(p))}</span>${icon("next", "chev")}</a>` : "";
}

// ------------------------------------------------------------------ after the visit: a page, without the map of the site
export function after() {
  const top = strongest(listings(), new Date().getHours(), store.get("seen", [])), more = top ? photoRow([top.id]) : [];
  return `<h1 class="thanks" data-k="thanks">Thanks for visiting</h1>
    ${top ? `<article class="hero" data-k="hero-${top.id}"><a href="#/attraction/${top.id}">${top.image ? `<img src="${esc(top.image)}" alt="${esc(shortName(top))}">` : ""}
        <span class="tx"><small><span>Go next</span><span class="dot-sep">${far(top.km)}</span></small><b>${esc(shortName(top))}</b><span class="why">${esc(top.summary)}</span></span></a>
      <div class="acts"><a class="btn gold" href="${mapsLink(top)}" data-seen="${top.id}" target="_blank" rel="noopener">${icon("go")}<span>Directions</span></a><button class="soft" data-skip="${top.id}">Not now</button></div></article>` : ""}
    ${more.length ? `<details class="crowd nearby" data-k="also"><summary>${icon("pin")}<span class="tx"><b>Also close by</b><small>Tap to see ${more.length} more places</small></span>${icon("down", "chev")}</summary>${photoCards(more, "alsoc")}</details>` : ""}
    <h2 class="big-sec" data-k="h-explore">${city() ? `Explore ${inCity()}` : "Explore"}</h2>${exploreBody()}
    <div class="strip" data-k="again">${icon("ticket")}<span class="tx"><b>Coming back?</b></span><button class="soft" id="getTicket">Get a new pass</button></div>`;
}

// in an emergency nothing here competes with the way out (the red card at the top has the button)
const leaving = () => heading("Exits", "h-exit") + rows(byDistance(allPlaces().filter((p) => p.cat === "gates" && site.gates.find((g) => "gate:" + g.id === p.key)?.directions?.includes("exit"))), "exits") + markMe();

// ------------------------------------------------------------------ all places, however many there are
// Up to 12: simply the list. More: what is nearest, then by kind and by area. Over 40: no long list until one is chosen.
function everything() {
  const all = allPlaces(), kinds = ["pois", ...Object.keys(CATS), "gates"].filter((c) => all.some((p) => p.cat === c));
  const label = (c) => (c === "pois" ? words().pois : c === "gates" ? "Gates" : CATS[c]);
  const { cat, area } = ui.pick;
  if (all.length <= 12) return kinds.map((c) => heading(esc(label(c)), "h-" + c) + rows(byDistance(all.filter((p) => p.cat === c)), "l-" + c)).join("") + markMe();
  const chips = `<div class="chips" role="group" aria-label="Kind of place" data-k="kinds">${["", ...kinds].map((c) => `<button class="chip ${cat === c ? "on" : ""}" data-cat="${c}" aria-pressed="${cat === c}">${c ? icon(CAT_ICON[c] || c) : ""}<span>${c ? esc(label(c)) : "All"}</span></button>`).join("")}</div>`;
  if (cat || area) {
    const list = byDistance(all.filter((p) => (!cat || p.cat === cat) && (!area || p.zone === area)));
    return `${chips}${area ? `<div class="head" data-k="area"><button class="icon-btn" data-area="" aria-label="Back">${icon("back")}</button><h2 class="tx">${esc(zoneName(area))}</h2></div>` : ""}
      ${list.length ? rows(list, "hits") : `<p class="hush" data-k="none">Nothing of this kind here.</p>`}`;
  }
  const recent = store.get("recent", []).map((k) => all.find((p) => p.key === k)).filter(Boolean);
  const count = (z) => all.filter((p) => p.zone === z.id).length;
  return `${chips}${store.get("here") ? heading("Nearest to you", "h-near") + rows(byDistance(all, 5), "near") : markMe()}
    ${recent.length ? heading("Recent", "h-recent") + rows(recent, "recent") : ""}
    ${heading("By area", "h-area")}<div class="rows" data-k="areas">${site.zones.filter(count).map((z) => `<button class="row" data-area="${z.id}" data-k="a${z.id}">${glyph("landmark")}<span class="tx"><b>${esc(zoneName(z.id))}</b>
      <small><span>${count(z)} places</span>${levelTag(levelOf(z.id))}</small></span>${icon("next", "chev")}</button>`).join("")}</div>
    ${all.length <= 40 ? kinds.map((c) => heading(esc(label(c)), "h-" + c) + rows(all.filter((p) => p.cat === c), "l-" + c)).join("") : ""}`;
}

function results(q) {
  const here = search([...allPlaces(), ...site.zones.map((z) => ({ key: "z:" + z.id, title: z.name, cat: "people", zone: null, node: places(site).find((p) => p.key === "z:" + z.id)?.node, names: [z.name, hindi(z.name)] }))
    .filter((z) => !site.monuments.some((m) => m.title === z.title))], q).slice(0, 12);
  const out = search(listings().map((l) => ({ l, names: [l.name, hindi(l.name), hindi(shortName(l)), l.craft, hindi(l.craft)], about: [l.area] })), q).slice(0, 6).map((x) => x.l);
  if (!here.length && !out.length) return `<p class="hush" data-k="none">Nothing here with that name.</p>`;
  return `${here.length ? rows(here, "hits") : ""}${out.length ? heading(`Around ${inCity()}`, "h-out") + `<div class="rows" data-k="out">${out.map(cityRow).join("")}</div>` : ""}`;
}

function place(id) {
  const m = monument(id);
  if (!m) return `<h1>Not found</h1><p>That ${esc(words().poi)} isn't in this guide.</p>`;
  const lv = levelOf(m.zone_id), min = minutesFromHere(m);
  const note = ui.plaqueNote?.id === m.id
    ? `<div class="note green" data-k="plaque">${icon("pin")}<span><b>You're at the ${esc(m.title)}</b> <span>${esc(ui.plaqueNote.text)}</span></span></div>` : "";
  return `<div class="head" data-k="head"><button class="icon-btn" data-back aria-label="Back">${icon("back")}</button>
      <div class="tx"><h1>${esc(m.title)}</h1>${zoneName(m.zone_id) !== m.title ? `<small>${esc(zoneName(m.zone_id))}</small>` : ""}</div>
      ${lv ? `<span class="lvl ${lv}">${LEVEL_WORD[lv]}</span>` : ""}</div>${note}
    <div class="acts" data-k="acts"><button class="gold" data-to="m:${m.id}">${icon("go")}<span>Take me there</span>${min ? `<em>${min} min</em>` : ""}</button>
      <button class="soft" id="listen" aria-pressed="${ui.speaking}">${icon(ui.speaking ? "stop" : "sound")}<span>${ui.speaking ? "Stop" : "Listen"}</span></button></div>
    ${liveAr() && m.zone_id === (site.site.ar_wall.zone || m.zone_id) ? arButton() : ""}
    <img class="photo" data-k="photo" src="${esc(m.image)}" alt="${esc(m.title)}">
    <p class="lead">${esc(m.summary)}</p>
    <p class="story">${esc(m.story)}</p>`;
}

function directions(r) {
  const all = places(site), here = store.get("here"), arrived = r.steps.length === 1;
  const crowded = r.crowdedZones.map(zoneName).join(", ");
  const groups = [["Gates", "Gates"], ["Monuments", words().pois], ["Facilities", "Facilities"], ["Zones", "Areas"]];
  const from = `<label class="from" data-k="from"><span>Starting from</span><select id="dirFrom">
      ${here ? `<option value="here" ${dir.from === "here" ? "selected" : ""}>My position</option>` : ""}
      ${groups.map(([g, label]) => { const items = all.filter((p) => p.group === g);
        return items.length ? `<optgroup label="${esc(label)}">${items.map((p) => `<option value="${esc(p.key)}" ${p.key === dir.from ? "selected" : ""}>${esc(placeName(p))}</option>`).join("")}</optgroup>` : ""; }).join("")}
    </select>${icon("down")}</label>`;
  const t = tour(), on = t && dir.to === "m:" + t.ids[t.i], next = on && t.r.stops[t.i + 1];
  const stop = on ? `<div class="tour" data-k="tour"><span class="tx"><small>Recommended route, stop ${t.i + 1} of ${t.ids.length}</small><b>${next ? `Then: ${esc(next.m.title)}` : "Last stop"}</b></span>
      <button class="${arrived ? "gold" : "soft"}" id="nextStop">${next ? "Next stop" : "Finish"}</button></div>` : "";
  return `<div class="head" data-k="head"><div class="tx">${arrived ? `<h1>You're here</h1>` : `<h1 class="big">${r.minutes} min</h1>`}
      <small>${arrived ? esc(placeName(r.to)) : `${r.metres} m to ${esc(placeName(r.to))}`}</small></div>
      <button class="icon-btn" id="clearRoute" aria-label="End directions">${icon("close")}</button></div>
    ${stop}${arrived ? "" : `<button class="gold big cam" id="cameraGuide" data-k="cam">${icon("camera")}<span>See the path on camera</span></button>`}
    ${crowded ? `<div class="note amber" data-k="cr">${icon("people")}<span>This way goes through ${esc(crowded)}, which is crowded.</span></div>` : ""}
    ${(crowd?.one_way || []).length ? `<div class="note violet" data-k="oneway">${icon("up")}<span><b>One-way walking</b> <span>is in place. This route follows it.</span><small>${crowd.one_way.map((o) => esc(`${o.from_name} → ${o.to_name}`)).join("<br>")}</small></span></div>` : ""}
    ${from}
    ${arrived ? "" : `<ol class="steps" data-k="steps">${r.steps.map((s) => `<li><span class="ar">${turnIcon(s.kind)}</span><span class="tx">${esc(s.text)}</span>${s.metres ? `<span class="m">${Math.round(s.metres)} m</span>` : ""}</li>`).join("")}</ol>`}
    ${arrived ? "" : `<label class="switch" data-k="avoid"><span>Avoid crowded areas</span><input type="checkbox" id="dirAvoid" ${dir.avoid ? "checked" : ""}></label>`}
`;
}

function welcome() {
  const hi = language() === "hi";
  return `<div class="welcome"><h1>Welcome to ${esc(siteName())}</h1>
    <p>${esc(words().welcome_line)}</p>
    <div class="pick" role="group" aria-label="Language"><button data-lang="en" lang="en" aria-pressed="${!hi}">English</button><button data-lang="hi" lang="hi" aria-pressed="${hi}">हिंदी</button></div>
    <label class="switch"><span><b>Share my location anonymously</b><small>Helps us guide visitors away from crowded areas. You can change this any time.</small></span>
      <input type="checkbox" id="welcomeLoc" checked></label>
    <button class="gold big" id="startVisit">Get my pass</button>
    <p class="hush">${icon("lock")}<span>No sign-up. We never ask your name.</span></p></div>`;
}
