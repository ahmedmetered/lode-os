// Lode's service worker: pages you opened stay readable offline (lecture notes above all).
// Pages: network first, the last copy when offline, else the offline page.
// Built assets (/_next/static, content-hashed): cache first. Never touches /api or other sites.
const VERSION = "lode-os-v1";
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;
const MAX_PAGES = 60;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.add(new Request("/offline", { cache: "reload" })).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_PAGES))) await cache.delete(k);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Only content-hashed build files are safe to keep forever. A development server serves
  // /_next/static under fixed names (and from /_next/static/development or /webpack-hmr), so leave those alone.
  const hashed = /[0-9a-f]{8,}[^/]*\.(js|css|woff2?)$/.test(url.pathname) || /\/_next\/static\/[^/]+\/_(build|ssg)Manifest/.test(url.pathname);
  if ((url.pathname.startsWith("/_next/static/") && hashed) || /\.(png|svg)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(ASSETS).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then((res) => {
        if (res.ok && !res.redirected) {
          const copy = res.clone();
          caches.open(PAGES).then((c) => c.put(req, copy).then(() => trim(c)));
        }
        return res;
      }).catch(async () => (await caches.match(req, { cacheName: PAGES })) || (await caches.match("/offline")) || Response.error()),
    );
  }
});
