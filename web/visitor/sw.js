// Makes the visitor app fast and keeps it working when the connection drops.
// - App files, pictures and the site/guide content: show the saved copy straight away and fetch a fresh one in the
//   background for next time (a new version of this file clears the old copies, so updates still arrive).
// - Everything live (ticket status, crowd stream, positions, scans): always from the server; the saved copy is only
//   a fallback when the server can't be reached.
const HERE = new URL("./", self.location).pathname;         // /campus/visitor/  (or /visitor/ when one site runs alone)
const SITE = HERE.slice(0, -"visitor/".length);              // /campus/
// All sites share one address, so each keeps its own saved copy and only ever clears its own old ones.
const VERSION = "v32";
const CACHE = `audienceflow|${VERSION}|${SITE}`;
const SHELL = ["", "index.html", "visitor.css", "visitor.js", "core.js", "morph.js", "location.js", "directions.js", "route.js",
  "geo.js", "city.js", "suggest.js", "i18n.js", "icons.js", "motion.js", "icon.svg", "manifest.webmanifest", "ar/nav.html", "ar/rebuild.html", "ar/rebuild.js", "ar/guide.html", "ar/guide.js", "ar/path3d.js",
  "ar/practice.js", "ar/hold.js", "ar/camera.js", "ar/track.js", "ar/slam.js", "ar/sense.js", "ar/xrcam.js",
  ...["guide", "pass", "place", "explore", "me"].map((s) => `screens/${s}.js`)].map((f) => HERE + f);
const SAVED_FIRST_API = ["api/site", "api/explore"];     // content that changes rarely

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

const isOld = (name) => {
  const [app, , site] = name.split("|");
  return name !== CACHE && ((app === "audienceflow" && site === SITE) || name.startsWith("audienceflow-v"));
};
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((names) => Promise.all(names.filter(isOld).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

function save(req, res) {
  if (res && res.ok && res.status === 200) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
  return res;
}

// saved copy now, fresh copy in the background
function savedFirst(e, req, opts) {
  const fresh = fetch(req).then((res) => save(req, res));
  e.waitUntil(fresh.catch(() => {}));
  return caches.match(req, opts).then((hit) => hit || fresh);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  const path = url.pathname.startsWith(SITE) ? url.pathname.slice(SITE.length) : url.pathname.slice(1);   // without the site
  if (req.method !== "GET" || url.origin !== location.origin || path.startsWith("api/stream")) return;
  if (req.headers.has("range")) return;                    // videos stream straight from the server

  if (path.startsWith("api/")) {
    if (SAVED_FIRST_API.includes(path)) { e.respondWith(savedFirst(e, req)); return; }
    e.respondWith(fetch(req).then((res) => save(req, res))
      .catch(() => caches.match(req).then((r) => r || new Response('{"offline":true}', { status: 503, headers: { "Content-Type": "application/json" } }))));
    return;
  }

  const appPage = path === "visitor/" || path === "visitor/index.html";
  if (req.mode === "navigate" && appPage) {               // the visitor app page itself (any ?query or #screen)
    e.respondWith(caches.match(HERE).then((hit) => {
      const fresh = fetch(req).then((res) => save(new Request(HERE), res));
      e.waitUntil(fresh.catch(() => {}));
      return hit || fresh.catch(() => new Response("Offline", { status: 503 }));
    }));
    return;
  }

  e.respondWith(savedFirst(e, req, { ignoreSearch: true })
    .catch(() => new Response("Offline", { status: 503 })));
});
