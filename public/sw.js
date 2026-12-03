/* Patient app service worker. Caches the app shell and pages the patient has opened so records
   already loaded work offline. Caches are cleared on sign-out. Staff pages are never touched. */
const SHELL = 'sv-shell-v10';
const PAGES = 'sv-pages-v10';
const SHELL_FILES = ['/css/app.css?v=17', '/patient-css/patient.css?v=6', '/js/app.js?v=8', '/js/odontogram3d.js?v=7', '/models/teeth.bin?v=1', '/fonts/fonts.css', '/fonts/AtkinsonHyperlegible-400.woff2', '/fonts/AtkinsonHyperlegible-700.woff2', '/fonts/FamiljenGrotesk-600.woff2', '/p/offline'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => Promise.all(SHELL_FILES.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => ![SHELL, PAGES].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const isAsset = /^\/(css|js|fonts|icons|models)\//.test(url.pathname);
  if (isAsset) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); return res; })));
    return;
  }
  const inApp = url.pathname === '/p' || url.pathname.startsWith('/p/');
  // Sign-in pages, one-time consent links, and sensitive PDF/export routes are never cached.
  const auth = /^\/p\/(login|verify|logout|consent|documents|bills|prescriptions|export)/.test(url.pathname);
  if (req.mode === 'navigate' && inApp && !auth) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok && !res.redirected) { const copy = res.clone(); caches.open(PAGES).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('/p/offline'))));
  }
});
