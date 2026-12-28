// The camera guide: look around once, and a blue path appears on the floor.
//
//   1. Look around   a few pictures go to the site server, which answers "you are here, facing this way" (server: look.py)
//   2. Walk          the position is carried on: by the phone's own AR in Chrome on Android; on iPhone by following the room in the
//                    camera picture (hold.js), and by turns and steps for the moments when there is too little to see
//   3. Check         every few seconds one more picture corrects small errors
//   4. When unsure   the path goes away and it asks for another look. It never keeps pointing somewhere it isn't sure of.
//
// Address: guide.html?to=m:M06   and, to try it without a phone or a scan, &practice
import * as THREE from "three";
import { places, planRoute, zoneAt } from "../route.js";
import { addTranslations, language, setLanguage, tr, translateTree } from "../i18n.js";
import { Path3D, along, planOf, pointAt } from "./path3d.js";
import { Practice } from "./practice.js";
import { Sensors } from "./sense.js";
import { XRCam, snap, xrPossible } from "./xrcam.js";
import { Hold } from "./hold.js";
import { lens, note, openCamera, phone, watch, watched } from "./camera.js";

const $ = (id) => document.getElementById(id), ask = new URLSearchParams(location.search), practice = ask.has("practice");
const KEY = location.pathname.split("/visitor")[0].replace(/^\//, ""), saved = (k) => { try { return JSON.parse(localStorage.getItem((KEY ? `hf.${KEY}.` : "hf.") + k)); } catch { return null; } };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), UP = new THREE.Vector3(0, 1, 0);
const STEP_M = 0.65, LOOK_EVERY = 4, TRUST_M = { steps: 14, xr: 45, practice: 14 };          // how far to walk without a fresh check

setLanguage(ask.get("lang") || saved("lang") || "en");
addTranslations({ "Getting ready": "तैयारी हो रही है", "This takes a moment.": "बस एक पल।", "Start": "शुरू करें", "Turn left": "बाएँ मुड़ें", "Turn right": "दाएँ मुड़ें", "Hold up your phone": "अपना फ़ोन ऊपर उठाएँ", "Show me the way": "मुझे रास्ता दिखाएँ",
  "Turn slowly, so the camera can see the room. The path appears by itself.": "धीरे-धीरे घूमें, ताकि कैमरा कमरे को देख सके। रास्ता अपने आप दिखेगा।", "Turn slowly": "धीरे-धीरे घूमें", "Finding where you are": "आपकी जगह ढूँढ रहे हैं",
  "Point at doors, signs and corners.": "दरवाज़ों, साइनों और कोनों की ओर दिखाएँ।", "Still looking. Keep turning, or take a few steps.": "अभी ढूँढ रहे हैं। घूमते रहें, या कुछ कदम चलें।", "I'll set it myself": "मैं ख़ुद बताऊँगा",
  "Where are you?": "आप कहाँ हैं?", "This way": "इसी तरफ़", "Look around again": "फिर से चारों ओर देखें", "You're here": "आप पहुँच गए", "Back to the map": "नक्शे पर वापस", "New route": "नया रास्ता", "Look up while you walk.": "चलते समय सामने देखें।",
  "The camera isn't available": "कैमरा उपलब्ध नहीं है", "Allow the camera for this page in the browser's settings, then try again.": "ब्राउज़र की सेटिंग में इस पेज के लिए कैमरा चालू करें, फिर कोशिश करें।", "Try again": "फिर कोशिश करें",
  "This place hasn't been scanned yet": "इस जगह का स्कैन अभी नहीं हुआ है", "Checking where you are. Hold the phone up.": "आपकी जगह जाँच रहे हैं। फ़ोन ऊपर रखें।", "Are you there?": "क्या आप पहुँच गए?", "Yes, I'm here": "हाँ, मैं यहाँ हूँ", "Not yet": "अभी नहीं", "Found you": "आपकी जगह मिल गई", "Allow motion": "मोशन की अनुमति दें", "Without the phone's motion sensors the path can't stay on the floor. Close this page, open it again and choose Allow.": "फ़ोन के मोशन सेंसर के बिना रास्ता फ़र्श पर नहीं टिक सकता। पेज बंद करें, फिर खोलें और अनुमति दें।",
  "Choose where you are and the path starts from there.": "बताएँ कि आप कहाँ हैं, रास्ता वहीं से शुरू होगा।" });
if (language() === "hi") translateTree($("sheet"));
if (saved("site")?.site?.translations?.hi) addTranslations(saved("site").site.translations.hi);

// ------------------------------------------------------------------ what we know
let site, plan, place, sim, xr, sensors, hold = null, held = false, status = {};
const me = { x: 0, z: 0, h: 1.5, turn: 0, known: false, walked: 0, dx: 0, dz: 0, dturn: 0 };          // d…: a correction still being blended in
const S = new THREE.Quaternion(), Q = new THREE.Quaternion(), origin = new THREE.Vector3();          // origin: where the AR session's zero is (xr only)
let focal = 0.8, mode = "steps", stage = "start", line = null, total = 0, at = { s: 0, away: 0 }, offSince = 0, arrived = false, auto = false, sureAt = 0, askAt = 0;          // sureAt: when the camera last confirmed the position. 0: never, it was set by hand

const renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.autoClear = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.05, 80), root = new THREE.Group(), path = new Path3D();
root.add(path.group); scene.add(root); path.want = 0;

