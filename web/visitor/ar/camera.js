// Opening the back camera, and telling the server computer what it sees while a test is being watched (web/setup/live.html).

const opts = { width: { ideal: 1280 }, height: { ideal: 960 } };
export const lens = { label: "", choices: [], settings: {}, zoom: null };          // what the phone handed over, for the test log

// iPhones with several lenses may hand over a "virtual" camera that starts on the ultra-wide lens or changes lens by itself.
// The one simply called "Back Camera" is the main lens, and stays on it. Names are in the phone's language: if it isn't there,
// whatever came first is kept, and the server works out how wide it sees.
export async function openCamera(video) {
  let stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, ...opts } });
  try {
    const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput"), track = stream.getVideoTracks()[0];
    lens.choices = all.map((d) => d.label);
    const main = all.find((d) => /^back camera$/i.test(d.label.trim()));
    if (main && main.deviceId !== track.getSettings().deviceId) {
      stream.getTracks().forEach((t) => t.stop());                 // an iPhone runs one camera at a time
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: main.deviceId }, ...opts } })
        .catch(() => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, ...opts } }));
    }
  } catch { /* the first camera is fine */ }
  const track = stream.getVideoTracks()[0];
  lens.label = track.label; lens.settings = track.getSettings?.() || {}; lens.zoom = track.getCapabilities?.().zoom || null;
  video.srcObject = stream; video.hidden = false; await video.play?.().catch(() => {});
  return stream;
}

// ------------------------------------------------------------------ the test being watched
const events = [], canvas = document.createElement("canvas");
export const phone = (() => { try { return sessionStorage.phone ||= Math.random().toString(36).slice(2, 10); } catch { return "phone000"; } })();
export let watched = false;
export function note(what, more = {}) { events.push({ at: +(performance.now() / 1000).toFixed(2), what, ...more }); if (events.length > 60) events.shift(); }
addEventListener("error", (e) => note("error", { text: String(e.message).slice(0, 300), where: `${e.filename?.split("/").pop()}:${e.lineno}` }));
addEventListener("unhandledrejection", (e) => note("error", { text: String(e.reason?.stack || e.reason).slice(0, 300) }));

// state(): what the page knows right now. Nothing is sent unless somebody at the server computer is watching a test.
export function watch(page, video, state) {
  const root = "../../api/look/watch"; let badge = null, sent = 0, still = null;
  async function tick() {
    let wait = 5000;
    try {
      if (!watched) watched = (await fetch(root).then((r) => r.json())).on;
      if (watched) {
        if (!badge) { badge = document.createElement("div"); badge.textContent = "Test: this camera is being recorded"; badge.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:2px;z-index:9;padding:2px 10px;border-radius:9px;background:#b3261e;color:#fff;font:600 12px system-ui;pointer-events:none;white-space:nowrap"; document.body.append(badge); }
        badge.hidden = false; let jpeg = null;
        if (video.videoWidth) { const k = 480 / Math.max(video.videoWidth, video.videoHeight); canvas.width = Math.round(video.videoWidth * k); canvas.height = Math.round(video.videoHeight * k); canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height); jpeg = canvas.toDataURL("image/jpeg", .6).split(",")[1]; }
        const list = events.splice(0), first = !sent++;
        const body = { phone, jpeg, events: list, state: { page, ...state(), video: [video.videoWidth, video.videoHeight], ...(first || lens.label !== still ? { lens, device: navigator.userAgent, screen: [innerWidth, innerHeight, devicePixelRatio], angle: screen.orientation?.angle ?? window.orientation ?? null } : {}) } };
        const r = await fetch(root + "/phone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (!r.ok) events.unshift(...list); else { still = lens.label; watched = (await r.json()).on; }
        if (!watched) badge.hidden = true;
        wait = 400;
      }
    } catch { wait = 3000; }
    setTimeout(tick, wait);
  }
  tick();
}
