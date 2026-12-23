// Kori's service worker: keeps the app itself (page, code, fonts, icons) on the
// device so it opens without a connection. It never touches /api, so money data
// always comes from the server.
const CACHE = 'kori-1';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const put = async (req, res) => { if (res.ok) await (await caches.open(CACHE)).put(req, res.clone()); return res; };

// Built files have their content in the name, so old ones pile up: keep only what the current page uses.
async function tidy(html) {
  const c = await caches.open(CACHE);
  const used = new Set(html.match(/\/assets\/[\w.-]+/g) || []);
  if (!used.size) return;
  const keys = (await c.keys()).filter((r) => new URL(r.url).pathname.startsWith('/assets/'));
  if (keys.length > 40) for (const r of keys) if (!used.has(new URL(r.url).pathname)) await c.delete(r);
}

self.addEventListener('fetch', (e) => {
  const { request } = e; const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // The page: newest when online, the saved one when not.
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).then(async (res) => {
      if (res.ok && url.pathname === '/') { const copy = res.clone(); const text = res.clone(); e.waitUntil(put('/', copy).then(async () => tidy(await text.text()))); }
      return res;
    }).catch(async () => (await caches.match('/')) || Response.error()));
    return;
  }
  // Everything else: from the device when there, else fetched and kept.
  if (/^\/(assets|fonts|icons)\//.test(url.pathname)) {
    e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => put(request, res))));
  }
});
