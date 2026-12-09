/* «مختبر العلاقات» — phase 1: grouped phonetic search over the whole dictionary.
   Works fully offline on the records already loaded by app.js (no extra data file, no copy of the word list).
   Every word lands in ONE group only, the best one, and exact groups are never mixed with approximate ones:
     1 exact     the pronunciation equals the typed letters
     2 start     it starts with them        3 end   it ends with them        4 contains   they appear in the middle
     5 variant   same letters once writing conventions are unified (أ إ ا ى ي, پ ب, چ گ ج / ḥ ḫ h, j i y, z s, ḳ q)
                 or once the vowel letters (ا و ي / a e i o u y) are left out
     6 near      whole pronunciation close to the typed letters (weighted edit distance, score shown); never exact
   Fields searched: Arabic letters → the Arabic reading of the word (or the source's own Arabic pronunciation);
   Latin letters → the Latin reading, its consonant skeleton and the transliteration as written.
   Hyphens and spaces between the parts of a pronunciation are ignored. Nothing in the records is changed. */
(function (root) {
  'use strict';

  var MARKS = /[ً-ْٰـ]/g;
  function arExact(s) {   // same shape-only unification as the dictionary's exact search (أ, إ and ا stay distinct)
    return String(s || '').replace(MARKS, '').replace(/[آٱ]/g, 'ا').replace(/[ىی]/g, 'ي').replace(/ک/g, 'ك')
      .replace(/[^ء-يپچگ]/g, '');
  }
  function arConv(s) {    // writing conventions unified
    return arExact(s).replace(/[أإآءؤئ]/g, 'ا').replace(/ى/g, 'ي').replace(/پ/g, 'ب').replace(/[چگ]/g, 'ج').replace(/ة/g, 'ه');
  }
  function arWeak(s) { return arConv(s).replace(/[اوي]/g, ''); }
  function latExact(s) { return String(s || '').toLowerCase().normalize('NFC').replace(/[\s\-=.,;:()\[\]⸗]+/g, ''); }
  function latConv(s) {
    return String(s || '').toLowerCase().normalize('NFC').replace(/i̯/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[ꜣꜥʾʿʼ]/g, 'a').replace(/ꞽ/g, 'i').replace(/[jy]/g, 'i').replace(/z/g, 's').replace(/q/g, 'k')
      .replace(/kh|ch/g, 'h').replace(/sh/g, 's').replace(/dj/g, 'd').replace(/tj/g, 't').replace(/x/g, 'h')
      .replace(/[^a-z0-9]/g, '');
  }
  function latWeak(s) { return latConv(s).replace(/[aeiou]/g, ''); }

  // phonetic neighbours: substituting inside one class costs half a letter
  var CLS = {};
  [['ح', 'ه', 'خ', 'غ'], ['س', 'ز', 'ش', 'ص'], ['ت', 'ط', 'ث'], ['د', 'ض', 'ذ', 'ج'], ['ق', 'ك', 'ج'], ['ب', 'ف'], ['ا', 'ع', 'ي', 'و'],
   ['t', 'd'], ['k', 'g'], ['d', 'g'], ['b', 'p', 'f'], ['a', 'i', 'u', 'w', 'e'], ['m', 'n'], ['r', 'l']].forEach(function (g, ci) {
    g.forEach(function (c) { (CLS[c] = CLS[c] || []).push(ci); });
  });
  function subCost(a, b) {
    if (a === b) return 0;
    var x = CLS[a], y = CLS[b];
    if (x && y) for (var i = 0; i < x.length; i++) if (y.indexOf(x[i]) !== -1) return 0.5;
    return 1;
  }
  function dist(a, b, cap) {
    var m = a.length, n = b.length; if (Math.abs(m - n) > cap) return cap + 1;
    var prev = new Array(n + 1), cur = new Array(n + 1), j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (var i = 1; i <= m; i++) {
      cur[0] = i; var lo = cur[0];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + subCost(a.charAt(i - 1), b.charAt(j - 1)));
        if (cur[j] < lo) lo = cur[j];
      }
      if (lo > cap) return cap + 1;
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }

  /* ---------- index: one entry per distinct pronunciation key, pointing to its records ---------- */
  function Index(list) {
    this.n = 0; this.skipped = 0;
    var A = new Map(), L = new Map(), self = this;
    function add(map, key, r, src) {
      if (!key) return;
      var e = map.get(key); if (!e) { e = { k: key, rs: [], src: src }; map.set(key, e); }
      if (e.rs[e.rs.length - 1] !== r) e.rs.push(r);
    }
    list.forEach(function (r) {
      var a = arExact(r._xa), any = false;
      if (a) { add(A, a, r); any = true; }
      [r._pl, r._xs, r._xt].forEach(function (f) { var k = latExact(f); if (k && /[a-z]/.test(latConv(k))) { add(L, k, r); any = true; } });
      if (any) self.n++; else self.skipped++;
    });
    function pack(map, conv, weak) {
      var arr = Array.from(map.values());
      arr.forEach(function (e) { e.c = conv(e.k); e.w = weak(e.k); });
      return arr;
    }
    this.ar = pack(A, arConv, arWeak);
    this.lat = pack(L, latConv, latWeak);
  }

  var GROUPS = [
    ['exact', 'تطابق كامل', 'النطق هو الحروف المكتوبة نفسها'],
    ['start', 'تبدأ بـ', 'النطق يبدأ بالحروف المكتوبة'],
    ['end', 'تنتهي بـ', 'النطق ينتهي بالحروف المكتوبة'],
    ['contains', 'تحتوي عليه', 'الحروف المكتوبة في وسط النطق'],
    ['variant', 'اختلاف في الحركات أو طريقة النقل', 'تتطابق الحروف بعد توحيد طريقة كتابتها أو إهمال حروف العلة'],
    ['near', 'تشابه صوتي قريب', 'تقريبي — ليس تطابقًا؛ الرقم درجة التشابه']
  ];

  function posGroup(key, q) {
    if (key === q) return 'exact';
    var p = key.indexOf(q); if (p === -1) return null;
    if (p === 0) return 'start';
    if (p + q.length === key.length) return 'end';
    return 'contains';
  }
  var RANK = { exact: 1, start: 2, end: 3, contains: 4, variant: 5, near: 6 };

  Index.prototype.query = function (raw, opt) {
    opt = opt || {};
    var t0 = Date.now(), s = String(raw || '').trim();
    var isAr = /[؀-ۿ]/.test(s);
    var q = isAr ? arExact(s) : latExact(s);
    var res = { q: q, script: isAr ? 'ar' : 'lat', groups: {}, total: 0, ms: 0 };
    GROUPS.forEach(function (g) { res.groups[g[0]] = []; });
    if (!q) return res;
    var keys = isAr ? this.ar : this.lat;
    var qc = isAr ? arConv(q) : latConv(q), qw = isAr ? arWeak(q) : latWeak(q);
    var best = new Map();   // record -> {g, score, why, key}
    function put(r, g, extra) {
      var cur = best.get(r);
      if (cur && (RANK[cur.g] < RANK[g] || (cur.g === g && (cur.score || 0) >= (extra.score || 0)))) return;
      best.set(r, Object.assign({ g: g }, extra));
    }
    var nearOn = qc.length >= 3 && opt.near !== false, cap = qc.length <= 4 ? 1 : qc.length <= 7 ? 1.5 : 2;
    for (var i = 0; i < keys.length; i++) {
      var e = keys[i], g = posGroup(e.k, q), k;
      if (g) { for (k = 0; k < e.rs.length; k++) put(e.rs[k], g, { key: e.k }); continue; }
      var why = '';
      if (qc && e.c.indexOf(qc) !== -1) why = 'طريقة كتابة الحروف';
      else if (qw && qw.length >= 2 && e.w.indexOf(qw) !== -1 && e.w.length <= qw.length + 4) why = 'حروف العلة';
      if (why) { for (k = 0; k < e.rs.length; k++) put(e.rs[k], 'variant', { key: e.k, why: why }); continue; }
      if (nearOn) {
        var d = dist(qc, e.c, cap);
        if (d > 0 && d <= cap) {
          var sc = Math.round((1 - d / Math.max(qc.length, e.c.length)) * 100);
          if (sc >= 65) for (k = 0; k < e.rs.length; k++) put(e.rs[k], 'near', { key: e.k, score: sc });
        }
      }
    }
    best.forEach(function (v, r) { res.groups[v.g].push({ r: r, key: v.key, why: v.why || '', score: v.score || 0 }); });
    GROUPS.forEach(function (g) {
      var a = res.groups[g[0]];
      a.sort(function (x, y) {
        return (y.score - x.score) || (x.key.length - y.key.length) || ((x.r.h ? 0 : 1) - (y.r.h ? 0 : 1)) || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0)
          || ((+x.r.i || 0) - (+y.r.i || 0));
      });
      res.total += a.length;
    });
    res.ms = Date.now() - t0;
    return res;
  };

  var api = { Index: Index, GROUPS: GROUPS, arExact: arExact, arConv: arConv, arWeak: arWeak, latExact: latExact, latConv: latConv, latWeak: latWeak, dist: dist };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.HDLabEngine = api;

  /* ---------- UI (browser only) ---------- */
  var IX = null, IXN = -1, LAST = null, QV = '', SHOW = {}, OPEN = { exact: 1, start: 1, end: 1, contains: 1, variant: 1, near: 1 };
  var STEP = 25;
  function H() { return root.__HD; }
  function el() { return document.getElementById('lab'); }
  function ensureIndex() {
    var hd = H(), all = hd.all();
    if (!IX || IXN !== hd.version()) { IX = new Index(all); IXN = hd.version(); LAST = null; }
    return IX;
  }
  function isOpen() { var b = el(); return !!(b && b.classList.contains('open')); }
  function open() {
    var b = el(); if (!b) return;
    b.classList.add('open'); document.documentElement.classList.add('labon');
    draw();
    if (!QV) setTimeout(function () { var i = document.getElementById('labq'); if (i) try { i.focus(); } catch (e) {} }, 80);
  }
  function close() { var b = el(); if (!b) return; b.classList.remove('open'); document.documentElement.classList.remove('labon'); }

  function draw() {
    var hd = H(), h = hd.h, b = el(); b.textContent = '';
    var inp = h('input', { id: 'labq', type: 'search', dir: 'auto', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', placeholder: 'اكتب لفظًا: جد، حتب، nfr…' });
    inp.value = QV;
    var t; inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { QV = inp.value; SHOW = {}; results(); }, 220); });
    var keys = h('div', { class: 'keys labkeys' });
    'أ ى ع و ب پ ف م ن ر ه ح خ غ س ز ش ق ك ج ت ث د چ'.split(' ').forEach(function (c) {
      keys.append(h('button', { text: c, onclick: function () { inp.value += c; QV = inp.value; SHOW = {}; results(); } }));
    });
    keys.append(h('button', { text: '⌫', onclick: function () { inp.value = inp.value.slice(0, -1); QV = inp.value; SHOW = {}; results(); } }));
    var head = h('div', { class: 'labhead' },
      h('div', { class: 'labtitle' }, h('b', { text: 'مختبر العلاقات' }), h('span', { text: 'البحث الصوتي في القاموس كله' })),
      h('div', { class: 'searchbox' }, inp), keys);
    b.append(head, h('div', { id: 'labres' }));
    results();
  }

  function results() {
    var hd = H(), h = hd.h, box = document.getElementById('labres'); if (!box) return;
    box.textContent = '';
    if (!hd.ready()) { box.append(h('div', { class: 'empty', text: 'جاري تحميل القاموس… لحظات' })); setTimeout(results, 600); return; }
    if (!QV.trim()) {
      box.append(h('div', { class: 'labintro' },
        h('p', { text: 'اكتب أي لفظ بالحروف العربية أو اللاتينية، وتظهر كل الكلمات التي تحمله، مقسّمة إلى مجموعات منفصلة:' }),
        h('ul', null, GROUPS.map(function (g) { return h('li', null, h('b', { text: g[1] + ': ' }), g[2]); })),
        h('p', { class: 'labnote', text: 'التطابق التام لا يختلط بالتقريبي. البحث يعمل بدون إنترنت على كل كلمات القاموس.' })));
      return;
    }
    if (!IX || IXN !== hd.version()) {   // first use: build the phonetic index once (about a second), then show the results
      box.append(h('div', { class: 'empty', text: 'جاري تجهيز الفهرس الصوتي للقاموس كله… لحظة' }));
      setTimeout(function () { ensureIndex(); results(); }, 30); return;
    }
    var ix = IX, key = QV + '\u0001' + IXN;
    if (!LAST || LAST.k !== key) LAST = { k: key, r: ix.query(QV) };
    var R = LAST.r;
    box.append(h('div', { class: 'labsum', text: R.total.toLocaleString('ar-EG') + ' كلمة · ' + (R.script === 'ar' ? 'بالنطق العربي' : 'بالنطق اللاتيني') + ' · ' + R.ms + ' ms' }));
    if (!R.total) { box.append(h('div', { class: 'empty', text: 'لا توجد كلمة تحمل هذا اللفظ.' })); return; }
    if (!R.groups.exact.length) {
      var cv = R.groups.variant.filter(function (x) { return x.why === 'طريقة كتابة الحروف'; });
      var cand = cv.length && cv.find(function (x) { return (R.script === 'ar' ? arConv(x.key) : latConv(x.key)) === (R.script === 'ar' ? arConv(R.q) : latConv(R.q)); });
      if (cand) box.append(h('button', { class: 'labhint', onclick: function () { QV = cand.key; SHOW = {}; var i = document.getElementById('labq'); if (i) i.value = QV; results(); } },
        'لا يوجد تطابق كامل بالحروف المكتوبة نفسها. أقرب كتابة في القاموس: ', h('b', { text: cand.key }), ' — اضغط للبحث بها'));
    }
    GROUPS.forEach(function (g) {
      var arr = R.groups[g[0]], id = g[0];
      if (!arr.length) { box.append(h('div', { class: 'labg labg-' + id + ' empty0' }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: g[1] }), h('span', { class: 'labgn', text: '٠' })))); return; }
      var sec = h('section', { class: 'labg labg-' + id + (OPEN[id] ? ' on' : '') });
      var hdr = h('button', { class: 'labgh', onclick: function () { OPEN[id] = OPEN[id] ? 0 : 1; results(); } },
        h('span', { class: 'labgt', text: g[1] }), h('span', { class: 'labgn', text: arr.length.toLocaleString('ar-EG') }), h('span', { class: 'labgc', text: OPEN[id] ? '▾' : '◂' }));
      sec.append(hdr);
      if (OPEN[id]) {
        sec.append(h('div', { class: 'labgd', text: g[2] }));
        if (!arr.length) sec.append(h('div', { class: 'labnone', text: 'لا شيء' }));
        var n = Math.min(arr.length, SHOW[id] || STEP);
        for (var i = 0; i < n; i++) sec.append(row(arr[i], id));
        if (arr.length > n) sec.append(h('button', { class: 'more', text: 'عرض المزيد (' + (arr.length - n).toLocaleString('ar-EG') + ')', onclick: function () { SHOW[id] = n + STEP * 2; results(); } }));
      }
      box.append(sec);
    });
  }

  function row(x, gid) {
    var hd = H(), h = hd.h, r = x.r, ar = hd.effAr(r);
    var glyph = hd.disp(r);
    var n = Array.from(glyph || '').length;
    var hi = glyph && hd.hiero()
      ? h('div', { class: 'labhi' }, hd.hieroEl('hi', glyph, n <= 3 ? 2.4 : n <= 6 ? 1.8 : 1.4, 124, r.h ? r.mdc : null))
      : h('div', { class: 'labhi nog', text: r.g || '—' });
    var pr = h('div', { class: 'labpr' },
      r._pa ? h('span', { class: 'labpa', text: r._pa }) : null,
      r._pl ? h('span', { class: 'labpl', text: r._pl }) : null,
      !r._pa && !r._pl && r.t ? h('span', { class: 'labpl', text: r.t }) : null);
    var meta = [];
    if (gid === 'near') meta.push(h('span', { class: 'labsc', text: x.score + '٪' }));
    if (gid === 'variant' && x.why) meta.push(h('span', { class: 'labwhy', text: x.why }));
    return h('button', { class: 'labrow', onclick: function () { hd.openDetail(r.i); } },
      hi, h('div', { class: 'labtx' }, pr,
        h('div', { class: 'labmn' + (hd.isMT(r) ? ' mtr' : ''), text: ar || r.e || '' }),
        meta.length ? h('div', { class: 'labmeta' }, meta) : null));
  }

  root.HDLab = { open: open, close: close, isOpen: isOpen, index: function () { return ensureIndex(); }, query: function (q) { return ensureIndex().query(q); } };
})(typeof window !== 'undefined' ? window : this);
