// Keeps the visitor app working when the site Wi-Fi drops.
// Everything: ask the site server first (always the latest version), save a copy,
// and use the saved copy only when the server can't be reached.
const CACHE = "audienceflow-v14";
const SHELL = ["/visitor/", "/visitor/index.html", "/visitor/visitor.css", "/visitor/visitor.js", "/visitor/route.js", "/visitor/geo.js", "/visitor/i18n.js",
  "/visitor/icon.svg", "/visitor/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/stream")) return;

  if (url.pathname.startsWith("/api/")) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || new Response('{"offline":true}', { status: 503, headers: { "Content-Type": "application/json" } }))));
    return;
  }

  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true })
    .then((r) => r || (req.mode === "navigate" ? caches.match("/visitor/") : undefined))
    .then((r) => r || new Response("Offline", { status: 503 }))));
});