function resize() {
  if (renderer.xr.isPresenting) return;
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  sim?.resize(w, h);
  const v = $("cam"), vw = sim ? w : v.videoWidth || w, vh = sim ? h : v.videoHeight || h, k = Math.max(w / vw, h / vh);         // the picture fills the screen, so it is cut
  camera.aspect = w / h; camera.fov = sim ? sim.camera.fov : 2 * Math.atan(h / 2 / (focal * Math.max(vw, vh) * k)) * 180 / Math.PI; camera.updateProjectionMatrix();
}
addEventListener("resize", resize); $("cam").addEventListener("loadedmetadata", resize);

const facing = (q) => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.atan2(-f.x, -f.z); };        // 0 = up the map, growing to the left

// ------------------------------------------------------------------ the sheet at the bottom
let shown = "";
function say(html, key = html) {
  if (shown === key) return;
  shown = key; $("sheet").innerHTML = html; $("sheet").hidden = !html;
  if (language() === "hi") translateTree($("sheet"));
}
function toast(text) { const t = $("toast"); t.textContent = tr(text); t.style.opacity = 1; clearTimeout(toast.t); toast.t = setTimeout(() => { t.style.opacity = 0; }, 2200); }
const buzz = (p) => navigator.vibrate?.(p);
const leave = () => { xr?.session?.end().catch(() => {}); if (history.length > 1 && document.referrer.startsWith(location.origin)) history.back(); else location.href = "../#/map"; };

function welcome() {
  stage = "start"; path.want = 0; $("top").hidden = true;
  say(`<h1>${esc(tr(place.title))}</h1><p>${status.ready || sim ? "Turn slowly, so the camera can see the room. The path appears by itself." : "Choose where you are and the path starts from there."}</p><button class="gold" id="go">Start</button><button class="plain" id="out">Back to the map</button>`, "start");
}

const RING = 2 * Math.PI * 31;
function lookScreen(share, slow) {
  if (shown !== "look") {
    say(`<div id="turning"><svg id="ring" viewBox="0 0 74 74" aria-hidden="true"><circle class="bg" cx="37" cy="37" r="31"/><circle class="on" cx="37" cy="37" r="31" stroke-dasharray="${RING}" stroke-dashoffset="${RING}"/><rect class="phone" x="29" y="23" width="16" height="28" rx="3.500" fill="#14213d"/></svg>
      <div><h1 id="lookT">Turn slowly</h1><p id="lookP">Point at doors, signs and corners.</p></div></div><button class="plain" id="mine">I'll set it myself</button>`, "look");
  }
  document.querySelector("#ring .on").style.strokeDashoffset = RING * (1 - share);
  $("lookP").textContent = tr(slow ? "Still looking. Keep turning, or take a few steps." : "Point at doors, signs and corners.");
}

