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
  function setQ(v) { QV = v; SHOW = {}; SUB = null; var i = document.getElementById('labq'); if (i && i.value !== v) i.value = v; results(); }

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
    if (gid === 'sub' && r.g) meta.push(h('span', { class: 'labcode', text: r.g }));
    return h('button', { class: 'labrow', onclick: function () { hd.openDetail(r.i); } },
      hi, h('div', { class: 'labtx' }, pr,
        h('div', { class: 'labmn' + (hd.isMT(r) ? ' mtr' : ''), text: ar || r.e || '' }),
        meta.length ? h('div', { class: 'labmeta' }, meta) : null));
  }

  root.HDLab = {
    open: open, close: close, isOpen: isOpen, index: function () { return ensureIndex(); },
    query: function (q, eq) { return ensureIndex().query(q, { eq: eq ? parseEq(eq) : null }); },
    signs: function () { return loadJS().then(function () { return ensureSigns(); }); }, signStats: signStats, codesOf: codesOf
  };
})(typeof window !== 'undefined' ? window : this);
