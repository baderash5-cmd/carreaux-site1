// Changez ce numéro à chaque mise en ligne pour vider l'ancien cache.
const VERSION = 'v1';
const CACHE = 'carreaux-' + VERSION;
// Seuls ces fichiers publics sont mis en cache. Aucune saisie ni donnée privée.
const FILES = [
  "/",
  "/catalogue.html",
  "/calculateur.html",
  "/devis.html",
  "/offline.html",
  "/manifest.json",
  "/register-sw.js",
  "/fonts/fonts.css",
  "/fonts/bricolage-latin.woff2",
  "/fonts/manrope-latin.woff2",
  "/icons/apple-touch-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-192.png",
  "/icons/maskable-512.png"
];

// Une réponse redirigée ne peut pas servir à une navigation : on la recopie.
const clean = async (res) => res.redirected
  ? new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers })
  : res;

const keyFor = (pathname) => {
  if (pathname === '/index.html' || pathname === '/index') return '/';
  if (FILES.includes(pathname)) return pathname;
  return FILES.includes(pathname + '.html') ? pathname + '.html' : null;
};

async function refresh(cache, key, request) {
  const res = await fetch(request, { cache: 'no-cache' });
  if (res.ok) await cache.put(key, await clean(res.clone()));
  return res;
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all(FILES.map(async (file) => {
    const res = await fetch(file, { cache: 'reload' });
    if (!res.ok) throw new Error(file + ' : ' + res.status);
    await cache.put(file, await clean(res));
  }))));
  // Pas de skipWaiting : une nouvelle version attend la fermeture de l'application.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('carreaux-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || request.headers.has('authorization')) return;
  const key = keyFor(url.pathname);
  const isPage = request.mode === 'navigate';
  if (!key && !isPage) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (isPage) {
      // Pages : le réseau d'abord, sinon la copie, sinon la page hors connexion.
      try {
        return key ? await clean(await refresh(cache, key, request)) : await fetch(request);
      } catch (e) {
        return (key && await cache.match(key)) || cache.match('/offline.html');
      }
    }
    // Fichiers : la copie tout de suite, mise à jour en arrière-plan.
    const cached = await cache.match(key);
    const update = refresh(cache, key, request);
    if (!cached) return update;
    event.waitUntil(update.catch(() => {}));
    return cached;
  })());
});
