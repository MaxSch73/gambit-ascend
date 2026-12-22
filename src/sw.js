// Service Worker, vom Build (Plugin `sw` in vite.config.ts) mit VERSION und FILES davor nach dist/sw.js geschrieben.
// Lädt beim Installieren alle Dateien vor und liefert sie aus dem Cache: Bot, Rätsel und lokale Partien gehen offline.
// `no-cache` fragt beim Server nach: GitHub Pages erlaubt zehn Minuten HTTP-Cache, sonst landet nach einem Deploy die alte index.html im neuen Cache.
// Eine neue Version wartet, bis die Seite sie mit 'skip' freigibt (Update-Hinweis), statt eine laufende Partie umzuschalten.
const CACHE = 'ga-' + VERSION;

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', ...FILES].map((u) => new Request(u, { cache: 'no-cache' }))))));

self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener('message', (e) => {
  if (e.data === 'skip') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // ignoreSearch: `?net=local` u. ä. landen auf derselben index.html.
  // ignoreVary: Modul-Skripte senden `Origin`, vorgeladene Einträge nicht; bei `Vary: Origin` gäbe es sonst keinen Treffer.
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(req, { ignoreSearch: true, ignoreVary: true })) ?? fetch(req)));
});
