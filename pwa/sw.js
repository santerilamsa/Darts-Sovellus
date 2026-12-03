/** @file Service worker: tallentaa sovelluksen tiedostot välimuistiin, jotta asennettu sovellus aukeaa ilman verkkoa.
 *  Build (vite.config.ts) korvaa merkinnät __VERSION__ ja __PRECACHE__ ja kirjoittaa tiedoston nimellä dist/sw.js. */

const CACHE = 'darts-pro-__VERSION__';
const FONT_CACHE = 'darts-pro-fontit';
const PRECACHE = __PRECACHE__;
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  // cache: 'reload' ohittaa selaimen HTTP-välimuistin, ettei talteen jää vanhaa index.html:ää.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

// Uusi versio otetaan käyttöön vasta, kun kaikki sovelluksen ikkunat on suljettu, joten kesken oleva peli ei katkea.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(request, FONT_CACHE));
    return;
  }

  // Muut osoitteet (Firestore, kirjautuminen) ja Firebasen varatut /__/-polut menevät aina suoraan verkkoon.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__/')) return;

  // Sivu haetaan ensisijaisesti verkosta; ilman yhteyttä käytetään tallennettua.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html', { cacheName: CACHE })));
    return;
  }

  if (PRECACHE.includes(url.pathname)) event.respondWith(cacheFirst(request, CACHE));
});

/** Palauttaa tallennetun vastauksen; muuten hakee verkosta ja tallentaa onnistuneen vastauksen. */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  // Fonttien tyylitiedosto voi olla "opaque" (ei CORS), joten sekin tallennetaan.
  if (response.ok || response.type === 'opaque') await cache.put(request, response.clone());
  return response;
}
