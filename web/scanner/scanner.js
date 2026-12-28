// Audience Flow gate scanner: reads visitor QR tickets with the phone camera.
// Online: the site server decides. Offline: the scanner checks the signature itself, remembers which
// tickets it has seen, and uploads the saved scans when the Wi-Fi comes back.
const $ = (id) => document.getElementById(id);
const REASONS = {
  invalid_qr: "Invalid QR: this is not a ticket for this site",
  already_used: "Already used: this ticket has already been scanned",
  signature_error: "Signature error: this ticket has been changed or faked",
  invalid_ticket: "Invalid ticket: wrong date, unknown or cancelled",
};
// saved separately for each site: all sites share one address, and so one storage area on the phone
const SAVED = "sc." + location.pathname.split("/scanner")[0].replace(/^\/(.+)$/, "$1.").replace(/^\/$/, "");
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(SAVED + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(SAVED + k, JSON.stringify(v)); } catch { /* ignore */ } },
};

let cfg = store.get("cfg");                 // {scanner_id, label, gate_id, direction}
let keyInfo = store.get("key");             // {key, site, date}
let queue = store.get("queue", []);         // scans waiting to upload
let seen = store.get("seen", {});           // ticketId -> "entry"/"exit" seen today (for offline checks)
let site = store.get("site");
let online = false;
let busy = false;
let lastCode = "", lastAt = 0;
const counts = { ok: 0, bad: 0 };

