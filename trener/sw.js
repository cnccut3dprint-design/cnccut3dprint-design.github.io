// Чтобы страница открывалась и без интернета. Работает только на отдельном адресе, не в облаке Клода.
const NAME = 'trener-5', KEEP = 'trener-lib-1', LIB = ['lib/pose_lite.txt', 'lib/vision_bundle.js', 'lib/vision_wasm_internal.js', 'lib/vision_wasm_internal.wasm', 'fonts/cyrillic-600.woff2', 'fonts/cyrillic-800.woff2', 'fonts/latin-600.woff2', 'fonts/latin-800.woff2'];
const PAGE = ['./', 'index.html', 'count.js', 'coach.js', 'chelovek.js', 'manifest.json', 'icon.png'];
self.addEventListener('install', e => e.waitUntil(Promise.all([caches.open(NAME).then(c => c.addAll(PAGE.map(u => new Request(u, { cache: 'reload' })))), caches.open(KEEP).then(c => Promise.all(LIB.map(u => c.match(u).then(r => r || c.add(u)))))]).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== NAME && x !== KEEP).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const lib = LIB.some(x => e.request.url.endsWith(x));
  // тяжёлое — сразу из телефона, саму страницу — свежую, а без интернета из телефона
  e.respondWith(lib ? caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))
    : fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(NAME).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
