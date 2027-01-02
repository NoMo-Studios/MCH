/* MCH Strong: guarda la app en el móvil para que abra al instante y sin conexión.
   Al cambiar cualquier archivo, sube la versión para que se actualice. */
const VERSION = 'mch-1.30.0';
const ASSETS = 'mch-assets-4'; // el cuerpo 3D, su piel y los dibujos: no se borran al actualizar la app
const LV = '6.0.8'; // versión de los idiomas: la misma que en index.html (?v=)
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
      const m = /\/(mch-(?:en|fr|de)\.js)$/.exec(new URL(r.url).pathname);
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
      .then(() => caches.open(ASSETS)).then((c) => Promise.all(['./mch-dibujos.bin', './mch-dibujos-2.bin'].map((f) => c.delete(f)))) // los dibujos de antes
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

  // Los movimientos de los ejercicios: si están guardados se corta el trozo que se pide; si no, se pide a internet.
  if (/\/mch-movimientos\.bin$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(ASSETS), hit = await cache.match('./mch-movimientos.bin');
      const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.get('range') || '');
      if (hit && m) return new Response((await hit.blob()).slice(+m[1], +m[2] + 1), { status: 206, headers: { 'Content-Type': 'application/octet-stream' } });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.status === 200) { const copy = res.clone(); event.waitUntil(cache.put('./mch-movimientos.bin', copy).catch(() => {})); }
      return res;
    })());
    return;
  }

  const store = /\/mch-(cuerpo|piel|cara|ejercicios|leer)/.test(url.pathname) ? ASSETS : VERSION;
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(store).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});

// Fin del descanso con el móvil bloqueado
self.addEventListener('push', (event) => {
  let n = {};
  try { n = event.data.json().notification || {}; } catch (e) {}
  event.waitUntil(self.registration.showNotification(n.title || 'MCH Strong', {
    body: n.body || '', tag: n.tag || 'mch', renotify: true, icon: './icon-192.png', vibrate: [220, 90, 220], data: { url: n.navigate || './' }
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => {
    const c = l.find((x) => x.url.startsWith(self.registration.scope));
    const url = (event.notification.data || {}).url || './';
    if (c && /#amigos$/.test(url)) c.postMessage({ mch: 'amigos' });
    return c ? c.focus() : self.clients.openWindow(url);
  }));
});
