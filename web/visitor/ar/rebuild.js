// Digital reconstruction at the real place: the camera opens, the phone finds out where it is, and the wall that isn't there any more
// rises from the floor where it stood. Two ways to start, and both work at once:
//   by itself     the phone recognises the place from what the camera sees (server: look.py, the map called "main", or the one named in the site file)
//   by code       a printed code beside the ruin (Phones and QR page). It says what to rebuild; the place is recognised as above.
// The site file can ask for one of them only: "ar_wall": {"start": "auto" | "code" | "both"}.
// Nothing is drawn before the place is recognised. After that it stays put: Chrome on Android follows its own movement, and on
// iPhones slam.js keeps it standing in the room: after a few looks it is anchored to what the camera sees, not to the server's answers. What is rebuilt, and where, comes from the site file ("ar_wall"),
// in the metres of that scan: x and z along the floor, y up from it.
import * as THREE from "three";
import { Sensors } from "./sense.js";
import { XRCam, xrPossible } from "./xrcam.js";
import { Hold } from "./hold.js";
import { Slam } from "./slam.js";
import { lens, note, openCamera, phone, watch, watched } from "./camera.js";
import { addTranslations, language, setLanguage, tr, translateTree } from "../i18n.js";

const CODE = /rebuild\.html\?(?:.*&)?code=/, ask = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id), UP = new THREE.Vector3(0, 1, 0), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const facing = (q) => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.atan2(-f.x, -f.z); };
const say = (html) => { $("sheet").innerHTML = html; $("sheet").hidden = !html; if (language() === "hi") translateTree($("sheet")); };
const KEY = location.pathname.split("/visitor")[0].replace(/^\//, "");
try { setLanguage(ask.get("lang") || JSON.parse(localStorage.getItem((KEY ? `hf.${KEY}.` : "hf.") + "lang")) || "en"); } catch { /* English */ }
addTranslations({ "Rebuild the wall": "दीवार फिर से बनाएँ", "It rises in the real room, through your camera, and stays there while you walk around it.": "यह आपके कैमरे में असली कमरे में उठती है, और आपके चारों ओर घूमने पर भी वहीं रहती है।", "Open the camera": "कैमरा खोलें", "Back": "वापस", "Close": "बंद करें",
  "Look around slowly": "धीरे-धीरे चारों ओर देखें", "Now turn slowly": "अब धीरे-धीरे घूमें", "Scan the code": "कोड स्कैन करें", "Point the camera at the printed code beside the wall.": "कैमरे को दीवार के पास लगे कोड की ओर करें।", "Move the camera from the code to the wall.": "कैमरे को कोड से दीवार की ओर ले जाएँ।",
  "Point at walls, doors and desks. The wall appears once this place is recognised.": "दीवारों, दरवाज़ों और मेज़ों की ओर दिखाएँ। जगह पहचानते ही दीवार दिखेगी।", "Not found yet. Go closer to the panelled wall and the blue meeting pod, and keep turning.": "अभी जगह नहीं मिली। पैनल वाली दीवार और नीले मीटिंग पॉड के पास जाएँ और घूमते रहें।",
  "Hold still for a moment": "एक पल स्थिर रखें", "Found it": "मिल गई", "Point at the floor and the walls. The wall appears once it is fixed to the floor.": "फ़र्श और दीवारों की ओर दिखाएँ। फ़र्श पर टिकते ही दीवार दिखेगी।", "Turn left": "बाएँ मुड़ें", "Turn right": "दाएँ मुड़ें", "It's behind you. Turn around": "यह आपके पीछे है। पीछे मुड़ें", "Walk closer": "और पास जाएँ", "Hold the phone up and point at the walls": "फ़ोन ऊपर उठाएँ और दीवारों की ओर दिखाएँ", "Build it again": "फिर से बनाएँ", "Take it away": "हटाएँ", "Try again": "फिर कोशिश करें",
  "This can't start yet": "यह अभी शुरू नहीं हो सकता", "The camera isn't available": "कैमरा उपलब्ध नहीं है", "Allow the camera for this page in the browser's settings, then try again.": "ब्राउज़र की सेटिंग में इस पेज के लिए कैमरा चालू करें, फिर कोशिश करें।", "Allow motion": "मोशन की अनुमति दें",
  "The wall can only stay in its place if this page may use the phone's motion sensors. Close this page, open it again and choose Allow.": "दीवार अपनी जगह तभी रह सकती है जब यह पेज फ़ोन के मोशन सेंसर इस्तेमाल कर सके। पेज बंद करें, फिर खोलें और अनुमति दें।", "Nothing to rebuild here yet": "यहाँ अभी बनाने के लिए कुछ नहीं है",
  "This place needs its scan on the server first.": "पहले इस जगह का स्कैन सर्वर पर होना चाहिए।", "The site server can't be reached. Check that this phone is on the site Wi-Fi.": "सर्वर से संपर्क नहीं हो रहा। देखें कि फ़ोन यहाँ के वाई-फ़ाई पर है।" });
const leave = () => { xr?.session?.end().catch(() => {}); if (history.length > 1) history.back(); else location.href = "../#/ar"; };

const renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene(), root = new THREE.Group(), camera = new THREE.PerspectiveCamera(60, 1, 0.05, 60); scene.add(root);
let W, map, xr = null, sensors = null, stage = "start", focal = 0.75, built = 0, goal = 0, still = null, hold = null, code = ask.has("code"), told = 0, unsure = 0, since = 0;
let shown = false, wasOut = false;
const me = { x: 0, y: 1.5, z: 0, turn: 0 }, S = new THREE.Quaternion(), shots = [], tint = { value: new THREE.Color(1, 1, 1) };
let busy = false, lastShot = null, tries = 0, lookAt = 0, now = 0;

// ------------------------------------------------------------------ the wall
// It rises from the floor, panel by panel: the one at the real wall first, the next ones close behind.
const RISE = 4.2, LAG = .14;                         // seconds to full height; how far each panel is behind the one before
const vert = `varying vec2 q; varying vec3 N, V, P; void main() { q = uv; vec4 w = modelMatrix * vec4(position, 1.0); P = position; N = normalize(mat3(modelMatrix) * normal); V = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
function wall() {
  const len = W.r * (W.a1 - W.a0), g = new THREE.Group(), u = { p: { value: 0 }, tint };
  const joints = []; for (let s = .31; s < len; s += 1.22) joints.unshift(len - s);                      // where one panel ends and the next begins, along the wall
  const last = joints.length, up = (k, p) => { const t = Math.max(0, Math.min(1, p * (1 + LAG * last) - LAG * k)); return W.top * t * t * (3 - 2 * t); };
  const rise = `float up(float s) { float k = 0.0; ${joints.map((j) => `k += step(${j.toFixed(4)}, s);`).join(" ")} float t = clamp(p * ${(1 + LAG * last).toFixed(3)} - ${LAG.toFixed(3)} * k, 0.0, 1.0); return ${W.top.toFixed(3)} * t * t * (3.0 - 2.0 * t); }`;
  const skin = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: vert, fragmentShader: `uniform float p; uniform vec3 tint; varying vec2 q; varying vec3 N, V, P; ${rise}
    float seam(float a, float w, float f) { return clamp((w + f - abs(a)) / (2.0 * f), 0.0, 1.0); }
    void main() {
      float s = (1.0 - q.x) * ${len.toFixed(4)}, y = q.y * ${W.top.toFixed(3)}; if (y > up(q.x * ${len.toFixed(4)})) discard;
      bool low = y < ${W.seams[0].toFixed(3)};
      vec3 n = N * sign(dot(N, V)), c = low ? vec3(.775, .835, .862) : vec3(.262, .305, .338);
      float sheen = .5 + .5 * sin(atan(n.z, n.x) * 2.3 + 1.2), f = pow(1.0 - max(0.0, dot(n, V)), 4.0);
      c = c * (.90 + .13 * sheen) + (low ? .02 : .055) * sheen + f * .16;
      float k = max(max(seam(y - ${W.seams[0].toFixed(3)}, .004, fwidth(y)), seam(y - ${W.seams[1].toFixed(3)}, .004, fwidth(y))), seam(y - ${W.seams[2].toFixed(3)}, .004, fwidth(y)));
      k = max(k, (low ? .4 : .8) * seam(mod(s + .30, 1.22) - .61, .003, fwidth(s))); k = max(k, .45 * seam(y - .16, .002, fwidth(y))); k = max(k, .6 * seam(s - .035, .003, fwidth(s)));
      c *= (1.0 - .85 * k) * (1.0 - .42 * exp(-y / .10)) * (1.0 - .34 * exp(-(${W.top.toFixed(3)} - y) / .16));
      gl_FragColor = vec4(c * tint, 1.0); }` });
  for (const rad of [W.r + W.thick / 2, W.r - W.thick / 2]) {
    const n = 90, P = [], U = [], M = [], I = [];
    for (let i = 0; i <= n; i++) { const a = W.a0 + (W.a1 - W.a0) * i / n; for (const y of [0, W.top]) { P.push(W.o[0] + rad * Math.cos(a), y, W.o[1] + rad * Math.sin(a)); U.push(i / n, y / W.top); M.push(Math.cos(a), 0, Math.sin(a)); } if (i) { const b = i * 2; I.push(b - 2, b - 1, b, b, b - 1, b + 1); } }
    const e = new THREE.BufferGeometry(); e.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); e.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); e.setAttribute("normal", new THREE.Float32BufferAttribute(M, 3)); e.setIndex(I);
    const m = new THREE.Mesh(e, skin); m.frustumCulled = false; g.add(m);
  }
  // the top of each panel, seen while it is still below eye height, and the sides where a panel stands higher than the next
  const flat = new THREE.MeshBasicMaterial({ color: 0x55636e, side: THREE.DoubleSide }), side = new THREE.MeshBasicMaterial({ color: 0x33414e }), tops = [], sides = [], ends = [0, ...joints, len];
  for (let k = 0; k <= last; k++) {
    const a = W.a0 + ends[k] / W.r, b = W.a0 + ends[k + 1] / W.r, m = new THREE.Mesh(new THREE.RingGeometry(W.r - W.thick / 2, W.r + W.thick / 2, 40, 1, a, b - a).rotateX(Math.PI / 2), flat);
    m.position.set(W.o[0], 0, W.o[1]); m.frustumCulled = false; g.add(m); tops.push(m);
    const e = new THREE.Mesh(new THREE.BoxGeometry(W.thick, 1, .016).translate(0, .5, 0), side); e.position.set(W.o[0] + W.r * Math.cos(b), 0, W.o[1] + W.r * Math.sin(b)); e.rotation.y = -b; e.frustumCulled = false; g.add(e); sides.push(e);
  }
  // its shadow and its reflection in the floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: vert, fragmentShader: `uniform float p; varying vec2 q; varying vec3 N, V, P; ${rise}
    void main() { float a = atan(P.z, P.x), r = length(P.xz), at = clamp(a, ${W.a0.toFixed(4)}, ${W.a1.toFixed(4)}); float d = length(vec2(max(0.0, abs(r - ${W.r.toFixed(3)}) - ${(W.thick / 2).toFixed(3)}), abs(a - at) * ${W.r.toFixed(3)})), h = up((at - ${W.a0.toFixed(4)}) * ${W.r.toFixed(4)});
      gl_FragColor = vec4(0.0, 0.0, 0.0, .46 * exp(-d / .06) * smoothstep(0.0, .12, h) + .24 * exp(-d / .32) * smoothstep(0.0, 1.6, h)); }` }));
  floor.position.set(W.o[0], .004, W.o[1]); floor.renderOrder = -1; g.add(floor);
  // the real walls, unseen: the new wall comes out from behind them
  const hide = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  for (const [ax, az, bx, bz] of W.behind) { const l = Math.hypot(bx - ax, bz - az), m = new THREE.Mesh(new THREE.PlaneGeometry(l, 2.8), hide); m.position.set((ax + bx) / 2, 1.4, (az + bz) / 2); m.rotation.y = Math.atan2(-(bz - az), bx - ax); m.renderOrder = -5; g.add(m); }
  g.visible = false; root.add(g);
  return (dt) => {
    built += Math.max(-dt / RISE, Math.min(dt / RISE, goal - built)); u.p.value = built; g.visible = built > .002 && stage === "seen";
    for (let k = 0; k <= last; k++) { const h = up(k, built), next = k < last ? up(k + 1, built) : 0; tops[k].position.y = h; tops[k].visible = h > .004; sides[k].position.y = next; sides[k].scale.y = Math.max(.001, h - next); sides[k].visible = h - next > .004; }
  };
}

// ------------------------------------------------------------------ where am I?
function shoot() {
  if (still) return { jpeg: still, q: S.toArray() };
  if (xr) { const p = xr.picture(); return p && { jpeg: p.jpeg, q: S.toArray(), pos: p.pos }; }
  return hold?.shot(S);
}
const firm = () => !hold || still || hold.t.anchored;                  // it knows where the wall stands, and won't move it any more
const start = () => W.start || "both", need = () => (map.ai ? 1 : code ? 2 : 3);          // a server with the networks may know the place from one picture; a code already says which wall it is
async function look() {
  if (busy) return;
  const first = stage === "look", moved = lastShot ? S.angleTo(lastShot) : 9;
  if (first && !code && start() === "code") return;                             // this site waits for its printed code
  if (first ? moved < .3 && now - (shots.at(-1)?.at ?? now) < 1.5 : now - lookAt < (!firm() ? .15 : hold?.good && !hold.t.adrift ? 6 : 1.1) || (sensors?.rate ?? 0) > 60) return;
  const s = shoot(); if (!s) return;
  if (!first) while (shots.length && (hold?.good || xr || still || shots.length > 2 || now - shots[0].at > 5)) shots.shift();          // when it has lost its hold, the last few together say more than one
  s.at = now; shots.push(s); lastShot = S.clone(); while (shots.length > 6) shots.shift();
  if (first) { const b = document.querySelector("progress"); if (b) b.value = Math.min(1, shots.length / need()); if (shots.length < need()) return; }
  busy = true; lookAt = now; const list = shots.slice(), mid = (W.a0 + W.a1) / 2, wide = map.width;
  const near = [(W.o[0] + W.r * Math.cos(mid)) / wide, (W.o[1] + W.r * Math.sin(mid)) / wide / map.aspect];
  try {
    const r = await fetch(`../../api/look/where?name=${W.map || "wall"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: watched ? phone : null, lens: hold?.lens ?? null, main: !!hold?.main, last: !first && hold && !hold.good && unsure < 12 ? [me.x / wide, me.z / wide / map.aspect, me.y, hold.ahead ?? me.turn, unsure] : null, pictures: list.map(({ jpeg, q }) => ({ jpeg, q })), near, spots: !!hold && !still, follow: first || !hold ? null : hold.follow(wide, wide * map.aspect) }) });
    if (!r.ok) throw new Error(r.status);
    const a = await r.json(); told = 0;
    if (a.found) { map.width = a.width_m; found({ x: a.x * a.width_m, z: a.y * a.width_m * map.aspect, y: a.height, turn: a.turn, focal: a.focal, matches: a.matches, spots: a.spots }, list.at(-1), first); }
    else if (first) { tries++; while (shots.length > (map.ai ? 3 : need() - 1)) shots.shift(); if (tries > 1) $("tip").textContent = tr("Not found yet. Go closer to the panelled wall and the blue meeting pod, and keep turning."); }
  } catch (e) { trouble(e.message, first); }
  finally { busy = false; }
}
// says what is wrong, instead of leaving people turning in circles
function trouble(why, first) {
  if (!first || (!["409", "503"].includes(why) && ++told < 3)) return;          // a dropped connection gets another two tries
  const text = { 409: "This place needs its scan on the server first.", 503: "The server is missing its picture matching. Start it once with internet, so it can install it." }[why] || "The site server can't be reached. Check that this phone is on the site Wi-Fi.";
  stage = "stop"; say(`<h1>This can't start yet</h1><p>${text}</p><button class="gold" id="again">Try again</button><button class="plain" id="out">Back</button>`);
}
let origin = new THREE.Vector3(), slide = null;
function found(a, shot, first) {
  if (xr) { const p = (shot.pos || xr.pos).clone().applyAxisAngle(UP, a.turn); a.ox = a.x - p.x; a.oz = a.z - p.z; }
  else if (hold && !still) { if (hold.answer(shot, a) === "odd") return; focal = hold.focal; size(); }
  else if (a.focal) { focal = a.focal; size(); }
  unsure = 0;
  if (first) { Object.assign(me, a); if (xr) origin.set(a.ox, 0, a.oz); stage = "seen"; navigator.vibrate?.(40); controls(); }
  else if (xr ? Math.hypot(a.x - me.x, a.z - me.z) < 1.5 : !hold?.good) slide = a;                       // small corrections slide in
}

