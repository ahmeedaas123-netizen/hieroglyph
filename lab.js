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

  /* user-chosen letter equivalences («ج=چ ب=پ»): when switched on, letters in one set count as the same letter for the
     exact / start / end / contains groups. Off by default, so the strict letter-for-letter rule stays the default. */
  function parseEq(txt) {
    var m = {}, sets = [];
    String(txt || '').split(/[\s,،؛;]+/).forEach(function (tok) {
      var parts = tok.split('=').map(function (x) { return x.trim(); }).filter(Boolean);
      if (parts.length < 2) return;
      var chars = parts.map(function (x) { return Array.from(x)[0]; }), canon = m[chars[0]] || chars[0];
      chars.forEach(function (c) { m[c] = canon; });
      sets.push(chars);
    });
    return { map: m, sets: sets, sig: JSON.stringify(m) };
  }
  function applyEq(s, m) { var o = ''; for (var i = 0; i < s.length; i++) { var c = s.charAt(i); o += m[c] || c; } return o; }

  Index.prototype.query = function (raw, opt) {
    opt = opt || {};
    var EQ = opt.eq && opt.eq.sets && opt.eq.sets.length ? opt.eq : null;
    var t0 = Date.now(), s = String(raw || '').trim();
    var isAr = /[؀-ۿ]/.test(s);
    var q = isAr ? arExact(s) : latExact(s);
    var res = { q: q, script: isAr ? 'ar' : 'lat', groups: {}, total: 0, ms: 0 };
    GROUPS.forEach(function (g) { res.groups[g[0]] = []; });
    if (!q) return res;
    var keys = isAr ? this.ar : this.lat;
    var qe = EQ ? applyEq(q, EQ.map) : q;
    if (EQ && keys._eq !== EQ.sig) { keys.forEach(function (e) { e.m = applyEq(e.k, EQ.map); }); keys._eq = EQ.sig; }
    var qc = isAr ? arConv(q) : latConv(q), qw = isAr ? arWeak(q) : latWeak(q);
    var best = new Map();   // record -> {g, score, why, key}
    function put(r, g, extra) {
      var cur = best.get(r);
      if (cur && (RANK[cur.g] < RANK[g] || (cur.g === g && (cur.score || 0) >= (extra.score || 0)))) return;
      best.set(r, Object.assign({ g: g }, extra));
    }
    var nearOn = qc.length >= 3 && opt.near !== false, cap = qc.length <= 4 ? 1 : qc.length <= 7 ? 1.5 : 2;
    for (var i = 0; i < keys.length; i++) {
      var e = keys[i], g = EQ ? posGroup(e.m, qe) : posGroup(e.k, q), k;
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

  var api = { parseEq: parseEq, applyEq: applyEq, Index: Index, GROUPS: GROUPS, arExact: arExact, arConv: arConv, arWeak: arWeak, latExact: latExact, latConv: latConv, latWeak: latWeak, dist: dist };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.HDLabEngine = api;

  /* ---------- sign engine (phase 2) ----------
     Sign sound values come ONLY from sources already in the app: the JSesh sign list (js_signs.json, MdC values; 'p' = phonetic)
     and the sign table of the user's book (SIGNS in app.js, Arabic values). No value is invented or inferred.
     Signs of a word come from its Gardiner codes (field g) as stored in the dictionary. */
  var MDC = { a: 'ꜥ', A: 'ꜣ', H: 'ḥ', x: 'ḫ', X: 'ẖ', S: 'š', T: 'ṯ', D: 'ḏ', i: 'ỉ', q: 'ḳ' };
  function mdcToTr(v) { return String(v || '').replace(/[aAHxXSTDiq]/g, function (c) { return MDC[c]; }); }
  function codesOf(r) {
    var g = String(r.g || ''); if (!g) return [];
    return g.split(/[^A-Za-z0-9]+/).filter(function (c) { return /^(?:[A-Z]|Aa|NL|NU)\d{1,3}[A-Za-z]?$/.test(c); });
  }
  function SignIndex(list, js, book, E) {
    var byCode = new Map(), self = this;
    list.forEach(function (r) {
      var cs = codesOf(r); if (!cs.length) return;
      var seen = {};
      cs.forEach(function (c) { if (seen[c]) return; seen[c] = 1; var a = byCode.get(c); if (!a) { a = []; byCode.set(c, a); } a.push(r); });
    });
    this.byCode = byCode;
    // sound values: [code, value as in source, Arabic reading, Latin key, source]
    var vals = [];
    Object.keys((js && js.c) || {}).forEach(function (code) {
      (js.c[code].t || []).forEach(function (t) {
        if (t[1] !== 'p') return;
        var tr = mdcToTr(t[0]);
        vals.push({ code: code, v: tr, ar: arExact(E.readAr(tr)), lat: latExact(tr), src: 'JSesh' });
      });
    });
    (book || []).forEach(function (o) {
      if (!o.c || !o.p) return;
      String(o.p).split(/[–\-،,()]+/).map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (v) {
        var a = arExact(v); if (a) vals.push({ code: o.c, v: v, ar: a, lat: '', src: 'كتابك' });
      });
    });
    this.vals = vals;
  }
  SignIndex.prototype.forSound = function (q, script, eq) {
    var exact = [], part = [], seenE = {}, seenP = {};
    var m = eq && eq.sets && eq.sets.length ? eq.map : null;
    var qq = m ? applyEq(q, m) : q;
    this.vals.forEach(function (x) {
      var k = script === 'ar' ? x.ar : x.lat; if (!k) return;
      var kk = m ? applyEq(k, m) : k;
      var id = x.code + '|' + x.v + '|' + x.src;
      if (kk === qq) { if (!seenE[id]) { seenE[id] = 1; exact.push(x); } return; }
      var how = '';
      if (qq.indexOf(kk) !== -1) how = 'قيمتها جزء من اللفظ';
      else if (qq.length >= 2 && kk.indexOf(qq) === 0) how = 'قيمتها تبدأ باللفظ';
      if (how && !seenP[id]) { seenP[id] = 1; part.push(Object.assign({ how: how }, x)); }
    });
    function cmp(a, b) { return (b.v.length - a.v.length) || (a.code < b.code ? -1 : 1); }
    exact.sort(function (a, b) { return a.code < b.code ? -1 : a.code > b.code ? 1 : 0; });
    part.sort(cmp);
    return { exact: exact, part: part };
  };
  // most frequent signs, repeated sign groups and distinct spellings among a set of words
  function signStats(recs) {
    var one = new Map(), two = new Map(), three = new Map(), sp = new Map();
    recs.forEach(function (r) {
      var cs = codesOf(r); if (!cs.length) return;
      var s1 = {}, s2 = {}, s3 = {};
      cs.forEach(function (c, i) {
        if (!s1[c]) { s1[c] = 1; one.set(c, (one.get(c) || 0) + 1); }
        if (i + 1 < cs.length) { var b = c + '-' + cs[i + 1]; if (!s2[b]) { s2[b] = 1; two.set(b, (two.get(b) || 0) + 1); } }
        if (i + 2 < cs.length) { var t = c + '-' + cs[i + 1] + '-' + cs[i + 2]; if (!s3[t]) { s3[t] = 1; three.set(t, (three.get(t) || 0) + 1); } }
      });
      var k = cs.join('-'), e = sp.get(k); if (!e) { e = { codes: k, n: 0, r: r }; sp.set(k, e); } e.n++;
    });
    function top(map, min, n) { return Array.from(map.entries()).filter(function (x) { return x[1] >= min; }).sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); }).slice(0, n); }
    return { signs: top(one, 1, 15), pairs: top(two, 2, 12), triples: top(three, 2, 8), spellings: Array.from(sp.values()).sort(function (a, b) { return b.n - a.n; }) };
  }

  /* ---------- UI (browser only) ---------- */
  var IX = null, IXN = -1, LAST = null, QV = '', SHOW = {}, OPEN = { exact: 1, start: 1, end: 1, contains: 1, variant: 1, near: 1 };
  var VIEW = 'words', SUB = null, SGX = null, SGN = -1, JS = null, JSP = null;
  var STEP = 25;
  var EQS = { on: false, txt: 'ج=چ ب=پ' };
  try { var sv = JSON.parse(localStorage.getItem('hdlab.eq') || 'null'); if (sv) EQS = { on: !!sv.on, txt: String(sv.txt || EQS.txt) }; } catch (e) { }
  function saveEq() { try { localStorage.setItem('hdlab.eq', JSON.stringify(EQS)); } catch (e) { } }
  function eqOpt() { return EQS.on ? parseEq(EQS.txt) : null; }
  function H() { return root.__HD; }
  function el() { return document.getElementById('lab'); }
  function ensureIndex() {
    var hd = H(), all = hd.all();
    if (!IX || IXN !== hd.version()) { IX = new Index(all); IXN = hd.version(); LAST = null; SGX = null; }
    return IX;
  }
  function loadJS() {
    if (!JSP) JSP = H().ensureEnc().then(function () { JS = H().jsm() || { c: {} }; return JS; }).catch(function () { JS = { c: {} }; return JS; });
    return JSP;
  }
  function ensureSigns() {
    var hd = H();
    if (!SGX || SGN !== hd.version()) { SGX = new SignIndex(hd.all(), JS, hd.bookSigns(), hd.E); SGN = hd.version(); }
    return SGX;
  }
  function isOpen() { var b = el(); return !!(b && b.classList.contains('open')); }
  function open() {
    var b = el(); if (!b) return;
    b.classList.add('open'); document.documentElement.classList.add('labon');
    draw();
    if (!QV) setTimeout(function () { var i = document.getElementById('labq'); if (i) try { i.focus(); } catch (e) {} }, 80);
  }
  function close() { var b = el(); if (!b) return; b.classList.remove('open'); document.documentElement.classList.remove('labon'); }
  function setQ(v) { QV = v; SHOW = {}; SUB = null; if (VIEW === 'rel' || VIEW === 'coll' || VIEW === 'pat') VIEW = 'words'; RVIEW = null; var i = document.getElementById('labq'); if (i && i.value !== v) i.value = v; results(); }

  function draw() {
    var hd = H(), h = hd.h, b = el(); b.textContent = '';
    var inp = h('input', { id: 'labq', type: 'search', dir: 'auto', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', placeholder: 'اكتب لفظًا: جد، حتب، nfr…' });
    inp.value = QV;
    var t; inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { setQ(inp.value); }, 220); });
    var keys = h('div', { class: 'keys labkeys' });
    'أ ى ع و ب پ ف م ن ر ه ح خ غ س ز ش ق ك ج ت ث د چ'.split(' ').forEach(function (c) {
      keys.append(h('button', { text: c, onclick: function () { setQ(inp.value + c); } }));
    });
    keys.append(h('button', { text: '⌫', onclick: function () { setQ(inp.value.slice(0, -1)); } }));
    var head = h('div', { class: 'labhead' },
      h('div', { class: 'labtitle' }, h('b', { text: 'مختبر العلاقات' }), h('span', { text: 'البحث الصوتي في القاموس كله' })),
      h('div', { class: 'searchbox' }, inp), keys);
    b.append(head, h('div', { id: 'labres' }));
    results();
  }

  function eqBar() {
    var hd = H(), h = hd.h, sets = parseEq(EQS.txt).sets;
    var label = sets.length ? sets.map(function (x) { return x.join(' = '); }).join(' · ') : 'لا توجد حروف';
    return h('div', { class: 'labeq' + (EQS.on ? ' on' : '') },
      h('button', { class: 'labeqsw', 'aria-pressed': EQS.on ? 'true' : 'false', onclick: function () { EQS.on = !EQS.on; saveEq(); LAST = null; results(); } },
        h('span', { class: 'labsw' }), h('span', { text: 'اعتبر ' + label + ' تطابقًا' })),
      h('button', { class: 'labeqed', text: 'تعديل', onclick: eqEditor }));
  }
  function eqEditor() {
    var hd = H(), h = hd.h, box = document.getElementById('labres'); if (!box) return;
    var ta = h('textarea', { dir: 'rtl', rows: '3', class: 'labeqta' }); ta.value = EQS.txt;
    var ed = h('div', { class: 'labeqbox' },
      h('div', { text: 'اكتب كل مجموعة حروف متساوية بينها «=»، وافصل بين المجموعات بمسافة. مثال: ج=چ ب=پ س=ص' }), ta,
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', text: 'حفظ', onclick: function () { EQS.txt = ta.value.trim(); saveEq(); LAST = null; results(); } }),
        h('button', { class: 'btn', text: 'إلغاء', onclick: function () { results(); } })));
    box.insertBefore(ed, box.firstChild.nextSibling);
    try { ta.focus(); } catch (e) { }
  }

  function results() {
    var hd = H(), h = hd.h, box = document.getElementById('labres'); if (!box) return;
    box.textContent = '';
    if (!hd.ready()) { box.append(h('div', { class: 'empty', text: 'جاري تحميل القاموس… لحظات' })); setTimeout(results, 600); return; }
    if (VIEW === 'coll') { collView(box); return; }
    if (VIEW === 'pat') { if (!IX || IXN !== hd.version()) { ensureIndex(); } patView(box); return; }
    if (VIEW === 'rel' && RVIEW) {
      if (!IX || IXN !== hd.version()) { box.append(h('div', { class: 'empty', text: 'جاري تجهيز الفهرس… لحظة' })); setTimeout(function () { ensureIndex(); results(); }, 30); return; }
      relView(box); return;
    }
    box.append(h('div', { class: 'labtop' }, h('button', { class: 'labcollbtn', text: '🔍 اكتشاف الأنماط', onclick: function () { VIEW = 'pat'; results(); } }), h('button', { class: 'labcollbtn', text: '📚 مجموعاتي', onclick: function () { VIEW = 'coll'; COLL = null; results(); } })));
    box.append(eqBar());
    if (!QV.trim()) {
      box.append(h('div', { class: 'labintro' },
        h('p', { text: 'اكتب أي لفظ بالحروف العربية أو اللاتينية، وتظهر كل الكلمات التي تحمله، مقسّمة إلى مجموعات منفصلة:' }),
        h('ul', null, GROUPS.map(function (g) { return h('li', null, h('b', { text: g[1] + ': ' }), g[2]); })),
        h('p', { text: 'وفي تبويب «العلامات»: العلامات التي تحمل اللفظ، وأكثر العلامات ومجموعاتها تكرارًا في الكلمات، والكتابات المختلفة لنفس النطق.' }),
        h('p', { class: 'labnote', text: 'التطابق التام لا يختلط بالتقريبي. البحث يعمل بدون إنترنت على كل كلمات القاموس.' })));
      return;
    }
    if (!IX || IXN !== hd.version()) {   // first use: build the phonetic index once (about a second), then show the results
      box.append(h('div', { class: 'empty', text: 'جاري تجهيز الفهرس الصوتي للقاموس كله… لحظة' }));
      setTimeout(function () { ensureIndex(); results(); }, 30); return;
    }
    var ix = IX, key = QV + '\u0001' + IXN + '\u0001' + (EQS.on ? EQS.txt : '');
    if (!LAST || LAST.k !== key) LAST = { k: key, r: ix.query(QV, { eq: eqOpt() }) };
    var R = LAST.r;
    box.append(h('div', { class: 'labsum', text: R.total.toLocaleString('ar-EG') + ' كلمة · ' + (R.script === 'ar' ? 'بالنطق العربي' : 'بالنطق اللاتيني') + (EQS.on ? ' · مع توحيد الحروف' : '') + ' · ' + R.ms + ' ms' }));
    box.append(h('div', { class: 'labtabs' },
      [['words', 'الكلمات'], ['signs', 'العلامات']].map(function (x) {
        return h('button', { class: VIEW === x[0] ? 'on' : '', text: x[1], onclick: function () { VIEW = x[0]; SUB = null; results(); } });
      })));
    box.append(h('button', { class: 'labsave', text: '☆ حفظ هذا البحث في مجموعة', onclick: function () { pickColl({ k: 'q', q: QV.trim(), eq: EQS.on ? EQS.txt : '' }); } }));
    if (VIEW === 'signs') { signsView(box, R); return; }
    if (!R.total) { box.append(h('div', { class: 'empty', text: 'لا توجد كلمة تحمل هذا اللفظ.' })); return; }
    if (!R.groups.exact.length) {
      var cv = R.groups.variant.filter(function (x) { return x.why === 'طريقة كتابة الحروف'; });
      var cand = cv.length && cv.find(function (x) { return (R.script === 'ar' ? arConv(x.key) : latConv(x.key)) === (R.script === 'ar' ? arConv(R.q) : latConv(R.q)); });
      if (cand) box.append(h('button', { class: 'labhint', onclick: function () { setQ(cand.key); } },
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
        var n = Math.min(arr.length, SHOW[id] || STEP);
        for (var i = 0; i < n; i++) sec.append(row(arr[i], id));
        if (arr.length > n) sec.append(h('button', { class: 'more', text: 'عرض المزيد (' + (arr.length - n).toLocaleString('ar-EG') + ')', onclick: function () { SHOW[id] = n + STEP * 2; results(); } }));
      }
      box.append(sec);
    });
  }

  /* ----- signs view ----- */
  function signChip(code, extra, onclick) {
    var hd = H(), h = hd.h, gl = glyph(code);
    return h('button', { class: 'labsign', onclick: onclick },
      h('div', { class: 'labsg' }, hd.signEl(code, gl, 64, 46)),
      h('div', { class: 'labsc2', text: code }), extra ? h('div', { class: 'labsx', text: extra }) : null);
  }
  function codeRun(codes, onclick, extra) {
    var hd = H(), h = hd.h, gl = codes.split('-').map(function (c) { return glyph(c) || ''; }).join('');
    return h('button', { class: 'labrun', onclick: onclick },
      h('div', { class: 'labsg labsgr' }, codes.split('-').map(function (c) { return hd.signEl(c, glyph(c), 36, 34); })),
      h('div', { class: 'labsc2', text: codes }), extra ? h('div', { class: 'labsx', text: extra }) : null);
  }
  // Gardiner code → Unicode sign: the app's map first, then the code point given in the JSesh list
  function glyph(c) {
    var g = H().glyphOf(c); if (g) return g;
    var u = JS && JS.c && JS.c[c] && JS.c[c].u; if (u) try { return String.fromCodePoint(parseInt(u, 16)); } catch (e) { }
    return '';
  }
  function card(title, desc, body) {
    var h = H().h;
    return h('section', { class: 'labg on' }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: title })), desc ? h('div', { class: 'labgd', text: desc }) : null, body);
  }
  function signsView(box, R) {
    var hd = H(), h = hd.h;
    if (!JS) { box.append(h('div', { class: 'empty', text: 'جاري تحميل قائمة العلامات…' })); loadJS().then(function () { results(); }); return; }
    if (!SGX || SGN !== hd.version()) { box.append(h('div', { class: 'empty', text: 'جاري فهرسة العلامات في كل الكلمات… لحظة' })); setTimeout(function () { ensureSigns(); results(); }, 30); return; }
    if (SUB) { subView(box); return; }
    var sx = SGX.forSound(R.q, R.script, eqOpt());
    // 1. signs carrying the sound value
    var w1 = h('div', { class: 'labsigns' });
    var byC = {}, order = [];   // one tile per sign; its values and sources joined
    sx.exact.forEach(function (x) { var e = byC[x.code]; if (!e) { e = byC[x.code] = { v: [], src: [] }; order.push(x.code); } if (e.v.indexOf(x.v) === -1) e.v.push(x.v); if (e.src.indexOf(x.src) === -1) e.src.push(x.src); });
    order.forEach(function (c) { var e = byC[c]; w1.append(signChip(c, e.v.join('، ') + ' · ' + e.src.join(' + ') + ' · ' + cnt(c), function () { openSign(c); })); });
    box.append(card('علامات تحمل هذا الصوت', 'القيمة الصوتية كما في المصدر (قائمة JSesh أو جدول كتابك) — بلا أي قيمة مستنتجة', sx.exact.length ? w1 : h('div', { class: 'labnone', text: 'لا توجد علامة قيمتها هذا اللفظ بالضبط' })));
    // 2. signs sharing part of the value
    var pc = {}, porder = [];
    sx.part.forEach(function (x) { if (byC[x.code]) return; var e = pc[x.code]; if (!e) { e = pc[x.code] = { v: [], how: x.how, len: 0 }; porder.push(x.code); } if (e.v.indexOf(x.v) === -1) e.v.push(x.v); e.len = Math.max(e.len, x.v.length); });
    // longer shared value first, then the signs used in more words
    porder.sort(function (a, b) { return (pc[b].len - pc[a].len) || ((SGX.byCode.get(b) || []).length - (SGX.byCode.get(a) || []).length) || (a < b ? -1 : 1); });
    var w2 = h('div', { class: 'labsigns' }), np = Math.min(porder.length, SHOW.part || 30);
    porder.slice(0, np).forEach(function (c) { var e = pc[c]; w2.append(signChip(c, e.v.join('، ') + ' · ' + cnt(c), function () { openSign(c); })); });
    var b2 = h('div', null, w2);
    if (porder.length > np) b2.append(h('button', { class: 'more', text: 'عرض المزيد (' + (porder.length - np) + ')', onclick: function () { SHOW.part = np + 60; results(); } }));
    box.append(card('علامات تشترك في جزء من الصوت', 'قيمتها جزء من اللفظ، أو تبدأ به (الأطول قيمةً والأكثر استعمالًا أولًا)', porder.length ? b2 : h('div', { class: 'labnone', text: 'لا شيء' })));
    // 3-5. statistics over the words whose pronunciation carries the sound (exact, start, end, contains — no approximate groups)
    var recs = []; ['exact', 'start', 'end', 'contains'].forEach(function (g) { R.groups[g].forEach(function (x) { recs.push(x.r); }); });
    if (!recs.length) { box.append(h('div', { class: 'labnone', text: 'لا توجد كلمات تحمل اللفظ نفسه لحساب العلامات المشتركة.' })); return; }
    var st = signStats(recs), withC = recs.filter(function (r) { return codesOf(r).length; }).length;
    var w3 = h('div', { class: 'labsigns' });
    st.signs.forEach(function (x) { w3.append(signChip(x[0], x[1] + ' كلمة', function () { openSet(x[0], recs, 'كلمات النتيجة التي فيها ' + x[0]); })); });
    box.append(card('أكثر العلامات في كلمات هذا اللفظ', 'من ' + withC.toLocaleString('ar-EG') + ' كلمة لها أكواد Gardiner (تطابق كامل/تبدأ/تنتهي/تحتوي فقط)', w3));
    var w4 = h('div', { class: 'labruns' });
    st.triples.concat(st.pairs).forEach(function (x) { w4.append(codeRun(x[0], function () { openSet(x[0], recs, 'كلمات النتيجة التي فيها ' + x[0]); }, x[1] + ' كلمة')); });
    box.append(card('مجموعات علامات متكررة', 'علامتان أو ثلاث متتالية تتكرر في كلمتين أو أكثر', st.pairs.length ? w4 : h('div', { class: 'labnone', text: 'لا توجد مجموعة متكررة' })));
    var ex = []; R.groups.exact.forEach(function (x) { ex.push(x.r); });
    if (ex.length) {
      var sp = signStats(ex).spellings, w5 = h('div', { class: 'labruns' });
      sp.slice(0, 40).forEach(function (x) { w5.append(codeRun(x.codes, function () { openSet(x.codes, ex, 'كلمات بالكتابة ' + x.codes, true); }, x.n + ' مدخل')); });
      box.append(card('كتابات مختلفة لنفس النطق', 'الكتابات الهيروغليفية المختلفة بين كلمات «التطابق الكامل» (' + sp.length + ')', w5));
    }
  }
  function cnt(code) { var a = SGX && SGX.byCode.get(code); return (a ? a.length : 0).toLocaleString('ar-EG') + ' كلمة'; }
  function openSign(code) { SUB = { title: 'كل كلمات القاموس التي فيها العلامة ' + code, code: code, list: (SGX.byCode.get(code) || []).slice() }; SHOW.sub = 0; results(); }
  function openSet(codes, recs, title, whole) {
    var cs = codes.split('-');
    var list = recs.filter(function (r) {
      var k = '-' + codesOf(r).join('-') + '-';
      return whole ? k === '-' + codes + '-' : k.indexOf('-' + cs.join('-') + '-') !== -1;
    });
    SUB = { title: title, code: codes, list: list }; SHOW.sub = 0; results();
  }
  function subView(box) {
    var hd = H(), h = hd.h, L = SUB.list;
    box.append(h('button', { class: 'labback', text: '‹ رجوع إلى العلامات', onclick: function () { SUB = null; results(); } }));
    var n = Math.min(L.length, SHOW.sub || STEP * 2);
    var sec = h('section', { class: 'labg on' }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: SUB.title }), h('span', { class: 'labgn', text: L.length.toLocaleString('ar-EG') })));
    for (var i = 0; i < n; i++) sec.append(row({ r: L[i] }, 'sub'));
    if (L.length > n) sec.append(h('button', { class: 'more', text: 'عرض المزيد (' + (L.length - n).toLocaleString('ar-EG') + ')', onclick: function () { SHOW.sub = n + STEP * 4; results(); } }));
    box.append(sec);
  }

  function row(x, gid, extra) {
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
    if (gid === 'sub' && r.g) meta.push(h('span', { class: 'labcode', text: r.g }));
    (extra || []).forEach(function (m) { if (m) meta.push(m); });
    var main = h('button', { class: 'labmain', onclick: function () { hd.openDetail(r.i); } },
      hi, h('div', { class: 'labtx' }, pr,
        h('div', { class: 'labmn' + (hd.isMT(r) ? ' mtr' : ''), text: ar || r.e || '' }),
        meta.length ? h('div', { class: 'labmeta' }, meta) : null));
    var acts = h('div', { class: 'labacts' },
      h('button', { class: 'labact', title: 'علاقات الكلمة', 'aria-label': 'علاقات الكلمة', text: '🔗', onclick: function () { openRel(r.i); } }),
      h('button', { class: 'labact', title: 'أضف إلى مجموعة دراسية', 'aria-label': 'أضف إلى مجموعة دراسية', text: inAnyColl(r.i) ? '★' : '☆', onclick: function () { pickColl({ k: 'w', i: r.i }); } }));
    return h('div', { class: 'labrow' }, main, acts);
  }

  /* ---------- phase 3: relations between words ----------
     Seven independent kinds; none is taken as proof of another, and none is stored as a fact:
       1 same pronunciation            2 close pronunciation (variant / near, scored)
       3 shared sign (rarer signs weigh more)   4 shared run of 2+ consecutive signs   5 identical sign sequence
       6 documented in the source (rel.json: root, see also, part of / contains) — the only kind that comes from a source
       7 meaning (shared words in the source meaning) — machine suggestion, unconfirmed until you review it
     Your review (confirm / reject) is stored in your own data (S.lr), never in the dictionary. */
  var RTYPES = [
    ['ph', 'تطابق صوتي', 'نفس النطق بالضبط', 'آلي'],
    ['pn', 'تشابه صوتي', 'نطق قريب أو مختلف في طريقة النقل', 'آلي'],
    ['sg', 'اشتراك في علامة', 'تشترك في علامة أو أكثر (العلامات النادرة أهم)', 'آلي'],
    ['sr', 'اشتراك في مجموعة علامات', 'علامتان أو أكثر متتالية بنفس الترتيب', 'آلي'],
    ['st', 'نفس البنية الكتابية', 'نفس تسلسل أكواد Gardiner كاملًا', 'آلي'],
    ['rt', 'علاقة موثقة في المصدر', 'جذر، انظر أيضًا، جزء من / يحتوي — من بيانات TLA', 'المصدر'],
    ['sm', 'علاقة دلالية', 'تشترك في كلمات المعنى — اقتراح آلي غير مؤكد', 'آلي']
  ];
  var RON = { ph: 1, pn: 1, sg: 1, sr: 1, st: 1, rt: 1, sm: 1 }, SHOWREJ = false, RVIEW = null, MIX = null, MIXN = -1;
  try { var ro = JSON.parse(localStorage.getItem('hdlab.rtypes') || 'null'); if (ro) RON = Object.assign(RON, ro); } catch (e) { }
  var REL_N = 25;
  function rkey(t, a, b) { return t + '|' + [String(a), String(b)].sort().join('|'); }
  function review(t, a, b) { var S = H().state(); return (S.lr || {})[rkey(t, a, b)] || null; }
  function setReview(t, a, b, v) {
    var hd = H(), S = hd.state(); S.lr = S.lr || {};
    var k = rkey(t, a, b), cur = S.lr[k];
    if (cur && cur.s === v) delete S.lr[k]; else S.lr[k] = { s: v, t: Date.now() };
    hd.save();
  }
  var STOP = {}; 'the a an of to in on for and or with by from as at be is are was this that his her its their god gods king one who which into upon out up down not no'.split(' ').forEach(function (w) { STOP[w] = 1; });
  function mtoks(r) { var hd = H(); return hd.meanOf(r).split(' ').filter(function (w) { return w.length >= 3 && !STOP[w] && !/^\d+$/.test(w); }); }
  function meanIndex() {
    var hd = H();
    if (MIX && MIXN === hd.version()) return MIX;
    var inv = new Map();
    hd.all().forEach(function (r) { var seen = {}; mtoks(r).forEach(function (w) { if (seen[w]) return; seen[w] = 1; var a = inv.get(w); if (!a) { a = []; inv.set(w, a); } a.push(r); }); });
    MIX = inv; MIXN = hd.version(); return MIX;
  }
  function keyMap(arr) { if (!arr._m) { arr._m = new Map(); arr.forEach(function (e) { arr._m.set(e.k, e); }); } return arr._m; }

  function relationsOf(r) {
    var hd = H(), out = {}, self = r.i; RTYPES.forEach(function (t) { out[t[0]] = []; });
    function add(t, x, info) { if (!x || x.i === self) return; if (out[t].some(function (y) { return y.r === x; })) return; out[t].push({ r: x, info: info || '' }); }
    var ix = ensureIndex();
    // 1 + 2: pronunciation
    var ka = arExact(r._xa), kl = latExact(r._pl);
    [[ka, ix.ar], [kl, ix.lat]].forEach(function (p) { if (!p[0]) return; var e = keyMap(p[1]).get(p[0]); if (e) e.rs.forEach(function (x) { add('ph', x, p[0]); }); });
    var qk = ka || kl;
    if (qk) {
      var R = ix.query(qk);
      R.groups.variant.slice(0, 200).forEach(function (x) { add('pn', x.r, x.why); });
      R.groups.near.slice(0, 200).forEach(function (x) { add('pn', x.r, x.score + '٪'); });
    }
    // 3-5: signs
    var cs = codesOf(r);
    if (cs.length && SGX) {
      var full = cs.join('-'), score = new Map(), shared = new Map(), N = hd.all().length;
      var uniq = cs.filter(function (c, i) { return cs.indexOf(c) === i; });
      uniq.forEach(function (c) {
        var L = SGX.byCode.get(c) || []; if (!L.length || L.length > 6000) return;
        var w = Math.log(N / L.length);
        L.forEach(function (x) { if (x === r) return; score.set(x, (score.get(x) || 0) + w); var a = shared.get(x); if (!a) { a = []; shared.set(x, a); } a.push(c); });
      });
      Array.from(score.entries()).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 120).forEach(function (e) { add('sg', e[0], shared.get(e[0]).join(' ')); });
      if (cs.length >= 2) {
        var runs = []; for (var n = Math.min(cs.length, 4); n >= 2; n--) for (var i = 0; i + n <= cs.length; i++) runs.push(cs.slice(i, i + n).join('-'));
        var rare = uniq.slice().sort(function (a, b) { return (SGX.byCode.get(a) || []).length - (SGX.byCode.get(b) || []).length; })[0];
        (SGX.byCode.get(rare) || []).forEach(function (x) {
          if (x === r) return;
          var k = '-' + codesOf(x).join('-') + '-';
          if (k === '-' + full + '-') { add('st', x, full); return; }
          for (var q = 0; q < runs.length; q++) if (k.indexOf('-' + runs[q] + '-') !== -1) { add('sr', x, runs[q]); return; }
        });
        // runs that avoid the rarest sign
        runs.forEach(function (run) {
          if (run.split('-').indexOf(rare) !== -1) return;
          var c0 = run.split('-').sort(function (a, b) { return (SGX.byCode.get(a) || []).length - (SGX.byCode.get(b) || []).length; })[0];
          var L = SGX.byCode.get(c0) || []; if (L.length > 6000) return;
          L.forEach(function (x) { if (x === r || out.sr.length > 400) return; var k = '-' + codesOf(x).join('-') + '-'; if (k !== '-' + full + '-' && k.indexOf('-' + run + '-') !== -1) add('sr', x, run); });
        });
        out.sr.sort(function (a, b) { return b.info.length - a.info.length; });
      } else {
        (SGX.byCode.get(cs[0]) || []).forEach(function (x) { if (x !== r && codesOf(x).join('-') === full) add('st', x, full); });
      }
    }
    // 6: documented in the source
    var RL = hd.rel();
    if (RL) {
      (RL.rootsOf.get(r.i) || []).forEach(function (id) { add('rt', hd.byId(id), 'جذرها (rootOf)'); });
      (RL.kids.get(r.i) || []).forEach(function (id) { add('rt', hd.byId(id), 'مشتقة منها'); });
      (RL.seeOut.get(r.i) || []).forEach(function (id) { add('rt', hd.byId(id), 'انظر أيضًا'); });
      (RL.seeIn.get(r.i) || []).forEach(function (id) { add('rt', hd.byId(id), 'تُحيل إليها'); });
      (RL.partUp.get(r.i) || []).forEach(function (id) { add('rt', hd.byId(id), 'جزء من'); });
      (RL.partDown.get(r.i) || []).forEach(function (id) { add('rt', hd.byId(id), 'تحتوي على'); });
    }
    // 7: meaning
    var tk = mtoks(r);
    if (tk.length) {
      var inv = meanIndex(), sc = new Map(), mine = hd.meanOf(r), set = {}; tk.forEach(function (w) { set[w] = 1; });
      Object.keys(set).forEach(function (w) { var L = inv.get(w) || []; if (L.length > 3000) return; L.forEach(function (x) { if (x !== r) sc.set(x, (sc.get(x) || 0) + 1); }); });
      var nT = Object.keys(set).length;
      Array.from(sc.entries()).map(function (e) {
        var x = e[0], same = hd.meanOf(x) === mine, other = {}; mtoks(x).forEach(function (w) { other[w] = 1; });
        var jac = e[1] / (nT + Object.keys(other).length - e[1]);
        return [x, same ? 1 : jac, same];
      }).filter(function (e) { return e[1] >= 0.5; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 150)
        .forEach(function (e) { add('sm', e[0], e[2] ? 'نفس المعنى في المصدر' : 'تشابه المعنى ' + Math.round(e[1] * 100) + '٪'); });
    }
    return out;
  }

  function openRel(id) { RVIEW = { id: id, show: {} }; SUB = null; VIEW = 'rel'; results(); var b = el(); if (b) b.scrollTop = 0; }
  function relView(box) {
    var hd = H(), h = hd.h, r = hd.byId(RVIEW.id);
    if (!r) { RVIEW = null; VIEW = 'words'; results(); return; }
    if (!JS || !SGX || SGN !== hd.version()) { box.append(h('div', { class: 'empty', text: 'جاري تجهيز العلامات… لحظة' })); loadJS().then(function () { ensureSigns(); results(); }); return; }
    if (!RVIEW.data) { box.append(h('div', { class: 'empty', text: 'جاري حساب العلاقات… لحظة' })); setTimeout(function () { RVIEW.data = relationsOf(r); results(); }, 30); return; }
    box.append(h('button', { class: 'labback', text: '‹ رجوع إلى النتائج', onclick: function () { RVIEW = null; VIEW = 'words'; results(); } }));
    box.append(h('div', { class: 'labfocus' }, row({ r: r }, 'focus')));
    var chips = h('div', { class: 'labchips' });
    RTYPES.forEach(function (t) { chips.append(h('button', { class: RON[t[0]] ? 'on' : '', text: t[1] + ' (' + RVIEW.data[t[0]].length + ')', onclick: function () { RON[t[0]] = RON[t[0]] ? 0 : 1; try { localStorage.setItem('hdlab.rtypes', JSON.stringify(RON)); } catch (e) { } results(); } })); });
    chips.append(h('button', { class: SHOWREJ ? 'on' : '', text: 'إظهار المرفوضة', onclick: function () { SHOWREJ = !SHOWREJ; results(); } }));
    box.append(chips);
    box.append(h('div', { class: 'labnote', text: 'كل نوع مستقل عن الآخر. الاشتراك في صوت أو علامة ليس دليلًا على جذر واحد؛ الجذر يظهر فقط إذا كان موثقًا في المصدر.' }));
    box.append(h('div', { class: 'labtabs' }, [['list', 'قائمة'], ['map', '🗺 خريطة']].map(function (x) {
      return h('button', { class: MAPMODE === x[0] ? 'on' : '', text: x[1], onclick: function () { MAPMODE = x[0]; results(); } });
    })));
    if (MAPMODE === 'map') { mapView(box, r); return; }
    RTYPES.forEach(function (t) {
      if (!RON[t[0]]) return;
      var all = RVIEW.data[t[0]];
      var list = all.map(function (x) { return { x: x, rv: review(t[0], r.i, x.r.i) }; })
        .filter(function (y) { return SHOWREJ || !(y.rv && y.rv.s === 'r'); });
      list.sort(function (a, b) { return ((b.rv && b.rv.s === 'c') ? 1 : 0) - ((a.rv && a.rv.s === 'c') ? 1 : 0); });
      var sec = h('section', { class: 'labg on labr-' + t[0] }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: t[1] }), h('span', { class: 'labsrc' + (t[3] === 'المصدر' ? ' src' : ''), text: t[3] }), h('span', { class: 'labgn', text: list.length.toLocaleString('ar-EG') })),
        h('div', { class: 'labgd', text: t[2] }));
      if (!list.length) sec.append(h('div', { class: 'labnone', text: all.length ? 'كلها مرفوضة' : 'لا شيء' }));
      var n = Math.min(list.length, RVIEW.show[t[0]] || REL_N);
      list.slice(0, n).forEach(function (y) {
        var x = y.x, st = y.rv && y.rv.s;
        var badge = st === 'c' ? h('span', { class: 'labok', text: '✓ مؤكدة' }) : st === 'r' ? h('span', { class: 'labno', text: '✗ مرفوضة' }) : null;
        var rv = h('div', { class: 'labrv' },
          h('button', { class: 'labrvb' + (st === 'c' ? ' on ok' : ''), text: '✓ تأكيد', onclick: function () { setReview(t[0], r.i, x.r.i, 'c'); results(); } }),
          h('button', { class: 'labrvb' + (st === 'r' ? ' on no' : ''), text: '✗ رفض', onclick: function () { setReview(t[0], r.i, x.r.i, 'r'); results(); } }));
        var rw = row({ r: x.r }, 'rel', [x.info ? h('span', { class: 'labinfo', text: x.info }) : null, badge]);
        sec.append(h('div', { class: 'labrel' + (st ? ' st-' + st : '') }, rw, rv));
      });
      if (list.length > n) sec.append(h('button', { class: 'more', text: 'عرض المزيد (' + (list.length - n).toLocaleString('ar-EG') + ')', onclick: function () { RVIEW.show[t[0]] = n + REL_N * 2; results(); } }));
      box.append(sec);
    });
  }

  /* ---------- phase 4: relations map ----------
     The searched word in the centre; related words around it, one sector per relation kind; the focus word's signs as
     their own nodes, linking it to the words that share them. Drag to move, pinch / wheel / ± to zoom, tap a node for its card
     (open the word, or make it the new centre without leaving the lab). Rejected relations are left out; confirmed ones
     are drawn thicker. Hidden kinds follow the same switches as the list. */
  var RCOL = { ph: '#15803d', pn: '#7c3aed', sg: '#b45309', sr: '#c2410c', st: '#0f766e', rt: '#1d4ed8', sm: '#be123c' };
  var MAPN = 8, MAPMODE = 'list', MV = { x: 0, y: 0, k: 1 };
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, at) { var e = document.createElementNS(SVGNS, tag); Object.keys(at || {}).forEach(function (k) { e.setAttribute(k, at[k]); }); return e; }
  function shortLbl(r) { var t = r._pa || r._pl || r.t || r.g || '—'; t = String(t).replace(/[ً-ْ]/g, ''); return t.length > 14 ? t.slice(0, 13) + '…' : t; }
  function mapView(box, r) {
    var hd = H(), h = hd.h, D = RVIEW.data;
    var nodes = [{ id: 'c', r: r, x: 0, y: 0, kind: 'c' }], edges = [], byR = new Map(); byR.set(r, nodes[0]);
    var types = RTYPES.filter(function (t) { return RON[t[0]] && D[t[0]].length; });
    // signs of the focus word as nodes (inner ring), only when «اشتراك في علامة» is shown
    var cs = codesOf(r).filter(function (c, i, a) { return a.indexOf(c) === i; });
    var signNodes = {};
    if (RON.sg && cs.length) cs.slice(0, 8).forEach(function (c, i, a) {
      var ang = -Math.PI / 2 + (i + 0.5) * (2 * Math.PI / a.length);
      var n = { id: 's' + c, code: c, x: 125 * Math.cos(ang), y: 125 * Math.sin(ang), kind: 's' };
      nodes.push(n); signNodes[c] = n; edges.push({ a: nodes[0], b: n, t: 'sg', w: 1.2 });
    });
    var sector = types.length ? 2 * Math.PI / types.length : 0;
    types.forEach(function (t, ti) {
      var list = D[t[0]].map(function (x) { return { x: x, rv: review(t[0], r.i, x.r.i) }; })
        .filter(function (y) { return !(y.rv && y.rv.s === 'r'); })
        .sort(function (a, b) { return ((b.rv && b.rv.s === 'c') ? 1 : 0) - ((a.rv && a.rv.s === 'c') ? 1 : 0); })
        .slice(0, MAPN);
      list.forEach(function (y, k) {
        var x = y.x, n = byR.get(x.r);
        if (!n) {
          var ang = -Math.PI / 2 + ti * sector + (k + 0.5) * (sector / list.length);
          var rad = 270 + (k % 2) * 80;
          n = { id: 'w' + x.r.i, r: x.r, x: rad * Math.cos(ang), y: rad * Math.sin(ang), kind: 'w', t: t[0] };
          nodes.push(n); byR.set(x.r, n);
        }
        var conf = y.rv && y.rv.s === 'c';
        if (t[0] === 'sg' && Object.keys(signNodes).length) {
          String(x.info).split(' ').forEach(function (c) { if (signNodes[c]) edges.push({ a: signNodes[c], b: n, t: 'sg', w: conf ? 3 : 1.2, info: c }); });
        } else edges.push({ a: nodes[0], b: n, t: t[0], w: conf ? 3.5 : 1.4, info: x.info });
      });
    });
    var wrap = h('div', { class: 'labmap' });
    var svg = svgEl('svg', { viewBox: '-430 -430 860 860', class: 'labsvg' });
    var g = svgEl('g'); svg.appendChild(g);
    function apply() { g.setAttribute('transform', 'translate(' + MV.x + ' ' + MV.y + ') scale(' + MV.k + ')'); }
    edges.forEach(function (e) { g.appendChild(svgEl('line', { x1: e.a.x, y1: e.a.y, x2: e.b.x, y2: e.b.y, stroke: RCOL[e.t], 'stroke-width': e.w, 'stroke-opacity': .7 })); });
    nodes.forEach(function (n) {
      var ng = svgEl('g', { class: 'mn mn-' + n.kind, 'data-id': n.id, transform: 'translate(' + n.x + ' ' + n.y + ')' });
      if (n.kind === 'c') {
        ng.appendChild(svgEl('circle', { r: 58, fill: 'var(--tab)', stroke: 'var(--gold,#d4a017)', 'stroke-width': 4 }));
        var t1 = svgEl('text', { y: -4, 'text-anchor': 'middle', class: 'mtc' }); t1.textContent = shortLbl(n.r); ng.appendChild(t1);
        var t2 = svgEl('text', { y: 22, 'text-anchor': 'middle', class: 'mtc2' }); t2.textContent = (n.r._pl || '').slice(0, 14); ng.appendChild(t2);
      } else if (n.kind === 's') {
        ng.appendChild(svgEl('rect', { x: -34, y: -24, width: 68, height: 48, rx: 12, fill: '#fff7e6', stroke: RCOL.sg, 'stroke-width': 2 }));
        var ts = svgEl('text', { y: 7, 'text-anchor': 'middle', class: 'mts' }); ts.textContent = n.code; ng.appendChild(ts);
      } else {
        ng.appendChild(svgEl('circle', { r: 40, fill: '#fffaf0', stroke: RCOL[n.t], 'stroke-width': 2.5 }));
        var tw = svgEl('text', { y: 5, 'text-anchor': 'middle', class: 'mtw' }); tw.textContent = shortLbl(n.r); ng.appendChild(tw);
      }
      g.appendChild(ng);
    });
    apply();
    // pan / pinch / wheel
    var P = new Map(), start = null, moved = 0;
    function pt(e) { var b = svg.getBoundingClientRect(), s = 860 / Math.min(b.width, b.height); return { x: (e.clientX - b.left - b.width / 2) * s, y: (e.clientY - b.top - b.height / 2) * s }; }
    var downNode = null;
    svg.addEventListener('pointerdown', function (e) { downNode = e.target.closest ? e.target.closest('.mn') : null; try { svg.setPointerCapture(e.pointerId); } catch (x) { } P.set(e.pointerId, pt(e)); moved = 0; start = { v: Object.assign({}, MV), p: Array.from(P.values()).map(function (q) { return Object.assign({}, q); }) }; });
    svg.addEventListener('pointermove', function (e) {
      if (!P.has(e.pointerId)) return; P.set(e.pointerId, pt(e));
      var ps = Array.from(P.values());
      if (ps.length === 1 && start.p.length === 1) { MV.x = start.v.x + ps[0].x - start.p[0].x; MV.y = start.v.y + ps[0].y - start.p[0].y; moved += 1; }
      else if (ps.length >= 2 && start.p.length >= 2) {
        var d0 = Math.hypot(start.p[0].x - start.p[1].x, start.p[0].y - start.p[1].y) || 1, d1 = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
        var k = Math.max(0.3, Math.min(4, start.v.k * d1 / d0)), mx = (start.p[0].x + start.p[1].x) / 2, my = (start.p[0].y + start.p[1].y) / 2;
        MV.k = k; MV.x = mx - (mx - start.v.x) * k / start.v.k; MV.y = my - (my - start.v.y) * k / start.v.k; moved += 5;
      }
      apply();
    });
    function up(e) {
      var wasTap = P.size === 1 && moved < 4;
      P.delete(e.pointerId); start = { v: Object.assign({}, MV), p: Array.from(P.values()).map(function (q) { return Object.assign({}, q); }) };
      if (wasTap && downNode) nodeCard(downNode.getAttribute('data-id'));   // the target at pointerup is the svg (pointer capture)
    }
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', function (e) { P.delete(e.pointerId); });
    svg.addEventListener('wheel', function (e) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    function zoom(f) { MV.k = Math.max(0.3, Math.min(4, MV.k * f)); MV.x *= f; MV.y *= f; apply(); }
    var card = h('div', { class: 'labmcard' });
    function nodeCard(id) {
      var n = nodes.find(function (x) { return x.id === id; }); if (!n) return;
      card.textContent = '';
      if (n.kind === 's') {
        card.append(h('div', { class: 'labmct' }, hd.signEl(n.code, glyph(n.code), 56, 44), h('b', { text: n.code + ' — ' + cnt(n.code) })),
          h('div', { class: 'row' }, h('button', { class: 'btn', text: 'كل كلماتها', onclick: function () { RVIEW = null; VIEW = 'signs'; openSign(n.code); } })));
        return;
      }
      var x = n.r, rels = edges.filter(function (e) { return e.b === n; }).map(function (e) { var tt = RTYPES.find(function (t) { return t[0] === e.t; }); return (tt ? tt[1] : '') + (e.info ? ' (' + e.info + ')' : ''); });
      card.append(row({ r: x }, 'map'));
      if (rels.length) card.append(h('div', { class: 'labmrel', text: rels.join(' · ') }));
      if (n.kind === 'w') card.append(h('div', { class: 'row' }, h('button', { class: 'btn pri', text: 'اجعلها المركز', onclick: function () { MV = { x: 0, y: 0, k: 1 }; openRel(x.i); MAPMODE = 'map'; results(); } })));
    }
    var legend = h('div', { class: 'lableg' }, types.map(function (t) { return h('span', null, h('i', { style: 'background:' + RCOL[t[0]] }), t[1]); }));
    var ctr = h('div', { class: 'labmctl' },
      h('button', { text: '＋', 'aria-label': 'تكبير', onclick: function () { zoom(1.25); } }),
      h('button', { text: '－', 'aria-label': 'تصغير', onclick: function () { zoom(0.8); } }),
      h('button', { text: '⟲', 'aria-label': 'إعادة', onclick: function () { MV = { x: 0, y: 0, k: 1 }; apply(); } }),
      h('span', { class: 'labmn' }, 'لكل نوع ', h('button', { text: '−', onclick: function () { MAPN = Math.max(3, MAPN - 2); results(); } }), h('b', { text: String(MAPN) }), h('button', { text: '+', onclick: function () { MAPN = Math.min(20, MAPN + 2); results(); } })));
    wrap.append(svg, ctr);
    box.append(wrap, legend, card);
    nodeCard('c');
  }


  /* ---------- phase 5: pattern discovery over the whole dictionary ----------
     Everything here is a preliminary machine finding (counts over the stored data), never a linguistic fact.
       segments  : most frequent letter sequences (2 and 3 letters) in the Arabic readings, counted in words
       signs     : signs used in the most words           runs : most frequent runs of 2 and 3 consecutive signs
       skeletons : groups of different pronunciations that share one consonant skeleton (vowel letters / conventions aside)
       leads     : pairs worth reviewing — (a) same pronunciation, a shared run of signs, close but not identical meaning,
                   different spelling, no relation recorded in the source and not reviewed by you;
                   (b) same pronunciation and same sign sequence but meanings with no word in common */
  var PAT = null, PATN = -1, PATBUSY = false;
  function topN(m, n) { return Array.from(m.entries()).sort(function (a, b) { return b[1] - a[1]; }).slice(0, n); }
  function buildPatterns(done) {
    var hd = H(), ix = ensureIndex(); PATBUSY = true;
    var P = {}, steps = [];
    steps.push(function () {   // segments
      var c2 = new Map(), c3 = new Map();
      ix.ar.forEach(function (e) {
        var k = e.k, n = e.rs.length, s2 = {}, s3 = {}, i;
        for (i = 0; i + 2 <= k.length; i++) { var a = k.substr(i, 2); if (!s2[a]) { s2[a] = 1; c2.set(a, (c2.get(a) || 0) + n); } }
        for (i = 0; i + 3 <= k.length; i++) { var b = k.substr(i, 3); if (!s3[b]) { s3[b] = 1; c3.set(b, (c3.get(b) || 0) + n); } }
      });
      P.seg2 = topN(c2, 30); P.seg3 = topN(c3, 30);
    });
    steps.push(function () {   // signs and runs
      P.signs = Array.from(SGX.byCode.entries()).map(function (e) { return [e[0], e[1].length]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 30);
      var two = new Map(), three = new Map();
      hd.all().forEach(function (r) {
        var cs = codesOf(r), s2 = {}, s3 = {};
        for (var i = 0; i + 1 < cs.length; i++) {
          var a = cs[i] + '-' + cs[i + 1]; if (!s2[a]) { s2[a] = 1; two.set(a, (two.get(a) || 0) + 1); }
          if (i + 2 < cs.length) { var b = a + '-' + cs[i + 2]; if (!s3[b]) { s3[b] = 1; three.set(b, (three.get(b) || 0) + 1); } }
        }
      });
      P.pairs = topN(two, 30); P.triples = topN(three, 30);
    });
    steps.push(function () {   // shared skeletons
      var by = new Map();
      ix.ar.forEach(function (e) { if (e.w.length < 2) return; var a = by.get(e.w); if (!a) { a = []; by.set(e.w, a); } a.push(e); });
      P.skel = Array.from(by.entries()).filter(function (x) { return x[1].length >= 3; })
        .map(function (x) { return { w: x[0], keys: x[1].map(function (e) { return e.k; }).sort(), n: x[1].reduce(function (s, e) { return s + e.rs.length; }, 0) }; })
        .sort(function (a, b) { return b.keys.length - a.keys.length || b.n - a.n; }).slice(0, 40);
    });
    steps.push(function () {   // leads
      var RL = hd.rel(), leadA = [], leadB = [], lr = hd.state().lr || {};
      function related(a, b) {
        if (!RL) return false;
        return ['rootsOf', 'kids', 'seeOut', 'seeIn', 'partUp', 'partDown'].some(function (m) { var L = RL[m].get(a.i); return L && L.indexOf(b.i) !== -1; });
      }
      ix.ar.forEach(function (e) {
        var rs = e.rs; if (rs.length < 2 || rs.length > 30 || e.k.length < 2) return;
        var info = [];
        rs.forEach(function (r) { var cs = codesOf(r), m = hd.meanOf(r); if (!cs.length || !m) return; var t = {}; mtoks(r).forEach(function (w) { t[w] = 1; }); info.push({ r: r, cs: cs, k: cs.join('-'), m: m, t: t, tn: Object.keys(t).length }); });
        for (var i = 0; i < info.length; i++) for (var j = i + 1; j < info.length; j++) {
          var a = info[i], b = info[j];
          if (a.m === b.m || !a.tn || !b.tn) continue;
          var n = 0; for (var w in a.t) if (b.t[w]) n++;
          var J = n / (a.tn + b.tn - n);
          if (a.k !== b.k && J >= 0.34) {
            if (leadA.length >= 3000 || lr[rkey('ph', a.r.i, b.r.i)]) continue;
            var run = null, kb = '-' + b.k + '-';
            for (var q = 0; q + 1 < a.cs.length && !run; q++) { var rr = a.cs[q] + '-' + a.cs[q + 1]; if (kb.indexOf('-' + rr + '-') !== -1) run = rr; }
            if (run && !related(a.r, b.r)) leadA.push({ a: a.r, b: b.r, why: 'نفس النطق «' + e.k + '» · علامتان مشتركتان ' + run + ' · تشابه المعنى ' + Math.round(J * 100) + '٪', s: J });
          } else if (a.k === b.k && n === 0) {
            if (leadB.length >= 3000 || lr[rkey('ph', a.r.i, b.r.i)]) continue;
            leadB.push({ a: a.r, b: b.r, why: 'نفس النطق «' + e.k + '» ونفس الكتابة ' + a.k + ' · معنيان لا يشتركان في أي كلمة', s: a.cs.length });
          }
        }
      });
      leadA.sort(function (x, y) { return y.s - x.s; }); leadB.sort(function (x, y) { return y.s - x.s; });
      P.leadA = leadA; P.leadB = leadB;
    });
    var i = 0;
    (function next() {
      if (i < steps.length) { var t0 = Date.now(); try { steps[i++](); } catch (err) { if (root.console) console.log('pattern step failed', i, String(err)); } if (root.__LABDBG) console.log('pattern step', i, Date.now() - t0); setTimeout(next, 0); }
      else { PAT = P; PATN = H().version(); PATBUSY = false; done(); }
    })();
  }
  function chipQ(k, n) { var h = H().h; return h('button', { class: 'labpch', onclick: function () { VIEW = 'words'; setQ(k); } }, h('b', { text: k }), h('span', { text: n.toLocaleString('ar-EG') })); }
  function patView(box) {
    var hd = H(), h = hd.h;
    box.append(h('button', { class: 'labback', text: '‹ رجوع', onclick: function () { VIEW = 'words'; results(); } }));
    if (!JS || !SGX || SGN !== hd.version()) { box.append(h('div', { class: 'empty', text: 'جاري تجهيز العلامات… لحظة' })); loadJS().then(function () { ensureSigns(); results(); }); return; }
    if (!PAT || PATN !== hd.version()) {
      box.append(h('div', { class: 'empty', text: 'جاري تحليل القاموس كله… لحظات' }));
      if (!PATBUSY) setTimeout(function () { buildPatterns(results); }, 30); return;
    }
    box.append(h('div', { class: 'labwarn', text: 'كل ما في هذه الصفحة اكتشافات آلية أولية محسوبة من بيانات القاموس، وليست حقائق لغوية مثبتة. الاشتراك في صوت أو علامة ليس دليلًا على علاقة.' }));
    var c1 = h('div', { class: 'labpchs' }); PAT.seg3.forEach(function (x) { c1.append(chipQ(x[0], x[1])); });
    var c1b = h('div', { class: 'labpchs' }); PAT.seg2.forEach(function (x) { c1b.append(chipQ(x[0], x[1])); });
    box.append(card('المقاطع الصوتية الأكثر تكرارًا', 'ثلاثة أحرف ثم حرفان متتاليان في النطق العربي — الرقم عدد الكلمات. اضغط للبحث بها', h('div', null, c1, h('div', { class: 'labsubt', text: 'مقاطع من حرفين' }), c1b)));
    var w2 = h('div', { class: 'labsigns' }); PAT.signs.forEach(function (x) { w2.append(signChip(x[0], x[1].toLocaleString('ar-EG') + ' كلمة', function () { VIEW = 'signs'; openSign(x[0]); })); });
    box.append(card('العلامات الأكثر اشتراكًا بين الكلمات', 'عدد الكلمات التي تحتوي العلامة', w2));
    var w3 = h('div', { class: 'labruns' });
    PAT.triples.slice(0, 15).concat(PAT.pairs.slice(0, 15)).forEach(function (x) { w3.append(codeRun(x[0], function () { VIEW = 'signs'; openSet(x[0], hd.all(), 'كل الكلمات التي فيها ' + x[0]); }, x[1].toLocaleString('ar-EG') + ' كلمة')); });
    box.append(card('التركيبات الهيروغليفية المتكررة', 'ثلاث علامات ثم علامتان متتاليتان بنفس الترتيب', w3));
    var w4 = h('div', { class: 'labskel' });
    PAT.skel.forEach(function (x) {
      var line = h('div', { class: 'labskl' }, h('b', { text: x.w }), h('span', { class: 'labgn', text: x.keys.length + ' نطقًا · ' + x.n + ' كلمة' }));
      var ks = h('div', { class: 'labpchs' }); x.keys.slice(0, 14).forEach(function (k) { ks.append(h('button', { class: 'labpch', text: k, onclick: function () { VIEW = 'words'; setQ(k); } })); });
      w4.append(h('div', { class: 'labskb' }, line, ks));
    });
    box.append(card('مجموعات تشترك في نمط صوتي واحد', 'نطقات مختلفة لها نفس الحروف الساكنة (بعد إهمال ا و ي وتوحيد طريقة الكتابة)', w4));
    function leads(listKey, title, desc) {
      var arr = PAT[listKey], n = Math.min(arr.length, SHOW[listKey] || 20), w = h('div', null);
      arr.slice(0, n).forEach(function (L) {
        function drop(v) { setReview('ph', L.a.i, L.b.i, v); PAT[listKey] = PAT[listKey].filter(function (z) { return z !== L; }); results(); }
        w.append(h('div', { class: 'lablead' },
          h('div', { class: 'labpair' },
            h('button', { class: 'labpw', text: (L.a._pa || L.a._pl || L.a.t) + ' — ' + String(hd.effAr(L.a) || L.a.e || '').slice(0, 40), onclick: function () { openRel(L.a.i); } }),
            h('span', { class: 'labpt', text: '↔' }),
            h('button', { class: 'labpw', text: (L.b._pa || L.b._pl || L.b.t) + ' — ' + String(hd.effAr(L.b) || L.b.e || '').slice(0, 40), onclick: function () { openRel(L.b.i); } })),
          h('div', { class: 'labmrel', text: L.why }),
          h('div', { class: 'labrv' },
            h('button', { class: 'labrvb', text: '✓ تأكيد', onclick: function () { drop('c'); } }),
            h('button', { class: 'labrvb', text: '✗ رفض', onclick: function () { drop('r'); } }))));
      });
      if (arr.length > n) w.append(h('button', { class: 'more', text: 'عرض المزيد (' + (arr.length - n).toLocaleString('ar-EG') + ')', onclick: function () { SHOW[listKey] = n + 40; results(); } }));
      box.append(card(title + ' (' + (arr.length >= 3000 ? 'أكثر من ' : '') + arr.length.toLocaleString('ar-EG') + ')', desc, arr.length ? w : h('div', { class: 'labnone', text: 'لا شيء' })));
    }
    leads('leadA', 'مؤشرات تستحق المراجعة: كتابات مختلفة محتملة لكلمة واحدة', 'نفس النطق، وعلامتان متتاليتان مشتركتان، ومعنى قريب غير متطابق، وكتابة مختلفة — ولا توجد علاقة مسجلة في المصدر. اقتراح آلي فقط؛ تأكيدك يُحفظ كعلاقة «تطابق صوتي».');
    leads('leadB', 'مؤشرات تستحق المراجعة: كتابة واحدة بمعانٍ مختلفة', 'نفس النطق ونفس تسلسل العلامات، ولا تشترك المعاني في أي كلمة. اقتراح آلي فقط.');
  }

  function colls() { var S = H().state(); S.lc = S.lc || []; return S.lc.filter(function (c) { return !c.del; }); }
  function inAnyColl(id) { return colls().some(function (c) { return c.items.some(function (it) { return it.k === 'w' && it.i === id; }); }); }
  function itemKey(it) { return it.k === 'w' ? 'w:' + it.i : 'q:' + it.q + '|' + (it.eq || ''); }
  function addToColl(c, it) {
    if (!c.items.some(function (x) { return itemKey(x) === itemKey(it); })) { c.items.unshift(Object.assign({ at: Date.now() }, it)); c.u = Date.now(); H().save(); H().toast('أضيفت إلى «' + c.name + '»'); }
    else H().toast('موجودة في «' + c.name + '»');
  }
  function newColl(name) { var c = { id: 'c' + Date.now().toString(36), name: name || 'مجموعة', items: [], u: Date.now() }; H().state().lc.push(c); H().save(); return c; }
  function closePop() { var p = document.getElementById('labpop'); if (p) p.remove(); }
  function pickColl(it) {
    var hd = H(), h = hd.h; closePop();
    var inp = h('input', { dir: 'rtl', placeholder: 'اسم مجموعة جديدة' });
    var list = h('div', { class: 'labpopl' });
    colls().forEach(function (c) { list.append(h('button', { class: 'labpopi', text: c.name + ' (' + c.items.length + ')', onclick: function () { addToColl(c, it); closePop(); results(); } })); });
    var pop = h('div', { id: 'labpop', class: 'labpop', onclick: function (e) { if (e.target === pop) closePop(); } },
      h('div', { class: 'labpopc' },
        h('b', { text: it.k === 'w' ? 'أضف الكلمة إلى مجموعة' : 'احفظ هذا البحث في مجموعة' }),
        colls().length ? list : h('div', { class: 'labnone', text: 'لا توجد مجموعات بعد' }),
        h('div', { class: 'row' }, inp, h('button', { class: 'btn pri', text: 'إنشاء وإضافة', onclick: function () { var n = inp.value.trim(); if (!n) { inp.focus(); return; } addToColl(newColl(n), it); closePop(); results(); } })),
        h('button', { class: 'btn', text: 'إغلاق', onclick: closePop })));
    el().append(pop);
  }
  function collView(box) {
    var hd = H(), h = hd.h, S = hd.state();
    box.append(h('button', { class: 'labback', text: '‹ رجوع', onclick: function () { VIEW = 'words'; COLL = null; results(); } }));
    if (COLL) {
      var c = colls().find(function (x) { return x.id === COLL; }); if (!c) { COLL = null; results(); return; }
      var sec = h('section', { class: 'labg on' }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: c.name }), h('span', { class: 'labgn', text: c.items.length })));
      if (!c.items.length) sec.append(h('div', { class: 'labnone', text: 'المجموعة فارغة — أضف كلمات بزر ☆ أو احفظ بحثًا.' }));
      c.items.forEach(function (it, ix) {
        var del = h('button', { class: 'labact', 'aria-label': 'حذف من المجموعة', text: '✕', onclick: function () { c.items.splice(ix, 1); c.u = Date.now(); hd.save(); results(); } });
        if (it.k === 'w') { var r = hd.byId(it.i); if (!r) return; var rw = row({ r: r }, 'coll'); rw.querySelector('.labacts').append(del); sec.append(rw); }
        else sec.append(h('div', { class: 'labrow' }, h('button', { class: 'labmain labqrow', onclick: function () { if (it.eq) { EQS.on = true; EQS.txt = it.eq; saveEq(); } VIEW = 'words'; COLL = null; setQ(it.q); } },
          h('span', { class: 'labqi', text: '⌕' }), h('span', { class: 'labpa', text: it.q }), it.eq ? h('span', { class: 'labwhy', text: 'مع توحيد ' + it.eq }) : null), h('div', { class: 'labacts' }, del)));
      });
      box.append(sec);
      box.append(h('div', { class: 'row' },
        h('button', { class: 'btn', text: 'إعادة تسمية', onclick: function () { var n = window.prompt('الاسم الجديد', c.name); if (n && n.trim()) { c.name = n.trim(); c.u = Date.now(); hd.save(); results(); } } }),
        h('button', { class: 'btn', text: 'حذف المجموعة', onclick: function () { if (window.confirm('حذف «' + c.name + '»؟')) { c.del = 1; c.u = Date.now(); hd.save(); COLL = null; results(); } } })));
      return;
    }
    var all = colls();
    var sec2 = h('section', { class: 'labg on' }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: 'مجموعاتي الدراسية' }), h('span', { class: 'labgn', text: all.length })));
    if (!all.length) sec2.append(h('div', { class: 'labnone', text: 'لا توجد مجموعات بعد. اضغط ☆ بجانب أي كلمة، أو «حفظ هذا البحث».' }));
    all.forEach(function (c) { sec2.append(h('button', { class: 'labcoll', onclick: function () { COLL = c.id; results(); } }, h('span', { text: c.name }), h('span', { class: 'labgn', text: c.items.length }))); });
    box.append(sec2);
    // confirmed relations, from your reviews
    var lr = S.lr || {}, conf = Object.keys(lr).filter(function (k) { return lr[k].s === 'c'; });
    var sec3 = h('section', { class: 'labg on' }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: 'العلاقات التي أكدتها' }), h('span', { class: 'labgn', text: conf.length })));
    if (!conf.length) sec3.append(h('div', { class: 'labnone', text: 'لم تؤكد أي علاقة بعد (زر 🔗 بجانب الكلمة).' }));
    var TN = {}; RTYPES.forEach(function (t) { TN[t[0]] = t[1]; });
    conf.sort(function (a, b) { return lr[b].t - lr[a].t; }).slice(0, 200).forEach(function (k) {
      var p = k.split('|'), a = hd.byId(p[1]), b = hd.byId(p[2]); if (!a || !b) return;
      sec3.append(h('div', { class: 'labpair' },
        h('button', { class: 'labpw', text: (a._pa || a._pl || a.t || a.i), onclick: function () { openRel(a.i); } }),
        h('span', { class: 'labpt', text: TN[p[0]] || p[0] }),
        h('button', { class: 'labpw', text: (b._pa || b._pl || b.t || b.i), onclick: function () { openRel(b.i); } })));
    });
    box.append(sec3);
  }
  var COLL = null;

  root.HDLab = {
    open: open, close: close, isOpen: isOpen, index: function () { return ensureIndex(); },
    query: function (q, eq) { return ensureIndex().query(q, { eq: eq ? parseEq(eq) : null }); },
    signs: function () { return loadJS().then(function () { return ensureSigns(); }); }, signStats: signStats, codesOf: codesOf,
    patterns: function () { return new Promise(function (ok) { loadJS().then(function () { ensureIndex(); ensureSigns(); buildPatterns(function () { ok(PAT); }); }); }); },
    relations: function (id) { return loadJS().then(function () { ensureIndex(); ensureSigns(); return relationsOf(H().byId(id)); }); }, openRel: openRel
  };
})(typeof window !== 'undefined' ? window : this);
