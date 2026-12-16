const prefix = 'miaomiao-' + self.registration.scope + '-';
importScripts('./assets/catalog.js');
const cacheName = prefix + '3';
const words = catalog.flatMap(group => group.items.map(([id]) => id));
const files = [
  './', './index.html', './style.css', './game.js', './audio.js', './manifest.webmanifest',
  './assets/catalog.js', './assets/meadow.webp', './assets/round.woff2', './assets/heavy.woff2',
  ...[180,192,512].map(size => './assets/icon-' + size + '.png'),
  ...words.map(id => './assets/words/' + id + '.webp'),
  ...[...words,...reactions].map(id => './assets/voice/' + id + '.mp3')
];
self.addEventListener('install', event => {
  // 更新版本时重新验证脚本，避免把浏览器中旧的音频逻辑写入新缓存。
  const requests = files.map(path => new Request(path, { cache: 'no-cache' }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
// Safari 的原生播放器会先请求 MP3 的前几个字节，再请求其余内容。
async function audioRange(hit, range) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || !(match[1] || match[2])) return hit;
  const data = await hit.blob();
  const size = data.size;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  }
  return new Response(data.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Accept-Ranges': 'bytes',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${size}`
    }
  });
}
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const hit = await cache.match(req, { ignoreSearch: true });
    const range = req.headers.get('Range');
    if (hit && range && new URL(req.url).pathname.endsWith('.mp3')) return audioRange(hit, range);
    if (hit) return hit;
    return fetch(req);
  })());
});