function setMyself(intro = "Where are you?") {
  stage = "mine"; path.want = 0; $("top").hidden = true;
  const here = saved("here"), all = places(site).filter((p) => p.node && !p.key.startsWith("z:")), title = (p) => p.monument?.title || p.label;
  const near = here && all.map((p) => [Math.hypot(site.paths.nodes[p.node].x - here.x, site.paths.nodes[p.node].y - here.y), p.key]).sort((a, b) => a[0] - b[0])[0]?.[1];
  const list = all.filter((p) => p.key !== place.key);
  const html = (key) => { const from = list.find((p) => p.key === key) || list[0], r = planRoute(site, from, place), to = r?.path[1]?.name || title(place);
    return `<h1>${intro}</h1><select id="from" aria-label="Where are you?">${list.map((p) => `<option value="${esc(p.key)}" ${p === from ? "selected" : ""}>${esc(tr(title(p)))}</option>`).join("")}</select>
      <p>${language() === "hi" ? `फ़ोन को यहाँ की ओर करें: ${esc(tr(to))}` : `Now point the phone at the ${esc(to.replace(/^the /, ""))}.`}</p><button class="gold" id="thisway">This way</button>${status.ready || sim ? `<button class="plain" id="lookagain">Look around again</button>` : ""}`; };
  say(html(near), "mine" + near);
  $("sheet").onchange = (e) => { if (e.target.id === "from") { const v = e.target.value; say(html(v), "mine" + v); } };
}
function thisWay() {
  sureAt = 0; hold?.t.forget(); note("set by hand", { from: $("from").value });
  const from = places(site).find((p) => p.key === $("from").value), r = planRoute(site, from, place), a = plan.at(r.path[0]), b = plan.at(r.path[1] || r.path[0]);
  fix({ x: a.x, z: a.z, h: me.h, turn: wrap(Math.atan2(-(b.x - a.x), -(b.z - a.z)) - facing(S)) }, true);
}

// ------------------------------------------------------------------ looking: pictures out, an answer back
const shots = []; let sending = false, lookAt = 0, tries = 0, lastShot = null;
function shoot() {
  const q = S.toArray().map((v) => +v.toFixed(5)), move = me.walked;
  if (sim) return { ...(status.ready ? snap(renderer, sim.scene, sim.camera, 480, 640) : { jpeg: "" }), q, move, x: me.x, z: me.z, true: [sim.x, sim.z] };
  if (xr) { const p = xr.picture(); return p && { jpeg: p.jpeg, q, move, x: me.x, z: me.z, pos: p.pos }; }
  const s = hold?.shot(S);
  return s && { ...s, move, x: me.x, z: me.z };
}

async function where(list) {
  if (sim && !status.ready) {                                 // practice without a practice scan: a pretend answer, a little off like a real one
    await new Promise((ok) => setTimeout(ok, 500));
    const n = () => (Math.random() - .5), [x, z] = list[list.length - 1].true;
    return { found: true, x: (x + n() * .4) / plan.W, y: (z + n() * .4) / plan.H, height: 1.5, turn: sim.off + n() * .035, focal: 0.77 };
  }
  const old = saved("here"), here = me.known && sureAt ? { x: me.x / plan.W, y: me.z / plan.H } : old && !old.gps && Date.now() - old.at < 600000 ? old : null;          // GPS says nothing useful indoors
  const r = await fetch(`../../api/look/where${sim ? "?name=sim" : ""}`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: watched ? phone : null, lens: hold?.lens ?? null, pictures: list.map(({ jpeg, q }) => ({ jpeg, q })), near: here ? [here.x, here.y] : null, spots: !!hold, main: !!hold?.main, follow: (stage === "walk" && hold?.follow(plan.W, plan.H)) || null,
      last: stage === "walk" && hold && sureAt && !hold.good ? [me.x / plan.W, me.z / plan.H, me.h, hold.ahead ?? me.turn, now - sureAt] : null }) });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

function startLook() { stage = "look"; path.want = 0; shots.length = 0; lastShot = null; tries = 0; $("top").hidden = true; lookScreen(0); }