// ------------------------------------------------------------------ the printed code
let eyes = null, codeAt = 0;
async function readCode() {
  const v = $("cam"); if (code || start() === "auto" || !v.videoWidth || now - codeAt < .35) return;
  codeAt = now;
  try {
    eyes ||= "BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats()).includes("qr_code") ? new BarcodeDetector({ formats: ["qr_code"] }) : await jsqr();
    const hit = eyes.detect ? (await eyes.detect(v))[0]?.rawValue : eyes(v);
    if (hit && CODE.test(hit) && !code) { code = true; navigator.vibrate?.([40, 40, 40]); if (stage === "look") lookScreen(); }
  } catch { codeAt = now + 5; }
}
async function jsqr() {
  await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "/static/shared/vendor/jsqr/jsQR.js"; s.onload = ok; s.onerror = no; document.head.append(s); });
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
  return (v) => { const k = 640 / Math.max(v.videoWidth, v.videoHeight); c.width = v.videoWidth * k; c.height = v.videoHeight * k; g.drawImage(v, 0, 0, c.width, c.height); return window.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: "dontInvert" })?.data; };
}
// where the wall is from here: it builds itself the first time it is in view
const eye = new THREE.Vector3(), ahead = new THREE.Vector3();
function guide() {
  let text = "";
  if (stage === "seen") {
    camera.updateMatrixWorld(); root.updateMatrixWorld(); root.worldToLocal(camera.getWorldPosition(eye)); camera.getWorldDirection(ahead).transformDirection(root.matrixWorld.clone().invert());
    // Close by, the wall fills the view and its middle can be off to one side: what counts is whether any of it is in view
    let off = 9, far = 99; const look = Math.atan2(-ahead.x, -ahead.z), half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
    for (let i = 0; i <= 8; i++) { const a = W.a0 + (W.a1 - W.a0) * i / 8, dx = W.o[0] + W.r * Math.cos(a) - eye.x, dz = W.o[1] + W.r * Math.sin(a) - eye.z, o = wrap(Math.atan2(-dx, -dz) - look); far = Math.min(far, Math.hypot(dx, dz)); if (Math.abs(o) < Math.abs(off)) off = o; }
    if (!firm() && since > 9) { hold.t.anchored = true; }                    // no more answers: the ones so far will do
    const out = far > .8 && Math.abs(off) > half * (wasOut ? .7 : 1.15); if (out && !wasOut && shown) hold?.t.refine(); wasOut = out;
    if (out) text = Math.abs(off) > 2.4 ? "It's behind you. Turn around" : off > 0 ? "Turn left" : "Turn right";
    else if (far > 9) text = language() === "hi" ? tr("Walk closer") : `Walk ${Math.round(far - 6)} m closer`;
    else if (!firm()) text = "Hold still for a moment";
    else if (!shown) { shown = true; goal = 1; controls(); }
  }
  if (stage === "seen" && !xr && !still && unsure > 3) text = "Hold the phone up and point at the walls";
  const h = $("hint"); text = text && tr(text); if (h.textContent !== text) h.textContent = text; h.hidden = !text;
}
function controls() { say(!shown ? `<h1>Found it</h1><p>Point at the floor and the walls. The wall appears once it is fixed to the floor.</p><button class="plain" id="out">Back</button>` : `<div class="pair"><button class="gold" id="go">${goal ? "Take it away" : "Build it again"}</button><button class="plain" id="out">Close</button></div>`); }

