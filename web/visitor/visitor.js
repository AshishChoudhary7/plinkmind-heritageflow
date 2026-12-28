// Audience Flow visitor app. Works on the site Wi-Fi with no internet, and keeps working if the Wi-Fi drops:
// the site content, images and the ticket are saved on the phone.
//
// This file draws the current screen, listens for live updates and handles taps. The rest:
//   core.js        site content, saved data, server calls        location.js    GPS and "I'm here"
//   directions.js  the chosen route                              route.js       finding the way (no screen code)
//   screens/       what each screen says, as HTML                morph.js       puts it on screen, changing only what differs
//   motion.js      springs, the sheet and the map's movement     icons.js       the icon set
//   city.js        attractions and shops around the site         suggest.js     what to suggest, and search (no screen code)
import { translateTree, setLanguage, language } from "./i18n.js";
import { icon } from "./icons.js";
import { morph } from "./morph.js";
import { $, api, app, crowd, currentTab, esc, hasExplore, loadSite, monument, online, registerVisitor, setCrowd, setOnline, site, store,
  toast, ui, visitState, visitorId, zoneName } from "./core.js";
import { findOrigin, sendPosition, startGps, stopGps } from "./location.js";
import { allowMotion, dir, exitGates, openCameraGuide, setDestination, showWayOut } from "./directions.js";
import { after, route, scene, sheet as sheetFor, mapHeight, tour, W } from "./screens/guide.js";
import { getTicket, refreshTicket, showBigQr, ticket } from "./screens/pass.js";
import { hush, listen } from "./screens/place.js";
import { ar, attraction, changeDraft, craft, dropFilter, quickFilter, endFilter, exploreScreen, filterSheet, guide } from "./screens/explore.js";
import { gps, me } from "./screens/me.js";
import { Camera, Sheet, calm } from "./motion.js";
import { bestRoute } from "./route.js";

const view = $("#view"), world = $("#world"), sheetBody = $("#sheetBody");
const pages = { ticket, places: exploreScreen, explore: exploreScreen, ar, gps, me, ardemo: ar, after, attraction, craft };
const onMap = ["home", "map", "monument", "crowd", "all"];         // screens shown as the sheet over the map

