/* MCH: guarda la app en el móvil para que abra al instante y sin conexión.
   Al cambiar cualquier archivo, sube la versión para que se actualice. */
const VERSION = 'mch-1.22.1';
const ASSETS = 'mch-assets-4'; // el cuerpo 3D y su piel: no se borran al actualizar la app
const LV = '6.0.1'; // versión de los idiomas: la misma que en index.html (?v=)
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './mch-display-400.woff',
  './mch-display-700.woff',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png'
];

/* el idioma que ya usabas se guarda también en la versión nueva, para que abra sin conexión */
async function langs() {
  const out = [];
  for (const k of await caches.keys()) {
    for (const r of await (await caches.open(k)).keys()) {
      const m = /\/(mch-(?:en|fr)\.js)$/.exec(new URL(r.url).pathname);
      if (m) out.push('./' + m[1] + '?v=' + LV);
    }
  }
  return [...new Set(out)];
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(FILES).then(langs).then((l) => Promise.all(l.map((u) => cache.add(u).catch(() => {})))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== ASSETS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // La página: se abre desde la copia guardada (rápido aunque no haya cobertura)
  // y se actualiza por detrás para la próxima vez.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const cached = await cache.match('./index.html');
      const fresh = fetch(req)
        .then((res) => { if (res && res.ok) cache.put('./index.html', res.clone()); return res; })
        .catch(() => null);
      if (cached) { event.waitUntil(fresh); return cached; }
      return (await fresh) || new Response('Sin conexión · Offline · Hors connexion', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    })());
    return;
  }

  const store = /\/mch-(cuerpo|piel|cara)/.test(url.pathname) ? ASSETS : VERSION;
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(store).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
