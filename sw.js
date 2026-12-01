const CACHE = 'hisaab-bol-premium-v2';
const ASSETS = [
  './', './index.html', './modern.css', './modern-app.js', './auth.js', './text.js', './lexicon.js',
  './names.js', './parser.js', './ledger.js', './phrases.js', './slip.js',
  './dialog.js', './seed.js', './store.js', './speech.js', './money.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png',
];
self.addEventListener('install', event => event.waitUntil(
  caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('hisaab-bol-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Auth configuration and Groq requests must always go to the live server.
  if (url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('./index.html')));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(() => new Response('Offline: this resource is not cached.', {
    status: 504,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  }))));
});
