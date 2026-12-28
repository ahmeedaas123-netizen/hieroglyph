/* «الجذور»: a separate section with the roots explained by Rashid Abu Zayd and the user's own list (rashid_roots.json).
   A card is only the root, its meaning beside it, and its drawing: the source's own image, or (d) the signs of the
   dictionary entry that clearly agrees with it in both sound and meaning. The search is on the ROOT only,
   by consecutive letters like the dictionary's (whole root first, then starts with, then contains), never on the meaning.
   Nothing here is mixed into the dictionary's entries, search or counts. */
(function (root) {
  'use strict';
  var D = null, LOADP = null, Q = '', N = 40, OBS = null, DRAWN = false;
  function H() { return root.__HD; }
  function el() { return document.getElementById('roots'); }
  function ar(n) { return n.toLocaleString('ar-EG'); }
  function isOpen() { var b = el(); return !!(b && b.classList.contains('open')); }
  // the same letter forms the dictionary joins (أ إ آ = ا، ى = ي، ة = ه); گ پ چ stay letters of their own; reading marks (- _ ^ *) are not letters
  function norm(s) {
    return String(s || '').replace(/[\u064b-\u065f\u0670\u0640\u200e\u200f]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و')
      .replace(/[^\u0621-\u064Aگپچ]+/g, ' ').trim();
  }
  function noAl(w) { return /^ال../.test(w) ? w.slice(2) : w; }
  function load() {
    if (!LOADP) LOADP = fetch('rashid_roots.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) {
      j.roots.forEach(function (x) {
        var p = String(x.r).split(/[\/()]+/);
        x._a = [norm(p[0])].concat(p.slice(1).join('/').split('/').concat(x.v || []).map(norm)).filter(Boolean);   // whole roots / readings
        x._w = []; x._a.forEach(function (w) { x._w.push(noAl(w)); w.split(' ').forEach(function (z) { if (x._w.indexOf(z) < 0) x._w.push(z); }); });   // their parts
      });
      D = j.roots.sort(function (a, b) { return (a._a[0] || '').localeCompare(b._a[0] || '', 'ar') || (a.u || 0) - (b.u || 0) || (b.p || b.s || b.o ? 1 : 0) - (a.p || a.s || a.o ? 1 : 0) || (a.u ? a.k.slice(1) - b.k.slice(1) : 0); });
    }).catch(function (e) { LOADP = null; throw e; });
    return LOADP;
  }
  function found() {
    var q = norm(Q); if (!Q.trim()) return D; if (!q) return [];
    var sc = [];
    D.forEach(function (x, i) {
      var s = x._a[0] === q ? 5 : x._a.indexOf(q) > 0 || x._w.indexOf(q) >= 0 ? 4 : x._a.concat(x._w).some(function (r) { return r.indexOf(q) === 0; }) ? 3 : x._a.some(function (r) { return r.indexOf(q) > 0; }) ? 2 : 0;
      if (s) sc.push([s, i, x]);
    });
    return sc.sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; }).map(function (z) { return z[2]; });
  }
  function draw1(x) {   // x.s: the signs themselves; x.d: the dictionary entry whose spelling is drawn
    var hd = H(), r = x.s ? {} : hd.byId(x.d); if (!r || !hd.hiero()) return null;
    var g = x.s || hd.disp(r), n = Array.from(g || '').length; if (!g) return null;
    return hd.hieroEl('hi', g, n <= 3 ? 3.2 : n <= 6 ? 2.6 : 2.1, 290, r.h ? r.mdc : null);
  }
  function card(x) {
    var h = H().h, c = h('article', { class: 'rtc', 'data-k': x.k });
    c.append(h('div', { class: 'rttop' },
      h('div', { class: 'rtr' }, h('b', { text: x.r.replace(/\s*\(\d+\)$/, '') }), x.v ? h('span', { text: x.v.join('، ') }) : null),
      h('div', { class: 'rtm' }, h('div', { text: x.m || '—' }), x.e ? h('span', { class: 'rte', dir: 'ltr', text: x.e }) : null)));
    if (x.p) c.append(h('div', { class: 'rtp' }, h('img', { src: x.p, width: x.w, height: x.h, loading: 'lazy', alt: 'رسم ' + x.r })));
    else if ((x.d || x.s) && H().ready()) { var ge = draw1(x); if (ge) c.append(h('div', { class: 'rtp rtp2' }, ge)); }
    return c;
  }
  function results() {
    var h = H().h, box = document.getElementById('rtres'); if (!box) return; box.textContent = '';
    if (OBS) { OBS.disconnect(); OBS = null; }
    if (!D) { box.append(h('div', { class: 'rtsum', text: 'جارٍ التحميل…' })); return; }
    DRAWN = H().ready(); if (!DRAWN) setTimeout(late, 500);
    var L = found();
    if (!L.length) { box.append(h('div', { class: 'rtsum', text: 'لا يوجد جذر يحتوي هذه الأحرف.' })); return; }
    box.append(h('div', { class: 'rtsum', text: ar(L.length) + ' جذر' }));
    var shown = 0, m = h('button', { class: 'more', onclick: next });
    function next() {
      m.remove(); L.slice(shown, shown + N).forEach(function (x) { box.append(card(x)); }); shown += N;
      if (L.length > shown) { m.textContent = 'عرض المزيد (' + ar(L.length - shown) + ' متبقية)'; box.append(m); if (OBS) { OBS.unobserve(m); OBS.observe(m); } }
    }
    // the next page is added on its own near the end of the list, like the dictionary
    if (typeof IntersectionObserver !== 'undefined') OBS = new IntersectionObserver(function (en) { if (en.some(function (e) { return e.isIntersecting; })) next(); }, { root: el(), rootMargin: '600px' });
    next();
  }
  // the dictionary's words can finish loading after this page opens: add their drawings then, without moving the list
  function late() {
    if (DRAWN || !D) return; if (!H().ready()) { setTimeout(late, 500); return; }
    DRAWN = true; if (!isOpen()) { results(); return; }
    var by = {}; D.forEach(function (x) { by[x.k] = x; });
    document.querySelectorAll('#rtres .rtc').forEach(function (c) { var x = by[c.getAttribute('data-k')]; if (x && (x.d || x.s) && !x.p && !c.querySelector('.rtp')) { var ge = draw1(x); if (ge) c.append(H().h('div', { class: 'rtp rtp2' }, ge)); } });
  }
  function draw() {
    var h = H().h, b = el(), t; b.textContent = '';
    var inp = h('input', { id: 'rtq', type: 'search', dir: 'auto', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', placeholder: 'ابحث بالجذر' });
    inp.value = Q;
    var clr = h('button', { class: 'clear', 'aria-label': 'مسح', text: '×', onclick: function () { inp.value = ''; go(); inp.focus(); } });
    function go() { Q = inp.value; clr.style.display = Q ? 'block' : 'none'; clearTimeout(t); t = setTimeout(function () { results(); b.scrollTop = 0; }, 120); }
    inp.addEventListener('input', go);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
    clr.style.display = Q ? 'block' : 'none';
    // the dictionary's letter row, typed at the cursor
    var keys = h('div', { class: 'keys labkeys' });
    function type(c) {
      var s = inp.selectionStart == null ? inp.value.length : inp.selectionStart, e = inp.selectionEnd == null ? s : inp.selectionEnd;
      if (c === '\b') { if (s === e && s > 0) s--; inp.value = inp.value.slice(0, s) + inp.value.slice(e); }
      else { inp.value = inp.value.slice(0, s) + c + inp.value.slice(e); s += c.length; }
      try { inp.setSelectionRange(s, s); } catch (x) { }
      go();
    }
    'أ إ ا ى ب پ ت ث ج چ ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك گ ل م ن ه و ي'.split(' ').forEach(function (c) { keys.append(h('button', { text: c, 'aria-label': 'حرف ' + c, onclick: function () { type(c); } })); });
    keys.append(h('button', { text: '⌫', 'aria-label': 'حذف', onclick: function () { type('\b'); } }));
    b.append(h('div', { class: 'labhead' }, h('div', { class: 'labtitle' }, h('b', { text: 'الجذور' })), h('div', { class: 'searchbox' }, inp, clr), keys), h('div', { id: 'rtres' }));
    results();
  }
  function open() {
    var b = el(); if (!b || !H()) return;
    b.classList.add('open'); document.documentElement.classList.add('labon');
    if (!document.getElementById('rtres')) draw();
    if (!D) load().then(results).catch(function () {
      var r = document.getElementById('rtres'); if (!r) return; r.textContent = '';
      r.append(H().h('div', { class: 'rtsum', text: 'تعذّر تحميل الجذور.' }), H().h('button', { class: 'more', text: 'إعادة المحاولة', onclick: function () { b.textContent = ''; open(); } }));
    });
  }
  function close() { var b = el(); if (!b) return; b.classList.remove('open'); document.documentElement.classList.remove('labon'); }
  root.HDRoots = { open: open, close: close, isOpen: isOpen };
})(window);
