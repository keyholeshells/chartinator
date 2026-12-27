// Keeps the whole app on the device so it opens with no internet. BUILD is filled in by build.mjs.
const CACHE = 'chartinator-2f3faeba5d', FILES = ["./","index.html","local.js","core.js","shapes.js","search.js","export.js","app.js","reader.js","backup.js","shop.js","pdf.min.js","pdf.worker.min.js","jspdf.umd.min.js","jszip.min.js","manifest.webmanifest","icon-192.png","icon-512.png","apple-touch-icon.png"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache:'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('chartinator-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/get/')) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(key, {ignoreSearch:true})).then(hit => hit || fetch(e.request)));
});
