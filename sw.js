// ============================================================
// SW.JS - Service Worker para Lista de Precios PWA
// ============================================================

const CACHE_NAME = 'lista-precios-v1';
const RECURSOS_ESTATICOS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json'
];

// Instalar: cachear recursos estáticos
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(RECURSOS_ESTATICOS))
      .then(() => self.skipWaiting())
  );
});

// Activar: limpiar cachés viejos
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// Fetch: estrategia Cache First para estáticos, Network First para tasa
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Solo manejar mismo origen
  if (url.origin !== location.origin) return;

  // API de tasa (GitHub Raw) → Network First con fallback a cache
  if (url.hostname === 'raw.githubusercontent.com') {
    event.respondWith(
      fetch(event.request)
        .then(resp => {
          if (resp.ok) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          }
          return resp;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Recursos estáticos → Cache First
  event.respondWith(
    caches.match(event.request)
      .then(cached => cached || fetch(event.request))
  );
});

// Mensajes desde la app (opcional)
self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});