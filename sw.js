/* Droid Tycoon Tracker service worker.
   Bump CACHE when you deploy a change, otherwise iPads keep serving the old copy.
   This is the only place the build number lives: Settings reads it back from the cache. */
const CACHE = "droid-tracker-v102";
const ASSETS = [
  "./",
  "./index.html",
  "./guide.html",
  "./manifest.webmanifest",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => /^droid-tracker-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Network first so a new deploy is picked up, cache fallback so it works offline. */
const WAIT = 3000;
/* This release's cache first, so a stale one left behind can never win. */
const saved = async (req, opts) => (await (await caches.open(CACHE)).match(req, opts)) || caches.match(req, opts);

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const net = fetch(e.request).then(res => {
    if (res.ok) {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}));
    }
    return res;
  });
  const online = net.catch(() => saved(e.request).then(r => r || saved("./index.html")));
  if (e.request.mode !== "navigate") { e.respondWith(online); return; }
  /* A connection that accepts the request and never answers does not fail, so opening a page
     would stay blank. After WAIT use the saved copy of that page. With no copy, keep waiting.
     A late answer still refreshes the cache. */
  e.waitUntil(online.catch(() => {}));
  let timer;
  const late = new Promise(done => {
    timer = setTimeout(() => saved(e.request, { ignoreSearch: true }).then(r => r && done(r)).catch(() => {}), WAIT);
  });
  e.respondWith(Promise.race([online.finally(() => clearTimeout(timer)), late]));
});
