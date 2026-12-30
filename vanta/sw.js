/* Pages and code come from the network first, so an update shows straight away; the cache is only for playing offline.
   Pictures, sounds and fonts come from the cache first and refresh quietly behind it. */
const CACHE = 'vanta-14';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(k => Promise.all(k.filter(n => n.startsWith('vanta-') && n !== CACHE).map(n => caches.delete(n))))
      .then(() => clients.claim()),
  ),
);
self.addEventListener('fetch', e => {
  const r = e.request,
    u = new URL(r.url);
  if (r.method !== 'GET' || u.pathname.startsWith('/api/') || u.origin !== location.origin || r.headers.has('range'))
    return;
  const media = /\.(webp|png|jpg|svg|mp3|mp4|wav|woff2)$/.test(u.pathname);
  const net = () =>
    fetch(r).then(x => {
      if (x.ok && x.status === 200) {
        const c = x.clone();
        e.waitUntil(caches.open(CACHE).then(k => k.put(r, c)));
      }
      return x;
    });
  e.respondWith(
    media
      ? caches.match(r).then(hit => {
          if (hit) {
            e.waitUntil(net().catch(() => {}));
            return hit;
          }
          return net();
        })
      : net().catch(() =>
          caches.match(r).then(hit => hit || (r.mode === 'navigate' ? caches.match('./') : null) || Response.error()),
        ),
  );
});
