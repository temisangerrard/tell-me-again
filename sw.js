// Network-first so edits show up immediately; the cache is only the offline fallback.
const CACHE = "sitting-v88";
// First launch is not controlled yet. Save the public app shell before activation.
self.addEventListener("install", e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const page = await fetch("/index.html", { cache: "reload" });
  if (!page.ok) throw new Error("Could not cache the app");
  const html = await page.clone().text();
  const assets = [...html.matchAll(/(?:src|href)="((?:js|css)\/[\w.-]+|questions\.js)"/g)].map(m => m[1]);
  await cache.addAll([...new Set(assets)]);
  await cache.put("/index.html", page);
  await self.skipWaiting();
})()));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("sitting-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== self.location.origin) return;
  if (new URL(e.request.url).pathname.startsWith("/api/")) return; // live rooms are never cached
  const url = new URL(e.request.url);
  if (url.search || (!["/", "/index.html"].includes(url.pathname) && !/\.(css|js|woff2|png|svg|webp|jpg|json)$/.test(url.pathname))) return;
  e.respondWith(
    fetch(e.request).then(async res => {
      if (res.ok) {
        const copy = res.clone();
        await caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    })
      .catch(() => caches.match(url.pathname === "/" ? "/index.html" : e.request))
  );
});
// Tapping a "your turn" notification brings the game back: focus an open window, or open the app.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const open = list.find((w) => "focus" in w);
    return open ? open.focus() : self.clients.openWindow("/");
  }));
});
