// Große, feste Dateien nur einmal laden. Alles andere kommt immer frisch.
const C = 'sichtkontakt-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !/\/(models|vendor|fonts)\//.test(u.pathname)) return;
  e.respondWith(caches.open(C).then(async c => { const h = await c.match(e.request); if (h) return h; const r = await fetch(e.request); if (r.status === 200) c.put(e.request, r.clone()).catch(() => {}); return r; }));
});
