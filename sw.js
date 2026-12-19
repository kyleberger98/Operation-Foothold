/* Service worker that makes Gridline Command installable and playable offline.
   Pages go to the network so updates arrive on the next online visit. If the network is slow (3 s) or offline,
   the cached page is served instead and the download finishes in the background for next time.
   Icons and other files are cache first. Google Fonts are cached at install, then served from cache and refreshed in the background.
   Online multiplayer traffic is never touched. Tapping a turn alert brings the game to the front. Bump VERSION with each release so icons and the manifest refresh. */
const VERSION = 'gc-v4';
// Cache Storage is shared across all apps on this origin, even across service worker scopes.
const isOldGameCache = k => /^gc-v\d+$/.test(k) && k !== VERSION;
const SHELL = [
  './', './index.html', './gridline-command.html', './operation-foothold-final.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-192.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-64.png'
];
const FONTS = 'gc-fonts';
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Saira+Condensed:wght@500;700&family=Nunito:wght@500;600;700;800&display=swap';
const SLOW = 3000;

// the page asks for the fonts before this worker exists, so fetch them here once (latin subsets only)
function cacheFonts() {
  return caches.open(FONTS).then(async c => {
    if (await c.match(FONT_CSS, {ignoreVary: true})) return;
    const r = await fetch(FONT_CSS);
    if (!r.ok) return;
    const css = await r.clone().text();
    const urls = new Set();
    for (const block of css.split('/* ')) {
      if (!/^latin(-ext)? \*\//.test(block)) continue;
      for (const m of block.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)) urls.add(m[1]);
    }
    await Promise.all([...urls].map(u => fetch(u).then(f => { if (f.ok) return c.put(u, f); })));
    await c.put(FONT_CSS, r);
  }).catch(() => {});
}
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL))
    .then(() => Promise.race([cacheFonts(), new Promise(r => setTimeout(r, 10000))]))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(isOldGameCache).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
const cachedPage = req => caches.open(VERSION).then(async c => (await c.match(req, {ignoreSearch: true})) || c.match('./gridline-command.html'));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req, {ignoreVary: true});
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    const net = fetch(req, {cache: 'no-cache'}).then(r => {
      if (!r.ok) return r;
      const copy = r.clone();
      return caches.open(VERSION).then(c => c.put(req, copy)).then(() => r, () => r);
    });
    e.waitUntil(net.catch(() => {}));   // keep the worker alive until the cache is updated
    e.respondWith(new Promise(done => {
      const t = setTimeout(() => cachedPage(req).then(hit => { if (hit) done(hit); }), SLOW);
      net.then(r => { clearTimeout(t); done(r); },
        () => { clearTimeout(t); cachedPage(req).then(hit => done(hit || Response.error())); });
    }));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req);
    if (hit) return hit;
    const r = await fetch(req);
    if (r.ok) await c.put(req, r.clone()).catch(() => {});
    return r;
  }));
});

// a turn alert was tapped: bring an open game window to the front, or open the game
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './gridline-command.html';
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => {
    const open = list.find(c => c.url.split('#')[0] === url) || list[0];
    return open ? open.focus() : self.clients.openWindow(url);
  }));
});