async function look(now) {
  if (sending) return;
  const turned = lastShot ? S.angleTo(lastShot) : 9;
  if (stage === "look" && (turned > 0.33 || now - (shots.at(-1)?.at ?? now) > 1.5) && steady()) {        // a new picture for every 19 degrees turned, or for a second and a half of walking
    const s = shoot();
    if (s) { s.at = now; shots.push(s); lastShot = S.clone(); while (shots.length > 7) shots.shift(); }
    const few = status.ai ? 1 : 3;                              // a server with the networks may know the place from one picture
    lookScreen(Math.min(.95, status.ai ? (tries + 1) / 5 : shots.length / 3), tries > 1);
    if (shots.length < few) return;
  } else if (stage === "walk" && (status.ready || sim) && now - lookAt > (hold ? 1.6 : LOOK_EVERY) && steady()) { const s = shoot(); if (!s) return; while (shots.length && (hold?.good || !hold || shots.length > 2 || now - shots[0].at > 5)) shots.shift(); s.at = now; shots.push(s); }          // when it has lost its hold, the last few together say more than one
  else return;
  sending = true; lookAt = now;
  const list = shots.slice(), was = stage, at0 = list[list.length - 1];
  try {
    const a = await where(list);
    if (stage !== was) return;
    if (a.found) {
      if (a.width_m && Math.abs(a.width_m - plan.W) > 0.05) { plan = planOf(site, a.width_m); path.setWalls(plan.walls); line = null; }
      if (hold) {                                              // from here on the picture itself holds the position
        const said = hold.answer(at0, { x: a.x * plan.W, y: a.height, z: a.y * plan.H, turn: a.turn, focal: a.focal, matches: a.matches, spots: a.spots });
        if (said === "odd") return;
        focal = hold.focal; resize();
      }
      // the phone may have moved since the pictures were taken: add that on
      const answer = { x: a.x * plan.W + (me.known ? me.x - at0.x : 0), z: a.y * plan.H + (me.known ? me.z - at0.z : 0), h: Math.max(1, Math.min(1.9, a.height)), turn: a.turn, pos: at0.pos };
      const guessed = !sureAt; sureAt = now;
      if (was === "look" || guessed) { fix(answer, true); if (guessed && was !== "look") { route(); toast("Found you"); } }          // set by hand until now: the camera knows better
      else if (hold?.good) { me.walked = 0; saveHere(); }
      else if (Math.hypot(answer.x - me.x, answer.z - me.z) < 3 || me.walked > 6) fix(answer, false);         // one odd answer mid-walk isn't believed
    } else if (was === "look") { tries++; while (shots.length > (status.ai ? 3 : 2)) shots.shift(); lookScreen(Math.min(.9, status.ai ? tries / 5 : shots.length / 3), tries > 1); }
  } catch (e) {
    if (was === "look") { tries++; shots.splice(0, 2); if (["404", "409", "503"].includes(e.message) || tries > 3) setMyself(e.message === "409" ? "This place hasn't been scanned yet" : undefined); }
  } finally { sending = false; }
}
const steady = () => (sim ? true : xr ? xr.tracking : (sensors?.rate ?? 0) < 70);

// the map in the visitor app starts from here too
function saveHere() { if (sim) return; try { localStorage.setItem((KEY ? `hf.${KEY}.` : "hf.") + "here", JSON.stringify({ x: me.x / plan.W, y: me.z / plan.H, at: Date.now() })); } catch { /* storage full */ } }
function fix(a, first) {
  if (first || !me.known) { Object.assign(me, { x: a.x, z: a.z, h: a.h, turn: a.turn, dx: 0, dz: 0, dturn: 0 }); buzz(40); }
  else { me.dx = a.x - me.x; me.dz = a.z - me.z; me.dturn = wrap(a.turn - me.turn); }          // slide there instead of jumping
  if (xr) { const p = (a.pos || xr.pos).clone().applyAxisAngle(UP, a.turn); if (first || !me.known) origin.set(a.x - p.x, 0, a.z - p.z); }
  me.known = true; me.walked = 0; saveHere();
  if (stage !== "walk") { stage = "walk"; arrived = false; say(""); $("top").hidden = false; route(); path.want = 1; toast("Look up while you walk."); }
}

// ------------------------------------------------------------------ the way
// On the best route (visitor app, "tour"): the stop after this one, if this place is the stop they were walking to.
function nextStop() {
  const t = saved("tour"), id = t && place.key === "m:" + t.ids[t.i] && t.ids[t.i + 1], m = id && site.monuments.find((q) => q.id === id);
  return m ? { ...places(site).find((q) => q.key === "m:" + id), title: m.title } : null;
}
function goOn() {
  const n = nextStop(), t = saved("tour");
  try { localStorage.setItem((KEY ? `hf.${KEY}.` : "hf.") + "tour", JSON.stringify({ ...t, i: t.i + 1 })); } catch { /* storage full: the guide still goes on */ }
  place = n; arrived = false; say(""); route();
}
function route() {
  const from = { x: me.x / plan.W, y: me.z / plan.H }, crowd = saved("crowd"), levels = Object.fromEntries((crowd?.zones || []).map((z) => [z.id, z.level]));
  const r = planRoute(site, null, place, { fromPoint: from, levels, avoid: true, oneWay: crowd?.one_way || [] });
  if (!r) return;
  const pts = r.path.map((n, i) => {
    const to = r.path[i + 1], was = r.path[i - 1]; if (!to || !was || !plan.isDoor(n)) return { ...plan.at(n), door: null };
    const id = zoneAt(site, to.x, to.y), other = id !== zoneAt(site, was.x, was.y);                 // an entrance in the middle of a hall isn't a doorway; a room inside an area has its own name
    const name = other ? site.zones.find((z) => z.id === id)?.name : / door$/i.test(n.name) ? n.name.replace(/ door$/i, "") : null;
    return { ...plan.at(n), door: name ? tr(name) : null };
  });
  if (Math.hypot(pts[0].x - me.x, pts[0].z - me.z) > 0.4) pts.unshift({ x: me.x, z: me.z });
  if (pts.length < 2) pts.push({ x: pts[0].x + .01, z: pts[0].z });
  path.setRoute(pts, tr(place.title)); line = path.line; total = line[line.length - 1].s; offSince = 0;
}

