const prefix = 'miaomiao-' + self.registration.scope + '-';
importScripts('./assets/catalog.js');
const cacheName = prefix + '2';
const words = catalog.flatMap(group => group.items.map(([id]) => id));
const files = [
  './', './index.html', './style.css', './game.js', './audio.js', './manifest.webmanifest',
  './assets/catalog.js', './assets/meadow.webp', './assets/round.woff2', './assets/heavy.woff2',
  ...[180,192,512].map(size => './assets/icon-' + size + '.png'),
  ...words.map(id => './assets/words/' + id + '.webp'),
  ...[...words,...reactions].map(id => './assets/voice/' + id + '.mp3')
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    return fetch(req);
  })());
});
