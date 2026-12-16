// 주피터 웹판 (2.6.3 새 판 바로 반영): 인터넷이 없어도 열리게 화면 파일을 보관한다. 인터넷이 되면 늘 새 판을 먼저 받는다 (새 판이 바로 반영되게)
const CACHE = 'jupiter-2.6.3';
const FILES = ['./', 'index.html', 'sync.js', 'web.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'form.xlsx', 'logo.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, {cache: 'no-cache'}).then(r => {   // 2.6.3: 브라우저 보관본(10분) 말고 늘 새 판 확인
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true})));
});