function follow(now) {
  if (!line) route();
  at = along(line, me.x, me.z);
  const left = Math.max(0, total - at.s), door = path.portals.find((p) => !p.passed && p.s > at.s - .2);
  const sure = sim || xr || (sureAt && now - sureAt < 4);
  if (left < 1.3 && !arrived && !sure) {                                 // steps alone can't say that: ask
    if (now > askAt) { askAt = now + 9; say(`<h1>Are you there?</h1><p>${esc(tr(place.title))}</p><button class="gold" id="yes">Yes, I'm here</button><button class="plain" id="notyet">Not yet</button>`, "ask" + now); }
  } else if (left < 1.3 && !arrived) { arrived = true; auto = false; buzz([80, 60, 80]); const n = nextStop(); say(`<h1>You're here</h1><p>${esc(tr(place.title))}</p>${n ? `<button class="gold" id="nextstop">${language() === "hi" ? `आगे: ${esc(tr(n.title))}` : `Next stop: ${esc(n.title)}`}</button><button class="plain" id="out">Back to the map</button>` : `<button class="gold" id="out">Back to the map</button>`}`, "end" + place.key); }
  $("far").textContent = arrived ? tr("You're here") : `${Math.max(1, Math.round(left))} ${language() === "hi" ? "मी" : "m"}`;
  $("next").textContent = arrived ? tr(place.title) : door ? (language() === "hi" ? `अगला दरवाज़ा: ${door.name}` : `Through the door to ${door.name}`) : (language() === "hi" ? `${tr(place.title)} तक` : `to ${place.title}`);
  const goal = pointAt(line, Math.min(total, at.s + 1.8)), off = wrap(Math.atan2(-(goal.x - me.x), -(goal.z - me.z)) - facing(Q));
  $("left").hidden = arrived || off < .45; $("right").hidden = arrived || off > -.45;
  if (at.away > 2.4 && !arrived) { offSince ||= now; if (now - offSince > 1.5) { route(); toast("New route"); buzz([60, 40, 60]); } } else offSince = 0;
  const unsure = !sure && !arrived && status.ready; $("top").classList.toggle("unsure", unsure); if (unsure) $("next").textContent = tr("Checking where you are. Hold the phone up.");
  if (me.walked > (status.ready && !sureAt ? 6 : status.ready || sim ? TRUST_M[mode] : 30)) { me.known = false; if (status.ready || sim) startLook(); else setMyself(); }          // too long without a check
}