// ------------------------------------------------------------------ every frame
let tickWall = () => {}; const clock = new THREE.Clock();
function size() { if (renderer.xr.isPresenting) return; const w = innerWidth, h = innerHeight, v = $("cam"), vw = still ? 720 : v.videoWidth || w, vh = still ? 960 : v.videoHeight || h, k = Math.max(w / vw, h / vh); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = 2 * Math.atan(h / 2 / (focal * Math.max(vw, vh) * k)) * 180 / Math.PI; camera.updateProjectionMatrix(); }
addEventListener("resize", size); $("cam").addEventListener("loadedmetadata", size);
function frame(_, f) {
  const dt = Math.min(.1, clock.getDelta()); now += dt; since = stage === "seen" ? since + dt : 0;
  if (xr) { if (xr.update(f)) S.copy(xr.q); } else if (sensors && !still) S.copy(sensors.q);
  let held = false;
  if (hold && !xr && !still) {
    held = hold.tick(dt, S) && stage === "seen"; unsure = held ? 0 : unsure + dt;
    if (held) { hold.aim(camera); Object.assign(me, { x: camera.position.x, y: camera.position.y, z: camera.position.z, turn: hold.turn }); slide = null; }
    if (stage === "look") readCode();
  }
  if (slide) { const k = Math.min(1, dt * 3); me.turn = wrap(me.turn + wrap(slide.turn - me.turn) * k); if (xr) { origin.x += (slide.ox - origin.x) * k; origin.z += (slide.oz - origin.z) * k; } else for (const c of ["x", "y", "z"]) me[c] += (slide[c] - me[c]) * k; }
  if (xr) { root.rotation.y = -me.turn; root.position.set(-origin.x, xr.floor ? 0 : xr.pos.y - me.y, -origin.z).applyAxisAngle(UP, -me.turn); }
  else if (!held) { camera.position.set(me.x, me.y, me.z); camera.quaternion.setFromAxisAngle(UP, me.turn).multiply(S); }
  if (stage === "look" || stage === "seen") look();
  tickWall(dt); renderer.render(scene, camera); guide();
}

