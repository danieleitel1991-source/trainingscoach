// Macht die App ohne Internet nutzbar. Bei JEDER Änderung an App-Dateien VERSION erhöhen.
const VERSION = 'v1.9.0';
const CACHE = `trainingscoach-${VERSION}`;
const DATEIEN = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/app.js', 'js/aktiv.js', 'js/coach.js', 'js/ki.js', 'js/auswertung.js', 'js/pause.js', 'js/fortschritt.js', 'js/db.js', 'js/logik.js', 'js/backup.js', 'js/plan.js', 'js/grafik.js', 'js/regeln.js', 'js/checkliste.js', 'js/schmerz.js', 'js/kurz.js', 'js/zeit.js', 'js/urlaub.js', 'js/gesund.js', 'js/gesundheit.js', 'fonts/barlow-condensed-600.woff2', 'fonts/barlow-condensed-800-italic.woff2', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((k) => Promise.all(k.filter((n) => n.startsWith('trainingscoach-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'aktualisieren') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
