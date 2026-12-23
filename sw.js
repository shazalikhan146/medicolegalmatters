const V = "mlm-v3", SHELL = ["./", "index.html", "style.css", "app.js", "manifest.webmanifest", "icon.svg"];
self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const data = /(feed|status)\.json/.test(e.request.url);
  e.respondWith(data
    ? fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request.url.split("?")[0], c)); return r; }).catch(() => caches.match(e.request.url.split("?")[0]))
    : caches.match(e.request).then(r => r || fetch(e.request)));
});