// phones that would struggle with see-through blur get solid controls instead
document.documentElement.classList.toggle("solid", (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4);

// ------------------------------------------------------------------ the map and the sheet
let looking = "";                 // what the map is showing, so it only moves when that changes
const camera = new Camera($("#stage"), world, { onTap: tapMap, onRest: tidyLabels });
const underTabs = () => innerHeight - $(".tabs").offsetTop || 74;
// low: the search, and the one thing under it
const lowHeight = () => { const n = sheetBody.querySelector("[data-low]"); return n ? sheetBody.offsetTop + n.offsetTop + n.offsetHeight + 8 + underTabs() : 214; };
let resting = "half";             // where the sheet belongs on this screen
const sheet = new Sheet($("#sheet"), sheetBody, $("#grip"), { peek: () => 86 + underTabs(), low: lowHeight });     // the handle and one line above the tab bar
const snap = sheet.snap.bind(sheet);
sheet.snap = (stop, speed) => {             // the map keeps clear of wherever the sheet stops
  const was = sheet.at;
  snap(stop, speed); makeRoom();
  if (was !== sheet.at && looking) camera.refit();
};

function makeRoom() {
  const top = 70 + ($("#emergency").hidden ? 0 : $("#emergency").offsetHeight + 8), bottom = ["full", "tall", "most"].includes(sheet.at) ? sheet.height("half") : sheet.resting;
  // a drawn floor plan is shown whole, as wide as the screen, right under the controls when the sheet is tall
  camera.pad = { top, bottom: site?.site.map.plain && bottom !== sheet.resting ? Math.max(bottom, innerHeight - top - innerWidth * mapHeight() / W) : bottom };
}

// names of places only where there is room, below the pin or else above it: the chosen one first, then big pins, then small ones
function tidyLabels() {
  const taken = [];
  const pins = [...world.querySelectorAll(".mpin")].sort((a, b) => b.classList.contains("chosen") - a.classList.contains("chosen") || a.classList.contains("small") - b.classList.contains("small"));
  for (const p of pins) {
    const m = p.querySelector(".mk").getBoundingClientRect();
    taken.push(m);
  }
  for (const p of pins) {
    const l = p.querySelector(".lb"), own = p.querySelector(".mk").getBoundingClientRect(), chosen = p.classList.contains("chosen");
    let r;
    const free = (up) => {
      l.classList.toggle("up", up); r = l.getBoundingClientRect();
      return !taken.some((t) => t.left !== own.left && r.left < t.right + 4 && r.right > t.left - 4 && r.top < t.bottom && r.bottom > t.top);
    };
    const show = free(false) || chosen || free(true);
    l.classList.toggle("no", !show);
    if (show) taken.push(r);
  }
}

async function tapMap(at) {
  if (!ui.picking) { if (sheet.at !== "fit") sheet.snap(sheet.stops[0]); return; }
  if (at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1) return;
  ui.picking = false;
  dir.from = "here";
  const zone = await sendPosition(+at.x.toFixed(4), +at.y.toFixed(4));
  if (crowd?.emergency) { showWayOut(); return; }
  render();
  sheet.snap(resting);
  toast(store.get("locOptIn", false) ? (zone ? `Got it: you're at ${zoneName(zone)}.` : "Position saved.") :
    "Position saved on your phone only (sharing is off).");
}

function showMe() {
  const here = store.get("here");
  if (!here) { ui.picking = true; render(); return; }
  const H = mapHeight();
  if (["full", "tall", "most"].includes(sheet.at)) sheet.snap(sheet.stops[0]);
  camera.fit({ x: here.x * W - 110, y: here.y * H - 110, w: 220, h: 220 });
}

// ------------------------------------------------------------------ drawing
// Show this HTML in el. If el already shows an earlier version of the same thing, only the differences change.
function fill(el, html, what = "") {
  const lang = language();
  if (el._html === html && el._what === what && el._lang === lang) return false;
  const t = document.createElement("template");
  t.innerHTML = html;
  if (lang === "hi") translateTree(t.content);
  const fresh = el._what !== what;
  if (fresh) el.replaceChildren(t.content); else morph(el, t.content);
  el._html = html; el._what = what; el._lang = lang;
  return fresh;
}

const arrive = (el, from) => { if (!calm() && !document.hidden) el.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" }); };

function render() {
  nameThePage();
  if (!site) {
    document.body.className = "";
    view.hidden = false;
    fill(view, `<div class="panel">Connect to the site Wi-Fi to load the guide.</div>`, "nosite");
    return;
  }
  const welcomed = !!store.get("welcomed");
  let [, name = "", arg] = location.hash.split("/");
  if (!pages[name] && !onMap.includes(name)) name = "home";
  if (!welcomed) name = "welcome";
  if (name === "crowd") name = "map";
  // once the visit is over the map of the site has done its work: one page takes its place, and only the pass keeps its button
  const over = welcomed && visitState() === "left";
  if (over && (onMap.includes(name) || name === "explore" || name === "places")) name = "after";
  document.body.classList.toggle("visit-over", over);
  const overMap = !pages[name];
  document.body.classList.toggle("welcoming", !welcomed);
  document.body.classList.toggle("on-map", overMap);
  view.hidden = overMap;

  const alarm = $("#emergency"), em = emergencyCard();
  fill(alarm, em);
  alarm.hidden = !em;
  document.body.style.setProperty("--alarm", em ? alarm.offsetHeight + 10 + "px" : "0px");
  if (!overMap || !welcomed) ui.picking = false;
  $("#pickbar").hidden = !ui.picking;

  if (name !== "monument") hush();
  if (overMap) drawGuide(name, arg);
  else if (fill(view, pages[name](arg), name === "attraction" ? name + arg : name === "places" ? "explore" : name)) arrive(view, "translateY(12px)");

  const active = overMap || name === "ar" || name === "ardemo" ? "home" : { places: "explore", attraction: "explore", craft: "explore" }[name] || name;
  const ex = $('.tabs a[data-tab="explore"]');
  ex.hidden = over || !hasExplore();
  $('.tabs a[data-tab="home"]').hidden = over;
  const shown = [...document.querySelectorAll(".tabs a")].filter((a) => !a.hidden);
  shown.forEach((a) => { if (a.dataset.tab === active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  const at = shown.findIndex((a) => a.dataset.tab === active);
  $(".tabs").style.setProperty("--n", shown.length);
  $(".tabs").style.setProperty("--at", Math.max(0, at));
  $(".tabs").classList.toggle("none", at < 0);
  $(".me-btn").classList.toggle("on", active === "me" || active === "gps");
}
app.render = render;

function drawGuide(name, arg) {
  const r = name === "map" ? route() : null;
  const first = !looking;
  if (camera.H !== mapHeight() || first) {
    camera.size(W, mapHeight());
    $("#backdrop").style.backgroundImage = `url("${site.site.map.image}")`;
  }
  const map = scene(name, arg, r), s = sheetFor(name, arg, r);
  fill(world, map.html, "map");
  const wasLow = sheet.at === "low" && lowHeight();
  const fresh = fill(sheetBody, s.html, s.kind);
  resting = s.start;
  if (fresh) {
    sheetBody.scrollTop = 0;
    sheet.setStops(s.stops, ui.picking ? s.stops[0] : s.start);
    if (!first) arrive(sheetBody, s.kind.startsWith("start") ? "translateX(-14px)" : "translateX(14px)");
  } else if (ui.picking && sheet.at !== s.stops[0]) sheet.snap(s.stops[0]);
  else if (wasLow && wasLow !== lowHeight()) sheet.snap("low");          // the advice is taller or shorter than what was there
  makeRoom();
  const want = `${map.key}|${s.kind}`;
  if (want !== looking) {
    looking = want;
    camera.fit(map.focus, { jump: first, margin: name === "monument" ? 24 : r ? 64 : 12, max: name === "monument" ? 1.3 : 1.6, fill: map.key === "all" && !site.site.map.plain });
  }
  requestAnimationFrame(tidyLabels);
}

addEventListener("resize", () => { sheet.resize(); if (site) { looking = looking && "resized"; render(); } });

// header language button: English <-> Hindi
function applyLanguage() {
  const b = $("#langBtn"), hi = language() === "hi";
  b.textContent = hi ? "EN" : "हिं"; b.lang = hi ? "en" : "hi";
  for (const el of [$(".tabs"), $("#pickbar"), $("#sheet .map-btns"), $("#grip").parentElement.firstElementChild]) translateTree(el);
  setOnline(online);                                    // rewrites the header pill in the current language
}
document.addEventListener("click", (e) => {
  const pick = e.target.closest("[data-lang]");
  if (!e.target.closest("#langBtn") && !pick) return;
  setLanguage(pick ? pick.dataset.lang : language() === "hi" ? "en" : "hi");
  store.set("lang", language());
  render();
  applyLanguage();
  if (sheet.at === "fit") sheet.snap("fit");           // the texts have a different length now
});

function nameThePage() {
  if (!site) return;
  document.title = `${site.site.name} · Audience Flow`;
  document.body.classList.toggle("plain-map", !!site.site.map.plain);
  const t = $(".top .title");
  if (t) t.textContent = site.site.name;
}

// ------------------------------------------------------------------ emergency
function emergencyCard() {
  const em = crowd?.emergency;
  if (!em || visitState() === "left") return "";
  const leaving = currentTab() === "map" && dir.to?.startsWith("gate:");
  const exits = exitGates();
  return `<div role="alert"><b class="em-head">${icon("alert")}<span>Emergency: please leave now</span></b>
      ${leaving ? "" : `<p>${esc(em.message)}</p>`}
      ${exits.length ? `<p>Exit${exits.length > 1 ? "s" : ""}: <b>${exits.map((g) => esc(g.name)).join(", ")}</b>. Don't run; help others if you can.</p>` : ""}
      ${leaving ? "" : `<button id="wayOut">Show me the way out</button>`}</div>`;
}

// ------------------------------------------------------------------ live crowd info
function listenCrowd() {
  const es = new EventSource("../api/stream/visitor");
  const meaning = (c) => JSON.stringify([c?.zones?.map((z) => [z.level, z.pct]), c?.recommend, c?.entry_on_hold,
    c?.emergency?.id, (c?.one_way || []).map((o) => o.id)]);
  es.addEventListener("crowd", (e) => {
    const before = crowd;
    setCrowd(JSON.parse(e.data));
    setOnline(true);
    if (meaning(before) === meaning(crowd)) return;           // nothing a visitor would notice
    if (crowd.recommend?.zone && crowd.recommend.zone !== before?.recommend?.zone && navigator.vibrate) {
      navigator.vibrate([80, 60, 80]);
    }
    if (crowd.recommend?.zone && crowd.recommend.zone !== before?.recommend?.zone && currentTab() !== "home") {
      const busy = (crowd.recommend.busy || []).filter((id) => id !== crowd.recommend.zone).map(zoneName);
      toast(`${busy.length ? `${busy.join(", ")} ${busy.length > 1 ? "are" : "is"} crowded. ` : ""}Try ${crowd.recommend.name || zoneName(crowd.recommend.zone)} first.`);
    }
    if (crowd.emergency && crowd.emergency.id !== before?.emergency?.id) {      // just started: buzz, go to the top
      if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]);
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (before?.emergency && !crowd.emergency) { render(); return; }          // over
    if (store.get("welcomed") && onMap.includes(currentTab()) && !ui.picking) render();
  });
  es.onerror = () => setOnline(false);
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
    if (onMap.includes(currentTab()) && !ui.picking) render();
  } catch { /* not walking yet */ }
}

// ------------------------------------------------------------------ taps and changes
document.addEventListener("click", async (e) => {
  const el = e.target.closest("button, a");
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
    ["vid", "ticket", "qrsvg", "here", "locOptIn", "welcomed", "left", "seen", "recent", "tour"].forEach((k) => store.del(k));
    toast("Your data has been deleted.");
    setTimeout(() => { location.hash = "#/ticket"; location.reload(); }, 1200);
  }
  else if (el.id === "listen") listen(monument(location.hash.split("/")[2]));
  else if (el.id === "imHere") { ui.picking = true; render(); }
  else if (el.id === "pickCancel") { ui.picking = false; render(); sheet.snap(resting); }
  else if (el.id === "locate") showMe();
  else if (el.id === "zoomIn") camera.zoomBy(1.6);
  else if (el.id === "zoomOut") camera.zoomBy(1 / 1.6);
  else if (el.id === "bigQr") showBigQr();
  else if (el.id === "clearQ") { ui.q = ""; $("#q").value = ""; render(); $("#q").focus(); }
  else if (el.id === "wayOut") showWayOut();
  else if (el.hasAttribute("data-back")) { if (moves > 0) { goingBack = true; history.back(); } else location.hash = "#/"; }
  else if (el.dataset.seen) seen(el.dataset.seen);             // the link itself opens the map
  else if (el.dataset.skip) { seen(el.dataset.skip); render(); }
  else if (el.dataset.cat != null) { ui.pick.cat = el.dataset.cat; render(); }
  else if (el.dataset.area != null) { ui.pick.area = el.dataset.area; render(); sheetBody.scrollTop = 0; }
  else if (el.dataset.guide === "all") { guide.all = true; render(); }
  else if (el.id === "openFilter") openFilter();
  else if (el.dataset.fs) { if (endFilter(el.dataset.fs)) drawFilter(); else { filterBox.close(); if (el.dataset.fs === "show") await showChosen(); } }
  else if (el.dataset.quick) { quickFilter(el.dataset.quick, el.dataset.value); render(); }
  else if (el.dataset.drop) { dropFilter(el.dataset.drop, el.dataset.value); render(); }
  else if (el.id === "startTour") { const t = tour(), r = bestRoute(site), ids = r.stops.map((s) => s.m.id); store.set("tour", { ids, i: t?.i || 0 }); setDestination("m:" + ids[t?.i || 0]); }
  else if (el.id === "nextStop") nextStop();
  else if (el.id === "clearRoute") { dir.to = null; location.hash = "#/"; }
  else if (el.id === "cameraGuide") openCameraGuide();
  else if (el.id === "openAr") { await allowMotion(); location.href = "ar/rebuild.html?go"; }
  else if (el.dataset.to) setDestination(el.dataset.to);
});

const seen = (id) => store.set("seen", [...new Set([...store.get("seen", []), id])]);      // suggestions already used or put aside
let moves = 0, goingBack = false;       // screens opened since the app started, so Back knows whether there is one to go back to

function nextStop() {
  const t = tour();
  if (!t) return;
  if (t.i + 1 < t.ids.length) { store.set("tour", { ids: t.ids, i: t.i + 1 }); setDestination("m:" + t.ids[t.i + 1]); }
  else { store.del("tour"); dir.to = null; location.hash = "#/"; toast("You've seen the whole route."); }
}

// ------------------------------------------------------------------ the filter window of Explore
const filterBox = document.createElement("dialog");
filterBox.className = "filter-sheet"; filterBox.setAttribute("aria-labelledby", "fsT"); document.body.append(filterBox);
const drawFilter = () => fill(filterBox, filterSheet(), "filter");
function openFilter() { drawFilter(); filterBox.showModal(); }
filterBox.addEventListener("change", (e) => { if (e.target.dataset.f) { changeDraft(e.target); drawFilter(); } });
filterBox.addEventListener("close", () => endFilter("close"));
filterBox.addEventListener("click", (e) => { if (e.target === filterBox) filterBox.close(); });          // a tap outside it
async function showChosen() {
  if (guide.sort === "me") { guide.origin = await findOrigin(); if (guide.origin?.label !== "from you") toast("Your position isn't known, so this is measured from the site."); }
  render(); document.getElementById("exploreTop")?.scrollIntoView({ block: "start" });
}

// "Where to?": typing filters, and the sheet makes room for the keyboard
document.addEventListener("focusin", (e) => { if (e.target.id === "q") sheet.snap("full"); });
document.addEventListener("input", (e) => { if (e.target.id === "q") { ui.q = e.target.value; render(); } else if (e.target.id === "eq") { guide.q = e.target.value; render(); } });

document.addEventListener("change", async (e) => {
  if (e.target.id === "dirFrom") { dir.from = e.target.value; render(); return; }
  if (e.target.id === "dirAvoid") { dir.avoid = e.target.checked; render(); return; }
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
  history.replaceState(null, "", location.pathname + location.hash);
  const m = monument(id);
  if (m && store.get("welcomed")) {
    const zone = await sendPosition(m.x, m.y);
    ui.plaqueNote = { id: m.id, text: zone
      ? `Scanned from the plaque. Your position at ${zoneName(zone)} helps the site manage crowds.`
      : "Scanned from the plaque. (Location sharing is off, so your position stays on this phone.)" };
    render();
    setTimeout(() => { ui.plaqueNote = null; }, 60000);
  }
}

window.addEventListener("hashchange", async () => {
  const [, tab] = location.hash.split("/");
  moves += goingBack ? -1 : 1; goingBack = false;
  if (!["all", "monument", "map"].includes(tab)) ui.pick = { cat: "", area: "" };
  if (ui.q) { ui.q = ""; }
  if (guide.q && !["explore", "attraction", "craft", "places"].includes(tab)) guide.q = "";
  if (tab === "ticket") refreshTicket();
  render();
  window.scrollTo(0, 0);
  if (location.hash === "#/explore/around") document.getElementById("exploreTop")?.scrollIntoView();
  const eq = document.getElementById("eq"); if (eq && eq.value !== guide.q) eq.value = guide.q;          // back from a place: the search is still there
});

// ------------------------------------------------------------------ start
(async () => {
  applyLanguage();
  sheet.resize();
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
