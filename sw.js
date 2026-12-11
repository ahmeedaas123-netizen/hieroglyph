/* App shell for offline use (home-screen copy only).
   Page (index.html): network first WITHOUT the browser's HTTP cache (it names the build), with the device copy after 2.5 s
   on a slow connection. Scripts are asked for as «name?v=<build>»: one build's script never changes, so it is kept on the
   device by its full address and never mixed with another update's (that was the breakage after updates).
   Pictures (.webp .png .jpg .svg …) never change under the same name: they come straight from the device after the
   first time and are only downloaded when missing — re-downloading them on every open (~10 MB) made opening slow.
   Data (.json) files are cached by the page itself, so they are skipped here. */
var SHELL = 'hd-shell-v5', IMG = 'hd-img-v1';
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return (/^hd-shell-/.test(k) && k !== SHELL) || (/^hd-img-/.test(k) && k !== IMG); }).map(function (k) { return caches.delete(k); })); })
    .then(function () { return self.clients.claim(); }));
});
var PIC = /\.(webp|png|jpe?g|gif|svg|ico|woff2?)$/i;
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  var u = new URL(r.url);
  if (u.origin !== location.origin || /\.json$/.test(u.pathname)) return;
  if (PIC.test(u.pathname) && !r.headers.has('range')) {   // pictures: from the device first
    e.respondWith(caches.open(IMG).then(function (c) {
      return c.match(r, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(r).then(function (res) { if (res && res.ok && res.status === 200) c.put(r, res.clone()); return res; });
      });
    }).catch(function () { return fetch(r); }));
    return;
  }
  // a script of ONE update («app.js?v=<build>») never changes: from the device when it is there, else downloaded once
  if (/\.js$/.test(u.pathname) && /(^|[?&])v=/.test(u.search)) {
    e.respondWith(caches.open(SHELL).then(function (c) {
      return c.match(r).then(function (hit) {   // exact address, build number included
        return hit || fetch(new Request(r, { cache: 'no-store' })).then(function (res) { if (res && res.ok) c.put(r, res.clone()); return res; });
      });
    }).catch(function () { return fetch(r); }));
    return;
  }
  // the page itself: newest from the internet (it names the build), but a slow connection does not hold the app:
  // after 2.5 s the copy kept on the device opens, and the new page is still saved for the next time
  if (r.mode === 'navigate') {
    var net = fetch(r.url, { cache: 'no-store', credentials: 'same-origin' }).then(function (res) {
      if (res && res.ok) { var cp = res.clone(); caches.open(SHELL).then(function (c) { c.put(r.url, cp); }); }
      return res;
    });
    e.respondWith(new Promise(function (ok) {
      var done = false;
      net.then(function (res) { if (!done) { done = true; ok(res); } }, function () {
        caches.match(r.url, { ignoreSearch: true }).then(function (m) { if (!done) { done = true; ok(m || Response.error()); } });
      });
      setTimeout(function () { if (done) return; caches.match(r.url, { ignoreSearch: true }).then(function (m) { if (m && !done) { done = true; ok(m); } }); }, 2500);
    }));
    e.waitUntil(net.catch(function () {}));
    return;
  }
  // a page request (mode «navigate») cannot be copied with new options, so it is asked for again by its address
  var fresh = r.mode === 'navigate' ? fetch(r.url, { cache: 'no-store', credentials: 'same-origin' }) : fetch(new Request(r, { cache: 'no-store' }));
  e.respondWith(fresh.then(function (res) {
    if (res && res.ok) { var cp = res.clone(); caches.open(SHELL).then(function (c) { c.put(r, cp); }); }
    return res;
  }).catch(function () { return caches.match(r).then(function (m) { return m || caches.match(r, { ignoreSearch: true }); }).then(function (m) { return m || Response.error(); }); }));
});
