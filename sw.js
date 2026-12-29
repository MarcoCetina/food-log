/* sw.js: keeps a copy of the app on the phone, so it opens at once and without a connection.
   Each published version is stored whole and never mixed with another. A new version is fetched in the background and
   used the next time the app opens. Your foods and diary aren't in here: they're in the database (store.js). */
const VERSION = "dev"; // tools/make_site.sh writes the real version here. "dev" stores nothing, so changes show at once
const FILES = ["./", "app.js", "foods.js", "basics.js", "my-data.js", "share.js", "store.js", "ai.js", "online.js", "manifest.webmanifest", "fonts/archivo.woff2", "fonts/archivo-ext.woff2", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png"];
const NAME = "my-food-log-"; // other apps on the same web address have their own copies, so only ever touch ours

self.addEventListener("install", (e) => {
  self.skipWaiting(); // safe, because an open page has already loaded all its files
  if (VERSION !== "dev") e.waitUntil(caches.open(NAME + VERSION).then((copy) => copy.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(NAME) && name !== NAME + VERSION) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const { method, url, mode } = e.request;
  if (VERSION === "dev" || method !== "GET" || new URL(url).origin !== location.origin) return; // everything else goes straight to the internet
  e.respondWith((async () => {
    const copy = await caches.open(NAME + VERSION);
    return (await copy.match(mode === "navigate" ? "./" : e.request, { ignoreSearch: true })) || fetch(e.request);
  })());
});
