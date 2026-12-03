// ============================================================================
// PAGER'S COFFEE HOUSE — OFFLINE-FIRST POS SERVICE WORKER
// Enables refreshing /pos, /pos/orders, /pos/shift, and /menu when Wi-Fi drops.
// API requests are never cached so Dexie.js IndexedDB handles offline queueing.
// ============================================================================

const CACHE_NAME = "pagers-pos-shell-v1";
const PRECACHE_URLS = [
  "/pos",
  "/menu",
  "/manifest.json",
  "/images/pagers-logo.jpg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API calls — let live network or Dexie offline queue handle them
  if (url.pathname.startsWith("/api/")) return;

  // Network-first for HTML page navigations (falls back to cache when offline)
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          if (url.pathname.startsWith("/pos")) {
            const posFallback = await caches.match("/pos");
            if (posFallback) return posFallback;
          }
          return caches.match("/menu");
        })
    );
    return;
  }

  // Stale-while-revalidate for Next.js static bundles, fonts, and images
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname === "/manifest.json"
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