async function begin() {
  stage = "wait"; sensors ||= new Sensors(); const moving = sensors.start();
  if (await xrPossible()) xr = await new XRCam(renderer).start($("ui"));
  if (xr) xr.session.addEventListener("end", () => { xr = null; leave(); });
  else {
    try { await openCamera($("cam")); }
    catch { say(`<h1>The camera isn't available</h1><p>Allow the camera for this page in the browser's settings, then try again.</p><button class="gold" id="start">Try again</button><button class="plain" id="out">Back</button>`); return; }
    if (!await moving) { stage = "stop"; say(`<h1>Allow motion</h1><p>The wall can only stay in its place if this page may use the phone's motion sensors. Close this page, open it again and choose Allow.</p><button class="gold" id="start">Try again</button><button class="plain" id="out">Back</button>`); return; }
    hold = new Hold($("cam"), sensors, lens.label, new Slam([W.o[0], 0, W.o[1]]));
    sensors.onStep = () => { if (stage !== "seen" || hold.good) return; const a = facing(camera.quaternion); me.x -= Math.sin(a) * .6; me.z -= Math.cos(a) * .6; slide = null; };
  }
  lookAgain();
}
function lookAgain() { stage = "look"; shots.length = 0; lastShot = null; tries = told = 0; lookScreen(); }
function lookScreen() {
  const wait = !code && start() === "code";
  say(`<h1>${wait ? "Scan the code" : code ? "Now turn slowly" : "Look around slowly"}</h1><p id="tip">${wait ? "Point the camera at the printed code beside the wall." : code ? "Move the camera from the code to the wall." : "Point at walls, doors and desks. The wall appears once this place is recognised."}</p>${wait ? "" : `<progress max="1" value="${Math.min(1, shots.length / need())}"></progress>`}<button class="plain" id="out">Back</button>`);
}
document.addEventListener("click", (e) => { const id = e.target.closest("button")?.id; if (id === "start") begin(); else if (id === "again") lookAgain(); else if (id === "out") leave(); else if (id === "go") { goal = goal ? 0 : 1; controls(); } });
document.addEventListener("beforexrselect", (e) => e.preventDefault());

