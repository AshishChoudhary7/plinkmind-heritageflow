// The entry pass: get it, show it, and notice when it was scanned in or out at the gate.
import { $, api, app, currentTab, esc, registerVisitor, site, siteName, store, toast, visitState, visitorId, words } from "../core.js";
import { icon } from "../icons.js";
import { dir } from "../directions.js";

export function ticket() {
  const t = store.get("ticket");
  if (!t) {
    return `${visitState() === "left" ? `<div class="head"><a class="icon-btn" href="#/" aria-label="Back">${icon("back")}</a><div class="tx"><h1>My pass</h1></div></div>` : "<h1>My pass</h1>"}
      <div class="panel"><p>Your pass for today. It's saved on this phone, so it works at the gate even without signal.</p>
      <button class="gold big" id="getTicket">Get my pass</button>
      <p class="hush">Bought a ticket at the counter? Staff can link it to this phone.</p></div>`;
  }
  const status = t.status || "valid";
  const word = { valid: "Ready for the gate", inside: "Checked in", exited: "Visit finished" }[status] || status;
  const how = status === "valid" ? `${esc(words().at_gate)} with your screen brightness up.`
    : status === "inside" ? "Show it again at the gate when you leave." : "Thanks for visiting.";
  const top = visitState() === "left" ? `<div class="head"><a class="icon-btn" href="#/" aria-label="Back">${icon("back")}</a><div class="tx"><h1>My pass</h1></div></div>` : "<h1>My pass</h1>";
  return `${top}
    <div class="pass ${status}">
      <div class="pass-top"><b>${esc(siteName())}</b><span class="status">${esc(word)}</span></div>
      <button class="qr" id="bigQr" aria-label="Show the code full screen">${qrSvg() || `<img src="../api/tickets/${esc(t.id)}/qr.svg" alt="Pass QR code">`}</button>
      <div class="tear" aria-hidden="true"></div>
      <div class="pass-foot"><span><small>${t.code ? "Gate code" : "Pass number"}</small><b class="${t.code ? "code" : "num"}">${esc(t.code || t.id)}</b></span><span><small>Date</small><b>${esc(new Date(t.visit_date + "T12:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }))}</b></span></div>
    </div>
    <p class="how">${how}</p>
    <p class="hush">${icon("expand")}<span>Tap the code to make it bigger. If the scanner can't read it, staff can type the gate code.</span></p>`;
}

// The saved code has a fixed size; with a viewBox it scales to any phone instead of being cut off.
function qrSvg() {
  const s = store.get("qrsvg") || "";
  const [w, h] = ["width", "height"].map((a) => s.match(new RegExp(`<svg[^>]*\\b${a}="(\\d+)`))?.[1]);
  return s && !/<svg[^>]*viewBox/.test(s) && w && h ? s.replace("<svg", `<svg viewBox="0 0 ${w} ${h}"`) : s;
}

// the code alone on a white screen that stays awake: easiest to scan in bright sun
export function showBigQr() {
  const el = document.createElement("button");
  el.id = "qrFull"; el.setAttribute("aria-label", "Close");
  el.innerHTML = `${qrSvg() || document.querySelector("#bigQr")?.innerHTML || ""}<b class="code">${esc(store.get("ticket")?.code || store.get("ticket")?.id)}</b>`;
  document.body.append(el);
  let awake = null;
  navigator.wakeLock?.request("screen").then((l) => { awake = l; }).catch(() => {});
  const close = () => { el.remove(); awake?.release(); removeEventListener("keydown", key); $("#bigQr")?.focus(); };
  const key = (e) => { if (e.key === "Escape") close(); };
  el.onclick = close; addEventListener("keydown", key); el.focus();
}

// ------------------------------------------------------------------ actions
export async function getTicket() {
  try {
    await registerVisitor();
    const t = await api("/api/tickets", { method: "POST", body: { visitor_id: visitorId() } });
    store.set("ticket", t);
    await saveQr(t.id);
    app.render();
  } catch { toast("Couldn't reach the server. Check your connection and try again."); }
}

async function saveQr(id) {
  try { store.set("qrsvg", await (await fetch(`../api/tickets/${id}/qr.svg`)).text()); } catch { /* shown live instead */ }
}

export async function refreshTicket() {
  const t = store.get("ticket");
  if (!t) {                                            // maybe the app was reinstalled: recover today's ticket
    try { const r = await api(`/api/visitors/${visitorId()}/ticket`); store.set("ticket", r); await saveQr(r.id); } catch { /* none */ }
    return;
  }
  if (t.visit_date < new Date().toLocaleDateString("en-CA")      // yesterday's ticket (local date as YYYY-MM-DD)
      || (t.qr || "").startsWith("HF1.")) {                       // old long format: get a new, easier-to-scan one
    if (t.status === "inside" || t.status === "exited") store.set("left", t.visit_date);
    store.del("ticket"); store.del("qrsvg");
    if (currentTab() === "ticket") app.render();
    return;
  }
  try {
    const r = await api(`/api/tickets/${t.id}`);
    if (r.code !== t.code) { t.code = r.code; store.set("ticket", t); if (currentTab() === "ticket") app.render(); }
    if (r.status !== t.status) {
      store.set("ticket", { ...t, status: r.status });
      if (r.status === "inside" && t.status === "valid") { arrived(r.entry_gate); return; }       // just scanned in at the gate
      if (r.status === "exited" && t.status !== "exited") { leftSite(); return; } // just scanned out
      if (currentTab() === "ticket") app.render();
    }
  } catch (e) {
    if (e.status !== 404) return;                      // offline: the saved pass still works at the gate
    store.del("ticket"); store.del("qrsvg");           // the server doesn't know this pass (the day was reset): get a new one
    await getTicket();
  }
}

// ------------------------------------------------------------------ arrival: the pass was just scanned in
// Go to the guide, which now belongs to the map of the site, and say welcome.
function arrived(gateId) {
  const gate = site?.gates.find((g) => g.id === gateId && g.x != null);
  if (gate) { store.set("here", { x: gate.x, y: gate.y, at: Date.now() }); dir.from = "here"; }       // they are standing at it
  if (navigator.vibrate) navigator.vibrate(80);
  if (currentTab() === "home") app.render(); else location.hash = "#/";
  toast("You're checked in. Enjoy your visit!");
}

// The pass was just scanned out: the guide turns to what is around the city. The pass ends at midnight, but the day of
// the visit is remembered, so the suggestions stay a few days longer (visitState in core.js).
function leftSite() {
  store.set("left", new Date().toLocaleDateString("en-CA"));
  store.del("tour");
  store.del("here");                                   // where they stood inside says nothing about where they are now
  if (currentTab() === "home") app.render(); else location.hash = "#/";
}
