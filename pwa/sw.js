/** @file Service worker: tallentaa sovelluksen tiedostot välimuistiin, jotta asennettu sovellus aukeaa ilman verkkoa.
 *  Build (vite.config.ts) korvaa merkinnät __VERSION__ ja __PRECACHE__ ja kirjoittaa tiedoston nimellä dist/sw.js. */

const CACHE = 'darts-pro-__VERSION__';
// v2: aiemmassa välimuistissa voi olla tarkistamattomia (opaque) vastauksia, joten se hylätään.
const FONT_CACHE = 'darts-pro-fontit-v2';
const PRECACHE = __PRECACHE__;
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
// Näin kauan sivua odotetaan verkosta ennen kuin käytetään tallennettua (heikko yhteys).
const NAVIGATION_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
});

// Sivu lähettää ensimmäisellä käynnillä jo latautuneiden fonttien osoitteet, koska ne haettiin ennen
// kuin service worker oli käytössä.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'cache-fonts' || !Array.isArray(event.data.urls)) return;
  const urls = event.data.urls.filter((url) => FONT_HOSTS.includes(new URL(url).hostname));
  event.waitUntil(Promise.allSettled(urls.map((url) => cacheFirst(new Request(url, { mode: 'cors' }), FONT_CACHE))));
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

  // Sivu haetaan ensisijaisesti verkosta; ilman yhteyttä tai hitaalla yhteydellä käytetään tallennettua.
  if (request.mode === 'navigate') {
    event.respondWith(networkWithFallback(request));
    return;
  }

  if (PRECACHE.includes(url.pathname)) event.respondWith(cacheFirst(request, CACHE));
});

/**
 * Tallentaa sovelluksen tiedostot. Hosting vastaa puuttuvaan tiedostoon index.html:llä (tila 200), joten
 * HTML muun kuin .html-tiedoston tilalla keskeyttää asennuksen. Selain yrittää uudelleen myöhemmin.
 */
async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    PRECACHE.map(async (url) => {
      // cache: 'reload' ohittaa selaimen HTTP-välimuistin, ettei talteen jää vanhaa index.html:ää.
      const response = await fetch(new Request(url, { cache: 'reload' }));
      const isHtml = (response.headers.get('content-type') || '').includes('text/html');
      if (!response.ok || (isHtml && !url.endsWith('.html'))) throw new Error(`Tallennus epäonnistui: ${url}`);
      await cache.put(url, response);
    }),
  );
}

/** Hakee sivun verkosta. Jos haku epäonnistuu tai kestää liian kauan, palauttaa tallennetun index.html:n. */
async function networkWithFallback(request) {
  const cached = await caches.match('/index.html', { cacheName: CACHE });
  if (!cached) return fetch(request);
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(cached), NAVIGATION_TIMEOUT_MS);
  });
  const network = fetch(request).catch(() => cached);
  return Promise.race([network, timeout]).finally(() => clearTimeout(timer));
}

/** Palauttaa tallennetun vastauksen; muuten hakee verkosta ja tallentaa onnistuneen vastauksen. */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  // Tallennuksen epäonnistuminen (esim. tila täynnä) ei saa hylätä onnistunutta verkkovastausta.
  if (response.ok) await cache.put(request, response.clone()).catch(() => {});
  return response;
}
