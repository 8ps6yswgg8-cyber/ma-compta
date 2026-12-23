// Service worker : permet d'ouvrir l'application sans connexion.
// Stratégie « réseau d'abord » : si le réseau répond, on charge la version la plus récente
// (donc pas de numéro de version à changer après une modification) ; sinon on utilise la copie locale.
// Aucune donnée personnelle ne passe par ici : elles sont chiffrées dans la base locale de l'appareil.

const CACHE = 'ma-compta-shell';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'css/theme.css', 'css/style.css',
  'js/app.js', 'js/config.js', 'js/crypto.js', 'js/db.js', 'js/recurring.js', 'js/stats.js', 'js/util.js', 'js/vault.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch(req, { cache: 'no-cache', signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const index = await cache.match('index.html');
      if (index) return index;
    }
    return Response.error();
  }
}