(async () => {
  const site = await fetch("../../api/site").then((r) => r.json()).catch(() => null);
  W = site?.site?.ar_wall;
  if (!W) { say(`<h1>Nothing to rebuild here yet</h1><button class="gold" id="out">Back</button>`); return; }
  map = { aspect: site.site.map.height / site.site.map.width, width: site.paths.metres_per_map_width }; tickWall = wall(); fetch(`../../api/look?name=${W.map || "wall"}`).then((r) => r.json()).then((s) => { map.ai = s.ai; }).catch(() => {}); size();          // the server gets its map ready meanwhile
  renderer.setAnimationLoop(frame);
  say(`<h1>Rebuild the wall</h1><p>It rises in the real room, through your camera, and stays there while you walk around it.</p><button class="gold" id="start">Open the camera</button><button class="plain" id="out">Back</button>`);
  // Opened from the visitor app's button, the camera starts by itself where the phone allows it (iPhones: if motion was allowed there)
  const motion = window.DeviceOrientationEvent?.requestPermission, free = navigator.maxTouchPoints > 0 && !await xrPossible() && (typeof motion !== "function" || await DeviceOrientationEvent.requestPermission().catch(() => "") === "granted");          // the phone's own AR only starts from a tap
  if (free && ask.has("go") && stage === "start") begin();
  let frames = 0; const count = () => { frames++; requestAnimationFrame(count); }; count(); let at = performance.now();
  watch("Digital reconstruction", $("cam"), () => { const t = performance.now(), fps = Math.round(frames * 1000 / (t - at)); frames = 0; at = t; return { stage: { wait: "opening the camera", look: "looking around", seen: "showing the wall", stop: "stopped: " + $("sheet").innerText.slice(0, 80) }[stage] || stage, fps, sure: xr ? xr.tracking : !!hold?.good, spots: hold?.t.spots.length, anchored: hold?.t.anchored, keys: hold?.t.keys.length, back: hold?.t.found, adrift: !!hold?.t.adrift, wall: Math.round(built * 100), hint: $("hint").textContent, sensors: sensors ? sensors.ready : null, tilt: sensors?.tilt, rate: sensors?.rate, steps: sensors?.steps,
    ...(stage === "seen" ? { x: me.x / map.width, y: me.z / map.width / map.aspect, facing: facing(camera.quaternion) * 180 / Math.PI } : {}) }; });
  // for tests: a photo from the scan instead of the camera, with the direction the phone had
  window.rebuild = { me, get hold() { return hold; }, get stage() { return stage; }, set built(v) { built = goal = v; }, async test(list) { stage = "look"; code = true; shots.length = 0; for (const p of list) { still = p.jpeg; S.fromArray(p.q); lastShot = null; await look(); while (busy) await new Promise((ok) => setTimeout(ok, 50)); } size(); return stage; } };
})();