// ------------------------------------------------------------------ every frame
const clock = new THREE.Clock(); let now = 0, byHand = 0;
function frame(_, xrFrame) {
  const dt = byHand || Math.min(.1, clock.getDelta()); now += dt;
  if (sim) { if (auto && line && stage === "walk") sim.follow(dt, pointAt(line, Math.min(total, along(line, sim.x, sim.z).s + .9))); sim.tick(dt); sim.sensed(S); }
  else if (xr) { if (xr.update(xrFrame)) S.copy(xr.q); }
  else if (sensors) S.copy(sensors.q);

  const k = Math.min(1, dt * 3);                                                                  // blend corrections in over about a second
  const bx = me.dx * k, bz = me.dz * k, bt = me.dturn * k; me.dx -= bx; me.dz -= bz; me.dturn -= bt; me.turn = wrap(me.turn + bt);
  if (xr) {
    const p = xr.pos.clone().applyAxisAngle(UP, me.turn);
    if (bt) { const o = xr.pos.clone().applyAxisAngle(UP, me.turn - bt); origin.x += o.x - p.x; origin.z += o.z - p.z; }      // turn about the person, not about the session's zero
    origin.x += bx; origin.z += bz;
    const x = p.x + origin.x, z = p.z + origin.z; me.walked += me.known ? Math.min(.5, Math.hypot(x - me.x, z - me.z)) : 0; me.x = x; me.z = z;
    root.rotation.y = -me.turn; root.position.set(-origin.x, xr.floor ? 0 : xr.pos.y - me.h, -origin.z).applyAxisAngle(UP, -me.turn);
  } else { me.x += bx; me.z += bz; }
  held = false;
  if (hold) {
    held = hold.tick(dt, S) && me.known;
    if (held) { sureAt = now; hold.aim(camera); Object.assign(me, { x: camera.position.x, h: camera.position.y, z: camera.position.z, turn: hold.turn, dx: 0, dz: 0, dturn: 0, walked: 0 }); }
  }
  if (held) Q.copy(camera.quaternion); else Q.setFromAxisAngle(UP, me.turn).multiply(S);
  camera.position.set(me.x, me.h, me.z); camera.quaternion.copy(Q);

  if (stage === "look" || stage === "walk") look(now);
  if (stage === "walk") follow(now); else $("left").hidden = $("right").hidden = true;
  const door = path.tick(dt, at.s);
  if (door && stage === "walk") { buzz(60); toast(door.name); }

  renderer.clear();
  if (sim) { renderer.render(sim.scene, sim.camera); renderer.clearDepth(); }
  renderer.render(scene, camera);
}

// a step was felt: move on in the direction the phone looks, drawn gently back towards the path
function stepped(dir = 1) {
  if (!me.known || xr || held) return;
  const a = facing(Q); me.x -= Math.sin(a) * STEP_M * dir; me.z -= Math.cos(a) * STEP_M * dir; me.walked += STEP_M;
  if (line) { const p = along(line, me.x, me.z); if (p.away < 1.5) { me.x += (p.x - me.x) * .25; me.z += (p.z - me.z) * .25; } }
}

// ------------------------------------------------------------------ starting
async function begin() {
  if (sim) { mode = "practice"; startLook(); return; }
  sensors ||= new Sensors();
  const moving = sensors.start();                              // must be asked for straight from the tap on iPhones
  if (await xrPossible()) {
    xr = await new XRCam(renderer).start($("ui"));
    if (xr) { mode = "xr"; xr.session.addEventListener("end", () => { xr = null; leave(); }); startLook(); return; }
  }
  try { await openCamera($("cam")); }
  catch { say(`<h1>The camera isn't available</h1><p>Allow the camera for this page in the browser's settings, then try again.</p><button class="gold" id="go">Try again</button><button class="plain" id="out">Back to the map</button>`, "nocam"); return; }
  if (!await moving) { note("no motion sensors"); say(`<h1>Allow motion</h1><p>Without the phone's motion sensors the path can't stay on the floor. Close this page, open it again and choose Allow.</p><button class="gold" id="go">Try again</button><button class="plain" id="out">Back to the map</button>`, "nomotion"); return; }
  sensors.onStep = stepped; hold = new Hold($("cam"), sensors, lens.label);
  if (status.ready) startLook(); else setMyself();
}

document.addEventListener("click", (e) => {
  const id = e.target.closest("button")?.id;
  if (id === "go") begin(); else if (id === "out" || id === "close") leave(); else if (id === "mine") setMyself(); else if (id === "again" || id === "lookagain") { me.known = false; if (status.ready || sim) startLook(); else setMyself(); }
  else if (id === "yes") { arrived = true; const n = nextStop(); say(`<h1>You're here</h1><p>${esc(tr(place.title))}</p>${n ? `<button class="gold" id="nextstop">${language() === "hi" ? `आगे: ${esc(tr(n.title))}` : `Next stop: ${esc(n.title)}`}</button>` : ""}<button class="plain" id="out">Back to the map</button>`, "end" + place.key); }
  else if (id === "notyet") { me.known = false; sureAt = 0; if (status.ready) startLook(); else setMyself(); }
  else if (id === "thisway") thisWay(); else if (id === "nextstop") goOn(); else if (id === "auto") { auto = !auto; if (!auto) sim.walking = 0; $("auto").textContent = auto ? "Stop" : "Walk it for me"; }
});
document.addEventListener("beforexrselect", (e) => e.preventDefault());