function localIso(d = new Date()) {
  const off = -d.getTimezoneOffset(), sign = off >= 0 ? "+" : "-", pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(off / 60)}:${pad(off % 60)}`;
}
const today = () => localIso().slice(0, 10);
const forcedOffline = () => !!store.get("forceOffline", false);

function setOnline(v) {
  online = v;
  $("net").className = "net " + (v ? "on" : "off");
  $("net").textContent = v ? "Online" : forcedOffline() ? "Offline (practice)" : "Offline: saving scans";
}

async function api(path, body) {
  if (forcedOffline()) throw new Error("offline (demo)");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);              // a gate can't wait long
  try {
    const r = await fetch(".." + path, { method: body ? "POST" : "GET", signal: ctrl.signal,
      headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) { const e = new Error(await r.text()); e.status = r.status; throw e; }
    return r.json();
  } finally { clearTimeout(timer); }
}

// ------------------------------------------------------------------ offline ticket check
const b64d = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
let pubKey = null;
async function publicKey() {
  if (pubKey || !keyInfo || !crypto.subtle) return pubKey;          // no crypto.subtle on plain http pages
  try { pubKey = await crypto.subtle.importKey("raw", b64d(keyInfo.key), { name: "Ed25519" }, false, ["verify"]); }
  catch { pubKey = null; }                                         // very old browser: can't check offline
  return pubKey;
}

// Compact tickets (HF2:): base32 of ticket id(5) | days since 2020-01-01 (2) | type (1) | site tag (2) | signature (64)
function b32d(s) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, val = 0; const out = [];
  for (const ch of s.toUpperCase()) {
    const i = A.indexOf(ch);
    if (i < 0) throw new Error("bad base32");
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();

async function readTicket(qr) {
  const text = qr.trim();
  if (/^HF2:/i.test(text)) {
    let raw;
    try { raw = b32d(text.slice(4)); } catch { return null; }
    if (raw.length !== 74) return null;
    const payload = raw.slice(0, 10), days = (payload[5] << 8) | payload[6];
    const d = new Date(Date.UTC(2020, 0, 1) + days * 86400000).toISOString().slice(0, 10);
    let siteOk = true;
    if (crypto.subtle && keyInfo) {
      const tag = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(keyInfo.site))).slice(0, 2);
      siteOk = tag[0] === payload[8] && tag[1] === payload[9];
    }
    return { t: "T" + hex(payload.slice(0, 5)), s: siteOk ? keyInfo?.site : "other-site", d, signed: payload, sig: raw.slice(10) };
  }
  const parts = text.split(".");
  if (parts.length !== 3 || parts[0] !== "HF1") return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(b64d(parts[1])));
    if (!data.t || !data.s || !data.d) return null;
    return { ...data, signed: new TextEncoder().encode(parts[1]), sig: b64d(parts[2]) };
  } catch { return null; }
}

async function checkOffline(qr, direction) {
  const data = await readTicket(qr);
  if (!data) return { reason: "invalid_qr" };
  const key = await publicKey();
  if (key) {
    const ok = await crypto.subtle.verify({ name: "Ed25519" }, key, data.sig, data.signed).catch(() => false);
    if (!ok) return { reason: "signature_error", ticket: data.t };
  }
  if (data.s !== keyInfo.site || data.d !== today()) return { reason: "invalid_ticket", ticket: data.t };
  const prev = seen[data.t];
  if (direction === "entry" && prev) return { reason: "already_used", ticket: data.t };
  if (direction === "exit" && prev === "exit") return { reason: "already_used", ticket: data.t };
  return { reason: null, ticket: data.t, unverified: !key };
}

function remember(ticketId, direction) {
  if (!ticketId) return;
  seen[ticketId] = direction;
  store.set("seen", seen);
}

// ------------------------------------------------------------------ one scan
let emergency = null;                 // set from the server while the control room has an emergency on
function setEmergency(em) {
  emergency = em || null;
  $("emBanner").hidden = !emergency;
  $("emMsg").textContent = emergency ? `Visitors are told: “${emergency.message}”` : "";
}

async function handle(qr) {
  if (busy || !cfg) return;
  busy = true;
  const at = localIso();
  try {
    let result, tag = "";
    if (emergency && cfg.direction === "entry") {
      show({ result: "rejected", reason: null, message: "Emergency: entry is stopped. Don't let anyone in." }, "");
      return;
    }
    try {
      result = await api("/api/scans", { scanner_id: cfg.scanner_id, direction: cfg.direction, qr, scanned_at: at });
      setOnline(true);
      if (result.emergency) setEmergency(result.emergency);
      if (result.result === "accepted") remember(result.ticket_id, cfg.direction);
    } catch (e) {
      if (e.status && e.status < 500) throw e;                     // a real error from the server
      setOnline(false);
      if (/^\d{4,6}$/.test(qr)) { show({ result: "rejected", message: "The 4-digit code needs the site server. Scan the QR instead." }, ""); return; }
      const r = await checkOffline(qr, cfg.direction);
      result = { result: r.reason ? "rejected" : "accepted", reason: r.reason, ticket_id: r.ticket,
        message: r.reason ? REASONS[r.reason] : cfg.direction === "entry" ? `Accepted: welcome to ${site?.site?.name || "the site"}` : "Accepted: thank you for visiting" };
      if (!r.reason) remember(r.ticket, cfg.direction);
      queue.push({ scanner_id: cfg.scanner_id, direction: cfg.direction, qr, scanned_at: at });
      store.set("queue", queue);
      tag = r.unverified ? "Offline: saved, will be checked on upload" : "Checked offline · saved for upload";
    }
    show(result, tag);
  } catch (e) {
    show({ result: "rejected", message: "Scanner error: " + e.message }, "");
  } finally {
    updateStats();
    setTimeout(() => { busy = false; }, 1800);
  }
}

function show(r, tag) {
  const ok = r.result === "accepted";
  ok ? counts.ok++ : counts.bad++;
  const box = $("result");
  box.className = "result " + (ok ? "ok" : "bad");
  $("resBig").textContent = ok ? "✓ ACCEPTED" : "✗ REJECTED";
  const plain = r.message.replace(/^Accepted: /, "");
  $("resMsg").textContent = ok ? plain.charAt(0).toUpperCase() + plain.slice(1) : (r.reason ? REASONS[r.reason] : r.message);
  $("resTag").textContent = tag;
  box.hidden = false;
  beep(ok);
  if (navigator.vibrate) navigator.vibrate(ok ? 120 : [100, 80, 100, 80, 100]);
  clearTimeout(show.t);
  show.t = setTimeout(() => { box.hidden = true; }, 1700);
}

let audio;
function beep(ok) {
  try {
    audio = audio || new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = ok ? 880 : 220; o.type = ok ? "sine" : "square";
    g.gain.value = 0.15; o.connect(g); g.connect(audio.destination);
    o.start(); o.stop(audio.currentTime + (ok ? 0.15 : 0.4));
  } catch { /* no sound */ }
}

function updateStats() {
  $("nOk").textContent = counts.ok;
  $("nBad").textContent = counts.bad;
  $("nQueue").textContent = queue.length;
}

// ------------------------------------------------------------------ heartbeat + uploading saved scans
async function heartbeat() {
  if (!cfg) return;
  try {
    const hb = await api(`/api/scanners/${cfg.scanner_id}/heartbeat`, {});
    setOnline(true);
    setEmergency(hb?.emergency);
    if (queue.length) {
      const batch = queue.slice();
      const r = await api("/api/scans/batch", { scans: batch });
      queue = queue.slice(batch.length);
      store.set("queue", queue);
      updateStats();
      const fixed = r.results.filter((x, i) => x.result === "rejected").length;
      toastTag(`Uploaded ${batch.length} saved scan${batch.length > 1 ? "s" : ""}` + (fixed ? ` (${fixed} rejected by the server)` : ""));
    }
    if (!keyInfo || keyInfo.date !== today()) await loadKey();
  } catch { setOnline(false); }
}

function toastTag(msg) { $("camMsg").textContent = msg; setTimeout(() => setCamMsg(), 4000); }

async function loadKey() {
  try {
    keyInfo = await api("/api/public-key");
    store.set("key", keyInfo);
    pubKey = null;
    if (seen._date !== today()) { seen = { _date: today() }; store.set("seen", seen); }
  } catch { /* keep the saved key */ }
}

// ------------------------------------------------------------------ camera
let detector = null, stream = null;
function setCamMsg() {
  $("camMsg").textContent = !window.isSecureContext
    ? "Camera is switched off on this http page. Open /setup/ for the one-time Chrome setting, or type the 4-digit code below."
    : !detector ? "Camera scanning needs Chrome on Android. Type the 4-digit code below."
    : "Hold the visitor's QR code inside the frame";
}

async function startCamera() {
  if (!window.isSecureContext || !navigator.mediaDevices) { setCamMsg(); return; }
  if ("BarcodeDetector" in window) {
    try { detector = new BarcodeDetector({ formats: ["qr_code"] }); } catch { detector = null; }
  }
  setCamMsg();
  if (!detector) return;
  try {
    // higher resolution and continuous focus help with codes shown on another phone's screen
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
      facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 }, advanced: [{ focusMode: "continuous" }] } });
    const v = $("video");
    v.srcObject = stream;
    await v.play();
    scanLoop();
  } catch (e) {
    $("camMsg").textContent = "Camera blocked: allow camera access (the page must be https).";
  }
}

async function scanLoop() {
  const v = $("video");
  if (!busy && v.readyState >= 2) {
    try {
      const codes = await detector.detect(v);
      const code = codes[0]?.rawValue;
      if (code && (code !== lastCode || Date.now() - lastAt > 3000)) {
        lastCode = code; lastAt = Date.now();
        handle(code);
      }
    } catch { /* frame not ready */ }
  }
  setTimeout(scanLoop, 200);
}

// ------------------------------------------------------------------ setup
async function loadSite() {
  try { site = await api("/api/site"); store.set("site", site); setOnline(true); } catch { /* use saved */ }
}

function fillSetup() {
  const lanes = site?.scanners || [];
  $("selLane").innerHTML = lanes.map((s) => `<option value="${s.id}">${s.label}</option>`).join("");
  if (cfg) $("selLane").value = cfg.scanner_id;
  fillDirections();
  if (cfg) $("selDir").value = cfg.direction;
  $("chkOffline").checked = forcedOffline();
}

function fillDirections() {
  const lane = site?.scanners.find((s) => s.id === $("selLane").value);
  const gate = site?.gates.find((g) => g.id === lane?.gate_id);
  $("selDir").innerHTML = (gate?.directions || ["entry"]).map((d) => `<option value="${d}">${d === "entry" ? "Entry" : "Exit"}</option>`).join("");
}

function showMode() {
  const configured = !!cfg;
  $("setup").hidden = configured;
  $("scan").hidden = !configured;
  if (configured) {
    $("laneName").textContent = cfg.label;
    $("dirName").textContent = cfg.direction === "entry" ? "Scanning visitors IN" : "Scanning visitors OUT";
    // one phone at a gate that allows both ways: switch direction right here, no trip to Settings
    const gate = site?.gates.find((g) => g.id === cfg.gate_id);
    const both = (gate?.directions || []).includes("entry") && (gate?.directions || []).includes("exit");
    $("dirSwitch").hidden = !both;
    $("dirIn").classList.toggle("on", cfg.direction === "entry");
    $("dirOut").classList.toggle("on", cfg.direction === "exit");
  }
}

document.querySelectorAll("#dirSwitch button").forEach((b) => b.addEventListener("click", () => {
  if (!cfg || cfg.direction === b.dataset.dir) return;
  cfg = { ...cfg, direction: b.dataset.dir };
  store.set("cfg", cfg);
  showMode();
  if (navigator.vibrate) navigator.vibrate(60);
}));

$("selLane").addEventListener("change", fillDirections);
$("btnSetup").addEventListener("click", () => { fillSetup(); $("setup").hidden = false; $("scan").hidden = true; });
$("btnSave").addEventListener("click", async () => {
  const lane = site.scanners.find((s) => s.id === $("selLane").value);
  cfg = { scanner_id: lane.id, label: lane.label, gate_id: lane.gate_id, direction: $("selDir").value };
  store.set("cfg", cfg);
  store.set("forceOffline", $("chkOffline").checked);
  showMode();
  await heartbeat();
  if (!stream) startCamera();
});
// four digits are checked at once; a full pass number or a pasted code needs Enter or the button
const typed = () => { const c = $("manualCode").value.trim(); if (!c || busy) return; $("manualCode").value = ""; handle(c); if (!matchMedia("(pointer: coarse)").matches) $("manualCode").focus(); };
$("manual").addEventListener("submit", (e) => { e.preventDefault(); typed(); });
$("manualCode").addEventListener("input", (e) => { if (/^\d{4}$/.test(e.target.value.trim())) typed(); });
$("result").addEventListener("click", () => { $("result").hidden = true; });

// ------------------------------------------------------------------ start
(async () => {
  setOnline(false);
  await loadSite();
  if (!site) { $("setup").hidden = false; $("selLane").innerHTML = "<option>Connect to the site Wi-Fi first</option>"; return; }
  await loadKey();
  fillSetup();
  showMode();
  updateStats();
  if (cfg) { await heartbeat(); startCamera(); if (!matchMedia("(pointer: coarse)").matches) $("manualCode").focus(); }
  setInterval(heartbeat, 5000);
})();
