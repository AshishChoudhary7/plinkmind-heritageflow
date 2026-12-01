// Makes the visitor app fast and keeps it working when the connection drops.
// - App files, pictures and the site/guide content: show the saved copy straight away and fetch a fresh one in the
//   background for next time (a new version of this file clears the old copies, so updates still arrive).
// - Everything live (ticket status, crowd stream, positions, scans): always from the server; the saved copy is only
//   a fallback when the server can't be reached.
const CACHE = "audienceflow-v18";
const SHELL = ["/visitor/", "/visitor/index.html", "/visitor/visitor.css", "/visitor/visitor.js", "/visitor/route.js",
  "/visitor/geo.js", "/visitor/i18n.js", "/visitor/icon.svg", "/visitor/manifest.webmanifest"];
const SAVED_FIRST_API = ["/api/site", "/api/explore"];     // content that changes rarely

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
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
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/stream")) return;
  if (req.headers.has("range")) return;                    // videos stream straight from the server

  if (url.pathname.startsWith("/api/")) {
    if (SAVED_FIRST_API.includes(url.pathname)) { e.respondWith(savedFirst(e, req)); return; }
    e.respondWith(fetch(req).then((res) => save(req, res))
      .catch(() => caches.match(req).then((r) => r || new Response('{"offline":true}', { status: 503, headers: { "Content-Type": "application/json" } }))));
    return;
  }

  const appPage = url.pathname === "/visitor/" || url.pathname === "/visitor/index.html";
  if (req.mode === "navigate" && appPage) {               // the visitor app page itself (any ?query or #screen)
    e.respondWith(caches.match("/visitor/").then((hit) => {
      const fresh = fetch(req).then((res) => save(new Request("/visitor/"), res));
      e.waitUntil(fresh.catch(() => {}));
      return hit || fresh.catch(() => new Response("Offline", { status: 503 }));
    }));
    return;
  }

  e.respondWith(savedFirst(e, req, { ignoreSearch: true })
    .catch(() => new Response("Offline", { status: 503 })));
});
