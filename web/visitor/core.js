// What every screen shares: the site's content, live crowd levels, saved data and calls to the site server.
import { tr, setLanguage, addTranslations } from "./i18n.js";

export const $ = (sel, el = document) => el.querySelector(sel);
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const LEVEL_WORD = { green: "Quiet", amber: "Busy", red: "Crowded" };
export const CATS = { food: "Food", shopping: "Shopping", stay: "Stay", transport: "Transport", facilities: "Facilities" };
// Words and features that differ between sites (defaults = Heritage Fort); a site file can change them
const DEFAULT_WORDS = {
  place: "the fort", inside: "Inside the fort", inside_heading: "Inside the fort", poi: "monument", pois: "Monuments",
  map_tile: "Find monuments and facilities", at_gate: "Show this at the Sun Gate", rush: "Festival rush",
  welcome_line: "Your guide, ticket and map for the visit.",
};
export const words = () => ({ ...DEFAULT_WORDS, ...(site?.site?.words || {}) });
export const feature = (k) => site?.site?.features?.[k] !== false;

// Inside the Plinkmind Android app the AR pages are built into the app (a secure address, so the camera works)
export const IN_APP = /PlinkmindApp/.test(navigator.userAgent);
export const APP_AR = "https://appassets.androidplatform.net/visitor/ar/";
export const siteName = () => site?.site?.name || "the site";

// ------------------------------------------------------------------ saved on the phone
// All sites share one address, and so one storage area on the phone: each site keeps its own pass, ID and settings.
export const SITE_KEY = location.pathname.split("/visitor")[0].replace(/^\//, "");      // "campus", or "" when one site runs alone
const SAVED = SITE_KEY ? `hf.${SITE_KEY}.` : "hf.";
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem(SAVED + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(SAVED + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
  del(k) { try { localStorage.removeItem(SAVED + k); } catch { /* ignore */ } },
};

export let site = store.get("site");
export let crowd = store.get("crowd");
export let explore = store.get("explore");
setLanguage(store.get("lang", "en"));
function loadTranslations() {
  addTranslations(site?.site?.translations?.hi);
  addTranslations(explore?.translations?.hi);
}
loadTranslations();

// `site`, `crowd` and `explore` can be read anywhere but only change here
export function setCrowd(c) { crowd = c; store.set("crowd", c); }

// passing state of the screens
export const ui = {
  picking: false,             // "I'm here" mode on the map
  plaqueNote: null,           // set when the app was opened from a monument plaque QR
  q: "",                      // what is typed in "Where to?"
  pick: { cat: "", area: "" },  // what is chosen under "All places"
  speaking: false,            // a story is being read aloud
};
export const app = { render() {} };       // visitor.js puts the real one here; screens call it after a change
export let online = false;

export function setOnline(v) {
  online = v;
  const n = $("#net");                      // only shown when the server can't be reached
  n.hidden = v;
  n.textContent = tr("Saved info");
}

export async function api(path, opts = {}) {
  const r = await fetch(".." + path, {               // the page is at <site>/visitor/
    ...opts, headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!r.ok) { const e = new Error(`${r.status}`); e.status = r.status; throw e; }
  setOnline(true);
  return r.status === 204 ? null : r.json();
}

export function toast(msg) {
  msg = tr(msg);
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// ------------------------------------------------------------------ identity: a random ID, nothing personal
export function visitorId() {
  let id = store.get("vid");
  if (!id) {
    const b = crypto.getRandomValues(new Uint8Array(12));
    id = "v_" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    store.set("vid", id);
  }
  return id;
}

export async function registerVisitor() {
  const optIn = !!store.get("locOptIn", false);
  try {
    await api("/api/visitors", { method: "POST", body: { id: visitorId(), location_opt_in: optIn } });
    await api(`/api/visitors/${visitorId()}`, { method: "PATCH", body: { location_opt_in: optIn } });
  } catch { /* offline: try again later */ }
}

// ------------------------------------------------------------------ site content
export async function loadSite() {
  try {
    site = await api("/api/site");
    addTranslations(site?.site?.translations?.hi);
    store.set("site", site);
    // warm the offline cache with every image the app may show
    const imgs = [site.site.map.image, ...site.monuments.map((m) => m.image),
      feature("ar") ? "/static/shared/video/ar_reconstruction.mp4" : null].filter(Boolean);
    if (explore && feature("explore")) imgs.push(explore.odop.image, ...explore.gi_crafts.map((g) => g.image), ...explore.listings.map((l) => l.image));
    imgs.filter(Boolean).forEach((src) => fetch(src).catch(() => {}));
  } catch { setOnline(false); }
  if (site && !feature("explore")) return;
  try { explore = await api("/api/explore"); store.set("explore", explore); } catch { /* keep saved copy */ }
  loadTranslations();
}

export const monument = (id) => site.monuments.find((m) => m.id === id);
export const zoneName = (id) => site.zones.find((z) => z.id === id)?.name || id;
export const levelOf = (zoneId) => crowd?.zones?.find((z) => z.id === zoneId)?.level;

export function currentTab() { return (location.hash.split("/")[1] || "home"); }


// ------------------------------------------------------------------ pieces shared by several screens
// where the visitor is in their visit: no pass yet, pass not used, inside, left (for AFTER_DAYS)
const AFTER_DAYS = 3;
export function visitState() {
  const t = store.get("ticket");
  if (!t) { const day = store.get("left"); return day && Date.now() - new Date(day + "T00:00") < AFTER_DAYS * 864e5 ? "left" : "none"; }
  const s = t.status || "valid";
  return s === "valid" ? "pass" : s === "inside" ? "inside" : "left";
}

export const hasExplore = () => !!((explore && feature("explore")) || site?.site?.features?.ar_demo === true || feature("ar") || site?.places?.length);
export const AR_DEMO_VIDEO = "/static/shared/video/ar_restoration_jaipur.mp4";
export const AR_DEMO_POSTER = "/static/shared/video/ar_restoration_jaipur.jpg";
export const MODEL_URL = "/static/shared/models/castle_chinchilla.glb";
