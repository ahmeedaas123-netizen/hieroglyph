/* App shell for offline use.
   Network first WITHOUT the browser's HTTP cache (GitHub Pages keeps files ~10 minutes; mixing a new page with old
   code — or old with new — is what broke the app after updates). The last good copy of each file is kept for offline.
   Scripts are requested with ?v=<build> by index.html, so a page and its scripts always come from the same update.
   Data (.json) files are cached by the page itself, so they are skipped here. */
var SHELL = 'hd-shell-v3';
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return /^hd-shell-/.test(k) && k !== SHELL; }).map(function (k) { return caches.delete(k); })); })
    .then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  var u = new URL(r.url);
  if (u.origin !== location.origin || /\.json$/.test(u.pathname)) return;
  // a page request (mode «navigate») cannot be copied with new options, so it is asked for again by its address
  var fresh = r.mode === 'navigate' ? fetch(r.url, { cache: 'no-store', credentials: 'same-origin' }) : fetch(new Request(r, { cache: 'no-store' }));
  e.respondWith(fresh.then(function (res) {
    if (res && res.ok) { var cp = res.clone(); caches.open(SHELL).then(function (c) { c.put(r, cp); }); }
    return res;
  }).catch(function () { return caches.match(r).then(function (m) { return m || caches.match(r, { ignoreSearch: true }); }).then(function (m) { return m || Response.error(); }); }));
});
