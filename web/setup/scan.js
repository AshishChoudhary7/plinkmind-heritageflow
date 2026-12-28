// Scan a site for the camera guide: walk it once with an Android phone in Chrome. The phone records pictures and exactly how it
// moved; tapping the spots you stand on ties that to the site map. The server then makes the map (server: look.py).
// An iPhone can't do that in Safari, so a recording from the app Stray Scanner can be brought in instead.
// ?practice scans the practice floor by itself, on any computer in demo mode.
import * as THREE from "three";
import { planOf } from "../visitor/ar/path3d.js";
import { Practice } from "../visitor/ar/practice.js";
import { XRCam, snap, xrPossible } from "../visitor/ar/xrcam.js";

const $ = (id) => document.getElementById(id), practice = new URLSearchParams(location.search).has("practice"), NAME = practice ? "?name=sim" : "";
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const post = async (path, body) => { const r = await fetch(`../api/look${path}${NAME}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || `The server answered ${r.status}`); return r.json(); };
let site, status, spots = [], taken = 0, queue = [], sending = false, failed = "", xr = null;

const page = (html) => { $("page").innerHTML = html; $("page").hidden = false; $("ui").hidden = $("view").hidden = true; };

function intro(problem = "") {
  const m = status.map;
  page(`<h1>Scan ${esc(site.site.name)}</h1><p>${practice ? "This scans the practice floor by itself. It takes about two minutes and shows how the real thing works." : "Walk the site once with an Android phone. Visitors' phones can then find themselves by looking around."}</p>
    ${m ? `<div class="panel"><span class="good">This site has a map.</span> ${m.pictures} pictures, ${m.spots.toLocaleString("en-IN")} recognisable spots. A new scan replaces it only once it has worked.</div>` : ""}
    ${problem ? `<div class="panel bad">${esc(problem)}</div>` : ""}
    ${practice ? "" : `<h2>How to walk</h2><ol><li>Turn on the lights, as they are when visitors come. Fewer people is better.</li><li>Hold the phone upright at chest height. Walk slowly, about half your usual speed.</li>
      <li>Go into every room, and walk each corridor in <b>both directions</b>. At doors and corners, turn slowly on the spot.</li><li>Point at doors, signs, furniture and corners. Bare walls say nothing.</li>
      <li>When you stand on a spot shown on the small map, tap it. Tap at least five, spread over the floor, and finish where you began.</li></ol>`}
    ${practice ? "" : `<h2>With an Android phone</h2><p>Open this page on the phone, in Chrome.</p>`}
    <button class="gold" id="start" ${status.installed ? "" : "disabled"}>Start the scan</button>${status.installed ? "" : `<p class="bad">Camera matching isn't installed on this server yet. Close it and start it again with RUN server.bat while online.</p>`}`);
  if (!practice && status.installed) $("page").insertAdjacentHTML("beforeend", `<h2>With an iPhone or iPad Pro</h2>
    <ol><li>Install the free app <b>Stray Scanner</b> from the App Store. It needs a phone with LiDAR.</li><li>Record one walk, following the steps above. Start and finish at the same spot.</li>
      <li>Send the recording to this computer from the app's share menu, or copy it from the Files app.</li><li>Choose it here: the zip, or the files <code>rgb.mp4</code> and <code>odometry.csv</code>.</li></ol>
    <div class="panel"><input class="file" type="file" id="files" multiple accept=".zip,.mp4,.csv"></div>`);
  if ($("files")) $("files").onchange = (e) => bringIn([...e.target.files]).catch((x) => intro(x.message));
  $("start").onclick = () => (practice ? scanPractice() : scan()).catch((e) => intro(e.message));
}

// ------------------------------------------------------------------ pictures go to the server while you walk
function send(p) { queue.push({ number: taken++, ...p }); pump(); }
async function pump() {
  if (sending) return;
  sending = true;
  while (queue.length) {
    try { await post("/scan/picture", queue[0]); queue.shift(); failed = ""; }
    catch (e) { failed = "Can't reach the server. Pictures wait on the phone."; await new Promise((ok) => setTimeout(ok, 1500)); }
  }
  sending = false;
}
const sent = async () => { while (queue.length || sending) await new Promise((ok) => setTimeout(ok, 200)); };

async function finish() {
  page(`<h1>Making the map</h1><p id="what">Sending the last pictures…</p><div class="panel"><progress id="share" max="1" value="0"></progress></div>`);
  await sent();
  await post("/scan/finish", { spots });
  $("what").textContent = "This takes a minute or more. You can leave this page; it carries on.";
  for (;;) {
    await new Promise((ok) => setTimeout(ok, 700));
    status = await (await fetch(`../api/look${NAME}`)).json();
    const b = status.building;
    if (!b || b.state === "failed") { intro(b?.error || "The server was restarted. Please finish the scan again."); return; }
    $("share").value = b.share;
    if (b.state === "done") break;
  }
  const m = status.map, claimed = site.paths.metres_per_map_width;
  page(`<h1>The map is ready</h1><div class="panel"><p class="good">${m.pictures} pictures, ${m.spots.toLocaleString("en-IN")} recognisable spots.</p>
    <p>The floor plan is <b>${m.width_m.toFixed(1)} m</b> wide${Math.abs(m.width_m / claimed - 1) > .03 ? `, not ${claimed} m as set up. The guide uses the measured size` : ", as set up"}.</p>
    <p>${m.worst_miss_m > 1 ? `<span class="bad">One marked spot is ${m.worst_miss_m} m out.</span> Scan again if the path looks shifted.` : `The marked spots agree to within ${m.worst_miss_m.toFixed(1)} m.`}</p></div>
    <button class="gold" id="try">Try the camera guide</button>`);
  $("try").onclick = () => { location.href = `../visitor/ar/guide.html${practice ? "?practice" : ""}`; };
}

// ------------------------------------------------------------------ the walk, with a phone
async function scan() {
  if (!await xrPossible()) throw new Error("Scanning needs Chrome on an Android phone with Google Play Services for AR, over https. iPhones can use the guide afterwards, but can't scan.");
  const renderer = new THREE.WebGLRenderer({ canvas: $("view"), alpha: true });
  xr = await new XRCam(renderer).start($("ui"));
  if (!xr) throw new Error("The phone didn't share its camera for AR. Allow it, update Chrome and Google Play Services for AR, then try again.");
  await post("/scan");
  spots = []; taken = 0; queue = [];
  $("page").hidden = true; $("ui").hidden = $("view").hidden = false; spotMap();
  const last = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion() }, before = { p: new THREE.Vector3(), q: new THREE.Quaternion(), t: 0 };
  renderer.setAnimationLoop((t, frame) => {
    const ok = xr.update(frame), dt = Math.max(.001, (t - before.t) / 1000), speed = xr.pos.distanceTo(before.p) / dt, spin = xr.q.angleTo(before.q) / dt;
    before.p.copy(xr.pos); before.q.copy(xr.q); before.t = t;
    $("count").textContent = `${taken} pictures`;
    $("tip").textContent = failed || (!ok ? "The phone lost its place. Hold still and point at something with detail." : speed > 1.3 || spin > 1.4 ? "Slower, please" : `${spots.length} spots marked${spots.length < 5 ? ", at least 5 needed" : ""}`);
    $("finish").disabled = taken < 40 || spots.length < 5;
    if (ok && spin < .9 && queue.length < 40 && taken < 890 && (xr.pos.distanceTo(last.p) > .55 || xr.q.angleTo(last.q) > .42)) {
      const s = xr.picture();
      if (s) { last.p.copy(xr.pos); last.q.copy(xr.q); send({ jpeg: s.jpeg, pose: [...s.pos.toArray(), ...s.q.toArray()], f: s.f, floor: xr.floor }); }
    }
  });
  $("finish").onclick = async () => { renderer.setAnimationLoop(null); const s = xr.session; xr = null; await s.end().catch(() => {}); finish().catch((e) => intro(e.message)); };
  xr.session.addEventListener("end", () => { if (xr) { xr = null; renderer.setAnimationLoop(null); intro("The scan was stopped before it was finished."); } });
}

function spotMap() {
  $("map").innerHTML = `<img src="${esc(site.site.map.image)}" alt="">` + Object.entries(site.paths.nodes).map(([id, n]) => `<button data-id="${id}" style="left:${n.x * 100}%;top:${n.y * 100}%" aria-label="I'm standing at ${esc(n.name)}"></button>`).join("");
  $("map").onclick = (e) => {
    const id = e.target.dataset.id;
    if (!id || !taken) return;
    const n = site.paths.nodes[id]; spots.push({ i: taken - 1, x: n.x, y: n.y }); e.target.classList.add("done"); navigator.vibrate?.(40);
    $("ask").textContent = `Marked: ${n.name}. Tap the next spot when you stand on it.`;
  };
}

// ------------------------------------------------------------------ a recording from an iPhone: send it, then say where a few pictures were taken
async function bringIn(files) {
  const zip = files.find((f) => /\.zip$/i.test(f.name)), wanted = zip ? [["scan.zip", zip]] : ["rgb.mp4", "odometry.csv", "camera_matrix.csv"].map((n) => [n, files.find((f) => f.name.toLowerCase() === n)]).filter(([, f]) => f);
  if (!zip && wanted.length < 2) throw new Error("Choose the recording's zip, or both rgb.mp4 and odometry.csv.");
  page(`<h1>Sending the recording</h1><p id="what"></p><div class="panel"><progress id="share" max="1" value="0"></progress></div>`);
  for (const [name, f] of wanted) {
    $("what").textContent = `${f.name}, ${(f.size / 1e6).toFixed(0)} MB`;
    await new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open("PUT", `../api/look/scan/import/${name}${NAME}`); x.upload.onprogress = (e) => { $("share").value = e.loaded / e.total; };
      x.onload = () => (x.status < 300 ? ok() : no(new Error(JSON.parse(x.responseText || "{}").detail || "The file wasn't accepted."))); x.onerror = () => no(new Error("The server can't be reached.")); x.send(f); });
  }
  await post("/scan/import");
  $("what").textContent = "Reading the film. This takes a minute or two.";
  for (;;) {
    await new Promise((ok) => setTimeout(ok, 700));
    const b = (await (await fetch(`../api/look${NAME}`)).json()).building;
    if (!b || b.state === "failed") throw new Error(b?.error || "The server was restarted. Please send the recording again.");
    $("share").value = b.share;
    if (b.state === "read") break;
  }
  await markSpots();
}

async function markSpots() {
  const pics = await (await fetch(`../api/look/scan/pictures${NAME}`)).json(), xs = pics.map((p) => p.x), zs = pics.map((p) => p.z), x0 = Math.min(...xs), z0 = Math.min(...zs), size = Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0) || 1;
  spots = []; let at = 0;
  const pt = (p) => `${(p.x - x0).toFixed(2)},${(p.z - z0).toFixed(2)}`;
  page(`<h1>Where were these taken?</h1><p>Move the slider to a moment when you stood on a spot of the map, then tap that spot. Do this for at least five, spread over the floor. The first and last picture are the easiest.</p>
    <div class="frame"><img id="pic" alt="Picture from the walk"></div><input type="range" id="when" min="0" max="${pics.length - 1}" value="0" aria-label="Moment of the walk">
    <div class="two"><div><p><b>The site map</b></p><div class="map" id="map"></div></div><div><p><b>Your walk</b></p><svg class="walk" viewBox="${-size * .06} ${-size * .06} ${size * 1.12} ${size * 1.12}"><polyline points="${pics.map(pt).join(" ")}" fill="none" stroke="#1463d6" stroke-width="${size / 70}" stroke-linejoin="round"/><g id="marks"></g><circle id="here" r="${size / 26}" fill="#f0ab43" stroke="#14213d" stroke-width="${size / 120}"/></svg></div></div>
    <p id="ask" class="good"></p><p><button class="soft" id="undo" disabled>Undo the last spot</button></p><button class="gold" id="done" disabled>Make the map</button>`);
  const show = () => { const box = $("pic").parentElement, t = pics[at].turn, side = t % 2;
    $("pic").style.cssText = `width:${side ? box.clientHeight : box.clientWidth}px;height:${side ? box.clientWidth : box.clientHeight}px;transform:translate(-50%,-50%) rotate(${t * 90}deg)`;
    $("pic").src = `../api/look/scan/picture/${pics[at].n}.jpg${NAME}`; $("here").setAttribute("cx", pics[at].x - x0); $("here").setAttribute("cy", pics[at].z - z0); };
  const drawn = () => { $("marks").innerHTML = spots.map((s) => `<circle cx="${pics[s.at].x - x0}" cy="${pics[s.at].z - z0}" r="${size / 34}" fill="#24b56a"/>`).join(""); $("undo").disabled = !spots.length; $("done").disabled = spots.length < 5;
    $("ask").textContent = spots.length ? `${spots.length} marked${spots.length < 5 ? `, ${5 - spots.length} to go` : ". More make it better."}` : "";
    document.querySelectorAll("#map button").forEach((b) => b.classList.toggle("done", spots.some((s) => s.id === b.dataset.id))); };
  spotMap();
  $("map").onclick = (e) => { const id = e.target.dataset.id; if (!id) return; const n = site.paths.nodes[id]; spots = spots.filter((s) => s.at !== at); spots.push({ i: pics[at].n, x: n.x, y: n.y, id, at }); drawn(); };
  $("when").oninput = (e) => { at = +e.target.value; show(); };
  $("undo").onclick = () => { spots.pop(); drawn(); };
  $("done").onclick = () => { spots = spots.map(({ i, x, y }) => ({ i, x, y })); finish().catch((e) => intro(e.message)); };
  show(); drawn();
}

// ------------------------------------------------------------------ the practice floor scans itself
async function scanPractice() {
  const plan = planOf(site), sim = new Practice(plan), nodes = site.paths.nodes, renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  sim.resize(480, 640); await post("/scan");
  spots = []; taken = 0;
  page(`<h1>Walking the practice floor</h1><p id="n"></p><div class="panel"><progress id="share" max="1" value="0"></progress></div>`);
  // every walkway there and back, starting at the first gate
  const next = {}; for (const [a, b] of site.paths.edges) { (next[a] ||= []).push(b); (next[b] ||= []).push(a); }
  const walk = [], used = new Set(), go = (a) => { walk.push(a); for (const b of next[a]) { const k = [a, b].sort().join(); if (!used.has(k)) { used.add(k); go(b); walk.push(a); } } };
  go(site.gates.find((g) => g.node).node);
  const q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), marked = new Set();
  for (let i = 1; i < walk.length; i++) {
    const a = plan.at(nodes[walk[i - 1]]), b = plan.at(nodes[walk[i]]), len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(len / 1.5)), ahead = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    if (!marked.has(walk[i - 1])) { marked.add(walk[i - 1]); spots.push({ i: taken, x: nodes[walk[i - 1]].x, y: nodes[walk[i - 1]].y }); }
    for (let k = 0; k < n; k++) for (const turn of [0, 1.05, -1.05]) {
      sim.x = a.x + (b.x - a.x) * k / n; sim.z = a.z + (b.z - a.z) * k / n; sim.heading = ahead + turn; sim.pitch = -.05; sim.pose();
      const s = snap(renderer, sim.scene, sim.camera, 480, 640);
      sim.sensed(q); p.set(sim.x, 1.5, sim.z).applyAxisAngle(Y, -sim.off); p.x += 4; p.z -= 6;                    // in the pretend phone's own coordinates
      send({ jpeg: s.jpeg, pose: [...p.toArray(), ...q.toArray()], f: s.f, floor: true });
      if (taken % 6 === 0) { $("n").textContent = `${taken} pictures`; $("share").value = i / walk.length; await new Promise((ok) => setTimeout(ok)); while (queue.length > 12) await new Promise((ok) => setTimeout(ok, 40)); }
    }
  }
  renderer.dispose(); await finish();
}

(async () => {
  site = await (await fetch("../api/site")).json();
  if (!site.paths) { page(`<h1>Scan ${esc(site.site.name)}</h1><p>This site has no walkways yet, so there is nothing to guide along.</p>`); return; }
  status = await fetch(`../api/look${NAME}`).then((r) => (r.ok ? r.json() : { installed: false })).catch(() => ({ installed: false }));
  intro();
})();