function practiceControls() {
  $("practice").hidden = false; $("walk").textContent = "Hold to walk"; $("auto").textContent = "Walk it for me";
  $("note").textContent = status.ready ? "Practice floor. Finding you with a real picture match." : "Practice floor. Drag to look around.";
  document.documentElement.style.setProperty("--low", "104px"); $("practice").style.bottom = "14px";
  $("walk").onpointerdown = () => { auto = false; sim.walking = 1; }; addEventListener("pointerup", () => { if (!auto) sim.walking = 0; });
  let drag = null;
  $("view").addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; auto = false; $("auto").textContent = "Walk it for me"; });
  addEventListener("pointermove", (e) => { if (!drag) return; sim.heading += (e.clientX - drag[0]) * .005; sim.pitch = Math.max(-1, Math.min(.6, sim.pitch + (e.clientY - drag[1]) * .004)); drag = [e.clientX, e.clientY]; });
  addEventListener("pointerup", () => { drag = null; });
  const keys = { ArrowUp: 1, w: 1, ArrowDown: -1, s: -1 };
  addEventListener("keydown", (e) => { if (e.target.closest("select")) return; if (keys[e.key]) { auto = false; sim.walking = keys[e.key]; } if (e.key === "ArrowLeft" || e.key === "a") sim.heading += .09; if (e.key === "ArrowRight" || e.key === "d") sim.heading -= .09; });
  addEventListener("keyup", (e) => { if (keys[e.key]) sim.walking = 0; });
}

(async () => {
  site = await fetch("../../api/site").then((r) => (r.ok ? r.json() : Promise.reject())).catch(() => saved("site"));
  if (!site?.paths) { say(`<h1>The map isn't ready</h1><button class="gold" id="out">Back to the map</button>`); return; }
  addTranslations(site.site.translations?.hi);
  status = await fetch(`../../api/look${practice ? "?name=sim" : ""}`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  place = places(site).find((p) => p.key === ask.get("to")) || places(site).filter((p) => p.monument).pop();
  place = { ...place, title: place.monument?.title || place.label };
  plan = planOf(site, status.map?.width_m); path.setWalls(plan.walls);
  if (practice) {
    sim = new Practice(plan); sim.onStep = stepped;
    const start = plan.at(saved("here") || site.paths.nodes[site.gates.find((g) => g.node)?.node]); sim.x = start.x; sim.z = start.z;
    practiceControls();
  }
  document.querySelector("#left span").textContent = tr("Turn left"); document.querySelector("#right span").textContent = tr("Turn right");
  resize(); welcome(); renderer.setAnimationLoop(frame);
  let frames = 0, at = performance.now(); const count = () => { frames++; requestAnimationFrame(count); }; if (!sim) count();
  if (!sim) watch("Path on camera", $("cam"), () => { const t = performance.now(), fps = Math.round(frames * 1000 / (t - at)); frames = 0; at = t; return { stage: { start: "waiting for Start", look: "looking around", mine: "choosing a place by hand", walk: arrived ? "arrived" : "walking" }[stage], fps, to: place.title, sure: !!(xr?.tracking || (sureAt && now - sureAt < 4)), spots: hold?.t.spots.length, left: $("far").textContent, sensors: sensors ? sensors.ready : null, tilt: sensors?.tilt, rate: sensors?.rate, steps: sensors?.steps,
    ...(me.known ? { x: me.x / plan.W, y: me.z / plan.H, facing: facing(Q) * 180 / Math.PI } : {}) }; });
  // Opened from the directions, the camera starts by itself where the phone allows it (iPhones: once motion was allowed there)
  const motion = window.DeviceOrientationEvent?.requestPermission, free = navigator.maxTouchPoints > 0 && !await xrPossible() && (typeof motion !== "function" || await DeviceOrientationEvent.requestPermission().catch(() => "") === "granted");          // the phone's own AR only starts from a tap
  if (free && ask.has("go") && !sim && stage === "start") begin();
  if (language() === "hi") translateTree(document.body);
  if (sim) window.guide = { sim, me, path, get stage() { return stage; }, get at() { return at; }, get total() { return total; }, get busy() { return sending; }, status,         // for the tests, which step time themselves
    step(dt) { renderer.setAnimationLoop(null); byHand = dt; frame(); } };
})();
