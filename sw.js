// Offline-Betrieb der Web-App. Die App startet immer aus dem gespeicherten, vollständigen Satz Dateien (schnell, auch ohne Netz
// oder bei schlechtem Empfang). Eine neue Version wird im Hintergrund geladen und erst benutzt, wenn alle Dateien zusammenpassen.
// Bei jedem Update VERSION hier, in app.js (APP_VERSION) und in index.html (app-version) hochzählen.
const VERSION = '3';
const PRAEFIX = 'blutdruck-';   // andere Apps liegen unter derselben Adresse: nur eigene Speicher anfassen!
const CACHE = PRAEFIX + 'v' + VERSION;
const DATEIEN = ['./', 'index.html', 'app.js', 'pdf.js', 'lesen.js', 'bewegung.js', 'stil.css', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const antworten = await Promise.all(DATEIEN.map((u) => fetch(new Request(u, { cache: 'reload' }))));
  if (antworten.some((r) => !r.ok)) throw new Error('Update unvollständig');
  const text = (u) => antworten[DATEIEN.indexOf(u)].clone().text();
  const seiten = [await text('./'), await text('index.html')];
  if (seiten.some((s) => !s.includes(`name="app-version" content="${VERSION}"`)) || !(await text('app.js')).includes(`APP_VERSION = '${VERSION}'`)) {
    throw new Error('Update noch nicht vollständig verteilt');   // der Browser versucht es später wieder, die alte Version läuft weiter
  }
  const c = await caches.open(CACHE);
  await Promise.all(DATEIEN.map((u, i) => c.put(u, antworten[i])));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const namen = await caches.keys();
  await Promise.all(namen.filter((k) => k.startsWith(PRAEFIX) && k !== CACHE).map((k) => caches.delete(k)));
  await self.clients.claim();
  (await self.clients.matchAll({ type: 'window' })).forEach((c) => c.postMessage({ version: VERSION }));
})()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const da = await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true });
    return da || fetch(e.request);
  })());
});
