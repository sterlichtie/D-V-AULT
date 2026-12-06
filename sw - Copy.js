// DÉ(V)AULT — service worker untuk "Pasang di HP".
// Strategi: selalu ambil versi terbaru dari internet; salinan tersimpan hanya dipakai saat offline.
// Jadi pembaruan website langsung terlihat, tidak tertahan versi lama.
const CACHE = 'devault-v1';
const SHELL = ['/', '/index.html', '/style.css', '/app.js', '/formats.js', '/mindmap.js', '/cite.js', '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Hanya file situs ini; data (Supabase), /api, dan situs lain tidak disentuh.
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-store' });
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? '/' : req, copy)).catch(() => {});
      }
      return res;
    } catch {
      const hit = await caches.match(req.mode === 'navigate' ? '/' : req);
      if (hit) return hit;
      return new Response('Offline — sambungkan internet untuk membuka DÉ(V)AULT.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
