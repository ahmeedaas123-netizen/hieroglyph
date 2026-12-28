/* «مختبر العلاقات» — phase 1: grouped phonetic search over the whole dictionary.
   Works fully offline on the records already loaded by app.js (no extra data file, no copy of the word list).
   Every word lands in ONE group only, the best one, and exact groups are never mixed with approximate ones:
     1 exact     the pronunciation equals the typed letters
     2 start     it starts with them        3 end   it ends with them        4 contains   they appear in the middle
     5 variant   same letters once writing conventions are unified (أ إ ا ى ي, پ ب, چ گ ج / ḥ ḫ h, j i y, z s, ḳ q)
                 or once the vowel letters (ا و ي / a e i o u y) are left out
     6 near      «تبادل صوتي»: the typed letters with one or more letters exchanged according to YOUR table of sound shifts
                 (dialects, change over time: ث↔س, ق↔ك, ق↔ج, ض↔ز …). Pairs are not chained: ق↔ك and ق↔ج do not make ك↔ج.
                 Each result names the exchanged letters. Never mixed with the exact groups.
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
    // ب/پ and ج/چ are NOT unified here: they are pairs of the sound-shift table, so only its level decides them
    return arExact(s).replace(/[أإآءؤئ]/g, 'ا').replace(/ى/g, 'ي').replace(/گ/g, 'ج').replace(/ة/g, 'ه');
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
    this.n = 0; this.skipped = 0; this.list = list; this._lat = null;
    var A = new Map(), self = this;
    list.forEach(function (r) {
      var a = arExact(r._xa);
      if (a) { var e = A.get(a); if (!e) { e = { k: a, rs: [] }; A.set(a, e); } e.rs.push(r); }
      if (a || r._pl || r._xs || r._xt) self.n++; else self.skipped++;
    });
    this.ar = Array.from(A.values());
    this.ar.forEach(function (e) { e.c = arConv(e.k); e.w = arWeak(e.k); });
  }
  // the Latin keys are built only when a Latin query first needs them (most searches are in Arabic letters)
  Object.defineProperty(Index.prototype, 'lat', { get: function () {
    if (this._lat) return this._lat;
    var L = new Map(), memo = new Map();
    function key(f) {   // many records share the same strings: convert each distinct string once
      if (!f) return '';
      var k = memo.get(f); if (k !== undefined) return k;
      k = latExact(f); if (k && !/[a-z]/.test(latConv(k))) k = '';
      memo.set(f, k); return k;
    }
    this.list.forEach(function (r) {
      var k1 = key(r._pl), k2 = key(r._xs), k3 = key(r._xt);
      [k1, k2, k3].forEach(function (k, i, a) {
        if (!k || a.indexOf(k) !== i) return;
        var e = L.get(k); if (!e) { e = { k: k, rs: [] }; L.set(k, e); } e.rs.push(r);
      });
    });
    this._lat = Array.from(L.values());
    this._lat.forEach(function (e) { e.c = latConv(e.k); e.w = latWeak(e.k); });
    return this._lat;
  } });


  var GROUPS = [
    ['exact', 'تطابق كامل', 'النطق هو الحروف المكتوبة نفسها'],
    ['start', 'تبدأ بـ', 'النطق يبدأ بالحروف المكتوبة'],
    ['end', 'تنتهي بـ', 'النطق ينتهي بالحروف المكتوبة'],
    ['contains', 'تحتوي عليه', 'الحروف المكتوبة في وسط النطق'],
    ['variant', 'اختلاف في الحركات أو طريقة النقل', 'تتطابق الحروف بعد توحيد طريقة كتابتها أو إهمال حروف العلة'],
    ['near', 'تبادل صوتي (لهجات وتطور النطق)', 'الحروف نفسها مع تبديل حروف حسب جدولك وفي حدود المستوى المختار — مكتوب بجانب كل كلمة عدد الحروف المتبدلة، وأي حرف بدل أي حرف وفي أي موضع. الأقل تبديلًا أولًا']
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

  /* sound-shift table: «ث=س ق=ك ق=ج ض=ز» — each «=» group makes every pair inside it exchangeable (both ways);
     separate groups are never chained together. Text after «#» on a line is a note (e.g. the region). */
  function parseShifts(txt) {
    var pair = {}, list = [];
    String(txt || '').split(/\n/).forEach(function (line) {
      var note = '', k = line.indexOf('#'); if (k !== -1) { note = line.slice(k + 1).trim(); line = line.slice(0, k); }
      line.split(/[\s,،؛;]+/).forEach(function (tok) {
        var cs = tok.split('=').map(function (x) { return Array.from(x.trim())[0]; }).filter(Boolean);
        if (cs.length < 2) return;
        for (var i = 0; i < cs.length; i++) for (var j = 0; j < cs.length; j++) if (i !== j && cs[i] !== cs[j]) {
          (pair[cs[i]] = pair[cs[i]] || {})[cs[j]] = note || 1;
        }
        list.push({ set: cs, note: note });
      });
    });
    return { pair: pair, list: list, n: list.length };
  }
  // the typed letters q inside key k with exchanges from the table; best place: whole, start, end, middle; fewest exchanges
  var POSN = ['كاملة', 'في البداية', 'في النهاية', 'في الوسط'];
  /* Letters are compared place by place (the word itself is never changed): each place of the typed letters whose letter
     differs from the word's letter at that place counts ONCE, whatever the table says; a place whose letter is the same
     counts nothing. Of all the ways the word holds the typed letters, the one with the FEWEST exchanged places is kept
     (then the better place: whole word, start, end, middle). subs: [{i: place 0-based, a: typed letter, b: word letter}] */
  function shiftMatch(k, q, P, maxSubs, maxPos) {
    var L = q.length, best = null;
    if (k.length < L) return null;
    if (maxSubs == null) maxSubs = 99; if (maxPos == null) maxPos = 3;
    for (var p = 0; p + L <= k.length; p++) {
      var pos = k.length === L ? 0 : p === 0 ? 1 : p + L === k.length ? 2 : 3;
      if (pos > maxPos) continue;
      var subs = [], ok = true;
      for (var i = 0; i < L; i++) {
        var a = q.charAt(i), b = k.charAt(p + i);
        if (a === b) continue;
        if (P[a] && P[a][b] && subs.length < maxSubs) subs.push({ i: i, a: a, b: b }); else { ok = false; break; }
      }
      if (!ok || !subs.length) continue;
      if (!best || subs.length < best.subs.length || (subs.length === best.subs.length && pos < best.pos)) best = { pos: pos, subs: subs };
    }
    return best;
  }
  var ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
  var NSUB = ['', 'تبديل حرف واحد', 'تبديل حرفين'];
  function nsubTxt(n) { return NSUB[n] || ('تبديل ' + n.toLocaleString('ar-EG') + ' حروف'); }
  function shiftWhy(sm) {   // «تبديل حرفين · ه بدل ح (الحرف الأول)، ن بدل م (الحرف الثاني) · كاملة»
    return nsubTxt(sm.subs.length) + ' · ' + sm.subs.map(function (x) { return x.b + ' بدل ' + x.a + ' (الحرف ' + (ORD[x.i] || (x.i + 1).toLocaleString('ar-EG')) + ')'; }).join('، ') + ' · ' + POSN[sm.pos];
  }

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
    var SH = (opt.shifts && opt.shifts.n && q.length >= 2 && opt.near !== false) ? opt.shifts : null;
    // switched on = the table applies to every letter of the word and in every place; results ordered by place
    // (whole word first) then by the number of exchanged letters
    var LOCK = !!opt.lock, SHMAX = opt.maxSubs > 0 ? opt.maxSubs : 99, SHPOS = LOCK ? 0 : 3;
    for (var i = 0; i < keys.length; i++) {
      var e = keys[i], g = EQ ? posGroup(e.m, qe) : posGroup(e.k, q), k;
      if (LOCK && g && g !== 'exact') g = null;
      if (g) { for (k = 0; k < e.rs.length; k++) put(e.rs[k], g, { key: e.k }); continue; }
      var why = '';
      if (LOCK) {   // locked: the same number of letters, nothing added before, after or inside
        if (qc && e.c === qc) why = 'طريقة كتابة الحروف';
        else if (qw && e.w === qw && e.k.length === q.length) why = 'حروف العلة';
      }
      else if (qc && e.c.indexOf(qc) !== -1) why = e.c === qc ? 'طريقة كتابة الحروف' : 'طريقة كتابة الحروف + حروف زائدة';
      else if (qw && qw.length >= 2 && e.w.indexOf(qw) !== -1 && e.w.length <= qw.length + 4) why = e.w === qw ? 'حروف العلة' : 'حروف العلة + حروف زائدة';
      // «+ حروف زائدة» is the loosest variant: when the table explains the word letter for letter (أمر → عمر: ع in the place
      // of أ, not an extra ع) the word belongs to the sound-shift group instead
      var smv = why && SH && why.indexOf('زائدة') !== -1 ? shiftMatch(e.k, q, SH.pair, SHMAX, SHPOS) : null;
      if (why && !smv) { for (k = 0; k < e.rs.length; k++) put(e.rs[k], 'variant', { key: e.k, why: why }); continue; }
      if (smv) { var scv = 1000 - smv.subs.length * 10 - smv.pos, wyv = shiftWhy(smv); for (k = 0; k < e.rs.length; k++) put(e.rs[k], 'near', { key: e.k, score: scv, why: wyv, ns: smv.subs.length, subs: smv.subs, pos: smv.pos }); continue; }
      if (SH) {
        var sm = shiftMatch(e.k, q, SH.pair, SHMAX, SHPOS);
        // order: fewest exchanged letters first, then the place (whole word, start, end, middle)
        if (sm) { var sc = 1000 - sm.subs.length * 10 - sm.pos, wy = shiftWhy(sm); for (k = 0; k < e.rs.length; k++) put(e.rs[k], 'near', { key: e.k, score: sc, why: wy, ns: sm.subs.length, subs: sm.subs, pos: sm.pos }); }
      }
    }
    best.forEach(function (v, r) { res.groups[v.g].push({ r: r, key: v.key, why: v.why || '', score: v.score || 0, ns: v.ns || 0, subs: v.subs || null, pos: v.pos }); });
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

  var api = { parseShifts: parseShifts, shiftMatch: shiftMatch, shiftWhy: shiftWhy, parseEq: parseEq, applyEq: applyEq, Index: Index, GROUPS: GROUPS, arExact: arExact, arConv: arConv, arWeak: arWeak, latExact: latExact, latConv: latConv, latWeak: latWeak, dist: dist };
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
    // one spelling per code: «AA28» → «Aa28», variant letter in capitals «N11a» → «N11A» (sources differ only in case)
    return g.split(/[^A-Za-z0-9]+/).map(function (c) { return c.replace(/^AA(?=\d)/, 'Aa').replace(/(\d)([a-z])$/, function (m, d, l) { return d + l.toUpperCase(); }); })
      .filter(function (c) { return /^(?:[A-Z]|Aa|NL|NU)\d{1,3}[A-Za-z]?$/.test(c); });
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
  /* distinct WRITINGS among a set of entries: same Gardiner codes in the same order AND the same arrangement of the signs
     (MdC: side by side, stacked, grouped, inside) when the source records it — two different recorded arrangements are
     two writings. Entries with no codes are grouped by their drawing. Nothing is re-ordered.
     → [{ k, codes, lk (recorded arrangement or ''), recs }] */
  function writingGroups(recs) {
    var hd = H(), by = new Map(), out = [];
    recs.forEach(function (r) {
      var cs = codesOf(r), k = cs.length ? cs.join('-') : (hd.disp(r) ? '#' + hd.disp(r) : '—');
      var a = by.get(k); if (!a) { a = []; by.set(k, a); } a.push(r);
    });
    by.forEach(function (a, k) {
      var parts = k.charAt(0) === '#' || k === '—' || !hd.splitLayouts ? [a] : hd.splitLayouts(a);
      parts.forEach(function (p) {
        var lk = ''; for (var i = 0; i < p.length && !lk; i++) lk = hd.layoutKey ? hd.layoutKey(p[i]) : '';
        out.push({ k: parts.length > 1 ? k + '|' + (lk || '?') : k, codes: k, lk: lk, recs: p });
      });
    });
    return out;
  }
  function sameWriting(a, b) {   // same codes, same order, and no conflicting recorded arrangement
    var hd = H(); if (codesOf(a).join('-') !== codesOf(b).join('-')) return false;
    var la = hd.layoutKey ? hd.layoutKey(a) : '', lb = hd.layoutKey ? hd.layoutKey(b) : '';
    return !la || !lb || la === lb;
  }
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
    });
    writingGroups(recs).forEach(function (w) { if (w.codes.charAt(0) !== '#' && w.codes !== '—') sp.set(w.k, { codes: w.codes, lk: w.lk, n: w.recs.length, r: w.recs[0], recs: w.recs }); });
    function top(map, min, n) { return Array.from(map.entries()).filter(function (x) { return x[1] >= min; }).sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); }).slice(0, n); }
    return { signs: top(one, 1, 15), pairs: top(two, 2, 12), triples: top(three, 2, 8), spellings: Array.from(sp.values()).sort(function (a, b) { return b.n - a.n; }) };
  }

  /* ---------- UI (browser only) ---------- */
  var IX = null, IXN = -1, LAST = null, QV = '', SHOW = {}, OPEN = { exact: 1, start: 1, end: 1, contains: 1, variant: 1, near: 1 };
  var CSTACK = [], BACK = null, SCR = {};   // card: pronunciations opened from «ألفاظ قريبة»; relations: where to come back; scroll per tab
  var VIEW = 'words', SUB = null, SGX = null, SGN = -1, JS = null, JSP = null;
  var STEP = 15;   // rows drawn per group at first (more on «عرض المزيد») — keeps typing fast on the phone
  var EQS = { on: false, txt: 'ج=چ ب=پ' };
  try { var sv = JSON.parse(localStorage.getItem('hdlab.eq') || 'null'); if (sv) EQS = { on: !!sv.on, txt: String(sv.txt || EQS.txt) }; } catch (e) { }
  function saveEq() { try { localStorage.setItem('hdlab.eq', JSON.stringify(EQS)); } catch (e) { } }
  function eqOpt() { return null; }   // the old separate «ج=چ» switch was folded into the single sound-shift switch
  var SH_DEFAULT = 'ب=پ # المصرية: فقدان الجهر في المصرية المتأخرة\nج=چ # طريقة الكتابة: ج (g) وچ (ḏ)\nج=د # من جدولك\nچ=د # المصرية: ḏ صارت d/t في المصرية المتأخرة والقبطية\nچ=ت # المصرية: ḏ صارت t (ⲧ) في القبطية\nث=ت # المصرية: ṯ صارت t — مصر والشام اليوم (ثلاجة ← تلاجة) — والأجانب\nث=چ # المصرية: ṯ وḏ صارتا ϫ في بعض اللهجات القبطية\nث=س # مصر في الكلمات الفصيحة (ثانية ← سانية) — والأجانب\nك=ث # المصرية: تبادل k وṯ\nد=ت # المصرية: فقدان الجهر في المصرية المتأخرة\nج=ك # المصرية: g صارت k في المصرية المتأخرة\nس=ز # المصرية: s وz اندمجتا منذ المصرية الوسطى\nذ=س # تبادل (إذا ← إسا) — من المستخدم\nن=ر # تبادل (نب ← رب) — من المستخدم\nس=ش # اليونانية بلا ش: š المصرية كُتبت σ (س) — وتبادل الصفير والتفشي\nخ=غ # المصرية: ḫ وẖ اندمجتا\nغ=ش # المصرية: ẖ صارت š (ϣ) في القبطية\nخ=ش # المصرية: ḫ صارت š في بعض الكلمات القبطية\nح=ه # المصرية: ḥ وh اندمجتا في القبطية — والأجانب ينطقون الحاء هاء\nح=خ # إبدال الحلقيات\nع=أ # المصرية المتأخرة: ضعف العين — والأجانب ينطقون العين همزة\nه=أ # إبدال الحلقيات\nر=أ # المصرية: r ضعفت إلى همزة وسقطت في آخر الكلمة\nر=ل # المصرية: الراء كُتبت لامًا في اليونانية والسامية، واللام كُتبت راءً في المصرية\nن=ل # المصرية: اللام كانت تُكتب بالنون أو nr\nن=م # الإقلاب: النون قبل الباء تُنطق ميمًا\nب=و # المصرية المتأخرة: b قريبة من w/v (ⲃ في القبطية)\nب=ف # تقارب الشفويات\nم=ب # تقارب الشفويات\nق=ك # العراق وأرياف فلسطين (قلب ← كلب) — والأجانب\nق=ج # الخليج والبادية واليمن وصعيد مصر (القاف g) — والمصرية: q وg\nق=أ # القاهرة ومدن الشام (قال ← آل)\nق=غ # السودان وبعض اليمن\nج=ي # الخليج (دجاج ← دياي)\nك=چ # الخليج والعراق ونجد (كلب ← چلب)\nذ=د # مصر والشام (ذهب ← دهب)\nذ=ز # مصر في الكلمات الفصيحة (ذكي ← زكي) — والأجانب\nظ=ض # اندماج الضاد والظاء في أغلب اللهجات\nظ=ز # مصر (ظريف ← زريف) — والأجانب\nض=ز # مصر في بعض الكلمات (ضابط ← زابط)\nض=د # الأجانب ينطقون الضاد دالًا — ومصر والشام في بعض الكلمات\nص=س # الأجانب: الحرف المفخم يُنطق مرققًا\nط=ت # الأجانب: الحرف المفخم يُنطق مرققًا\nخ=ك # الأجانب: لا خاء عندهم فتُنطق كافًا (kh ← k)\nخ=ه # الأجانب: الخاء تُنطق هاءً\nغ=ر # الأجانب (الفرنسية والألمانية): الغين تُسمع راءً\nغ=ج # الأجانب: الغين تُنطق g\nپ=ف # العربية بلا p: پ تُعرّب فاءً (pr-ꜥꜣ ← فرعون)\nو=ف # العربية بلا v: v تُعرّب فاءً\nچ=ش # العربية بلا ch: تُعرّب شينًا\nط=ث # تبادل (طوطو ← ṯṯw) — من المستخدم\nت=س # تبادل (الحنش ← ḥntj) — من المستخدم\nط=د # تبادل (حطة ← ḥdy) — من المستخدم\nق=خ # تبادل (القبس ← ḫbs) — من المستخدم';
  /* the pairs ذ=س and ن=ر were added on the user's request: a table saved on the device before that gets the line once (deleting it later is respected) */
  var DS_KEY = 'hd_lsh_ds', NR_KEY = 'hd_lsh_nr'; /* NR_KEY: the same for ن=ر */
  var P4_KEY = 'hd_lsh_p4', P4 = ['ط=ث # تبادل (طوطو ← ṯṯw) — من المستخدم', 'ت=س # تبادل (الحنش ← ḥntj) — من المستخدم', 'ط=د # تبادل (حطة ← ḥdy) — من المستخدم', 'ق=خ # تبادل (القبس ← ḫbs) — من المستخدم']; /* the same for ط=ث ت=س ط=د ق=خ */
  function shTxt() {
    var hd = H(), S = hd.state(); if (typeof S.lsh !== 'string') return SH_DEFAULT;
    var done = true; try { done = !!localStorage.getItem(DS_KEY); } catch (e) { }
    if (!done) {
      if (!(parseShifts(S.lsh).pair['ذ'] || {})['س']) { S.lsh = S.lsh.replace(/\s+$/, '') + '\nذ=س # تبادل (إذا ← إسا) — من المستخدم'; hd.save(); }
      try { localStorage.setItem(DS_KEY, '1'); } catch (e) { }
    }
    var nr = true; try { nr = !!localStorage.getItem(NR_KEY); } catch (e) { }
    if (!nr) {
      if (!(parseShifts(S.lsh).pair['ن'] || {})['ر']) { S.lsh = S.lsh.replace(/\s+$/, '') + '\nن=ر # تبادل (نب ← رب) — من المستخدم'; hd.save(); }
      try { localStorage.setItem(NR_KEY, '1'); } catch (e) { }
    }
    var p4 = true; try { p4 = !!localStorage.getItem(P4_KEY); } catch (e) { }
    if (!p4) {
      var add = P4.filter(function (l) { return !(parseShifts(S.lsh).pair[l[0]] || {})[l[2]]; });
      if (add.length) { S.lsh = S.lsh.replace(/\s+$/, '') + '\n' + add.join('\n'); hd.save(); }
      try { localStorage.setItem(P4_KEY, '1'); } catch (e) { }
    }
    return S.lsh;
  }
  /* sound-shift level: 0 none · 1 at most one letter · 2 at most two letters · 99 open (every letter, the whole table).
     Stored in S.lshLv; older saves only had the on/off switch S.lshOn (off = 0, on = open), so they keep working. */
  var LEVELS = [[0, 'بدون'], [1, 'حرف'], [2, 'حرفين'], [99, 'مفتوح']];
  var LVNAME = { 0: 'بدون تبادل', 1: 'تبديل حرف واحد كحد أقصى', 2: 'تبديل حرفين كحد أقصى', 99: 'تبادل مفتوح' };
  function shLevel() { var S = H().state(); if (S.lshLv === 0 || S.lshLv === 1 || S.lshLv === 2 || S.lshLv === 99) return S.lshLv; return S.lshOn === false ? 0 : 99; }
  function setLevel(v) { var hd = H(), S = hd.state(); S.lshLv = v; S.lshOn = v > 0; hd.save(); LAST = null; }
  function shOn() { return shLevel() > 0; }
  function lockOn() { return H().state().llock === true; }
  function shOpt() { return shOn() ? parseShifts(shTxt()) : null; }
  function shEditor() {
    var hd = H(), h = hd.h, box = document.getElementById('labres'); if (!box) return;
    var ta = h('textarea', { dir: 'rtl', rows: '8', class: 'labeqta' }); ta.value = shTxt();
    var ed = h('div', { class: 'labeqbox' },
      h('b', { text: 'جدول التبادل الصوتي — كل زوج يعمل في الاتجاهين (ج=چ يعني چ=ج أيضًا)' }),
      h('div', { text: 'كل سطر: حروف تتبادل بينها «=»، وبعد «#» ملاحظة (البلد أو الزمن). مثال: ق=ك # العراق. الأزواج لا تتسلسل: ق=ك وق=ج لا تجعل ك=ج.' }), ta,
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', text: 'حفظ', onclick: function () { hd.state().lsh = ta.value; hd.save(); LAST = null; results(); } }),
        h('button', { class: 'btn', text: 'الجدول الكامل', onclick: function () { ta.value = SH_DEFAULT; } }),
        h('button', { class: 'btn', text: 'إلغاء', onclick: function () { results(); } })));
    box.insertBefore(ed, box.firstChild);
    try { ta.focus(); } catch (e) { }
  }
  function H() { return root.__HD; }
  // redraw without losing the reading place (level, lock or a tab changed): the lab panel keeps its scroll position
  function keepScroll(fn) { var b = el(), t = b ? b.scrollTop : 0; fn(); if (b) b.scrollTop = t; }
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
    warm();
  }
  // get the indexes ready while the user is still typing: phonetic index first, then (a moment later) the sign index
  function warm() {
    var hd = H();
    if (!hd.ready()) { setTimeout(warm, 800); return; }
    setTimeout(function () {
      if (!IX || IXN !== hd.version()) ensureIndex();
      setTimeout(function () { if (!isOpen()) return; loadJS().then(function () { if (!SGX || SGN !== hd.version()) ensureSigns(); }); }, 400);
    }, 60);
  }
  function close() { var b = el(); if (!b) return; b.classList.remove('open'); document.documentElement.classList.remove('labon'); }
  function setQ(v, keepStack) { if (!keepStack) CSTACK = []; QV = v; SHOW = {}; SUB = null; if (VIEW === 'rel' || VIEW === 'coll' || VIEW === 'pat') VIEW = 'words'; RVIEW = null; var i = document.getElementById('labq'); if (i && i.value !== v) i.value = v; results(); }

  function draw() {
    var hd = H(), h = hd.h, b = el(); b.textContent = '';
    var inp = h('input', { id: 'labq', type: 'search', dir: 'auto', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', placeholder: 'اكتب لفظًا: جد، حتب، nfr…' });
    inp.value = QV;
    var t; inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { setQ(inp.value); }, 220); });
    var keys = h('div', { class: 'keys labkeys' });
    // same letters and order as the dictionary's row; typed at the cursor
    function typeKey(c) {
      var st = inp.selectionStart == null ? inp.value.length : inp.selectionStart, en = inp.selectionEnd == null ? st : inp.selectionEnd;
      if (c === '\b') { if (st === en && st > 0) st--; inp.value = inp.value.slice(0, st) + inp.value.slice(en); en = st; }
      else { inp.value = inp.value.slice(0, st) + c + inp.value.slice(en); st += c.length; }
      try { inp.setSelectionRange(st, st); } catch (e) { }
      setQ(inp.value);
    }
    'أ إ ا ى ب پ ت ث ج چ ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك گ ل م ن ه و ي'.split(' ').forEach(function (c) {
      keys.append(h('button', { text: c, 'aria-label': 'حرف ' + c, onclick: function () { typeKey(c); } }));
    });
    keys.append(h('button', { text: '⌫', 'aria-label': 'حذف', onclick: function () { typeKey('\b'); } }));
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
  function shBar() {   // the four levels side by side: the active one is filled; one tap changes it, nothing else changes
    var hd = H(), h = hd.h, n = parseShifts(shTxt()).n, lv = shLevel();
    return h('div', { class: 'lablv' + (lv ? ' on' : '') },
      h('span', { class: 'lablvt', text: 'التبادل' }),
      h('div', { class: 'lablvs', role: 'radiogroup', 'aria-label': 'مستوى التبادل الصوتي' }, LEVELS.map(function (x) {
        return h('button', { class: lv === x[0] ? 'on' : '', role: 'radio', 'aria-checked': lv === x[0] ? 'true' : 'false', title: LVNAME[x[0]], text: x[1], onclick: function () { if (lv !== x[0]) { setLevel(x[0]); keepScroll(results); } } });
      })),
      h('button', { class: 'labeqed', text: 'الجدول (' + n + ')', onclick: shEditor }));
  }
  function lockBar() {
    var hd = H(), h = hd.h, on = lockOn();
    return h('div', { class: 'labeq' + (on ? ' on' : '') },
      h('button', { class: 'labeqsw', 'aria-pressed': on ? 'true' : 'false', onclick: function () { hd.state().llock = !on; hd.save(); LAST = null; results(); } },
        h('span', { class: 'labsw' }), h('span', { text: on ? '🔒 بدون زيادة حروف' : '🔓 مع زيادة الحروف' })));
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

  function results() { var t0 = Date.now(); results0(); if (root.__LABDBG) console.log('results ms', Date.now() - t0, VIEW); }
  function results0() {
    var hd = H(), h = hd.h, box = document.getElementById('labres'); if (!box) return;
    box.textContent = '';
    if (!hd.ready()) { box.append(h('div', { class: 'empty', text: 'جاري تحميل القاموس… لحظات' })); setTimeout(results, 600); return; }
    if (VIEW === 'coll') { collView(box); return; }
    if (VIEW === 'ai') { if (!IX || IXN !== hd.version()) ensureIndex(); aiView(box); return; }
    if (VIEW === 'pat') { if (!IX || IXN !== hd.version()) { ensureIndex(); } patView(box); return; }
    if (VIEW === 'rel' && RVIEW) {
      if (!IX || IXN !== hd.version()) { box.append(h('div', { class: 'empty', text: 'جاري تجهيز الفهرس… لحظة' })); setTimeout(function () { ensureIndex(); results(); }, 30); return; }
      relView(box); return;
    }
    box.append(h('div', { class: 'labtop' }, h('button', { class: 'labcollbtn', text: '🤖 المساعد', onclick: function () { VIEW = 'ai'; results(); } }), h('button', { class: 'labcollbtn', text: '🔍 الأنماط', onclick: function () { VIEW = 'pat'; results(); } }), h('button', { class: 'labcollbtn', text: '📚 مجموعاتي', onclick: function () { VIEW = 'coll'; COLL = null; results(); } })));
    if (VIEW === 'signs' && SUB) {   // a sign's word list opened from the map, the patterns or the assistant works without a search
      if (!JS || !SGX || SGN !== hd.version()) { box.append(h('div', { class: 'empty', text: 'جاري تجهيز العلامات… لحظة' })); loadJS().then(function () { ensureSigns(); results(); }); return; }
      subView(box); return;
    }
    box.append(shBar(), h('div', { class: 'labsws' }, lockBar()));   // the sound-shift switch and the lock, side by side: the sound-shift table (it covers ج=چ and ب=پ too)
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
    var ix = IX, key = QV + '\u0001' + IXN + '\u0001' + (EQS.on ? EQS.txt : '') + '\u0001' + (shOn() ? shTxt() : '') + '\u0001' + shLevel() + '\u0001' + (lockOn() ? 'L' : '');
    if (!LAST || LAST.k !== key) LAST = { k: key, r: ix.query(QV, { eq: eqOpt(), shifts: shOpt(), lock: lockOn(), maxSubs: shLevel() }) };
    var R = LAST.r;
    box.append(h('div', { class: 'labsum' }, h('span', { text: R.total.toLocaleString('ar-EG') + ' كلمة · ' + (R.script === 'ar' ? 'بالنطق العربي' : 'بالنطق اللاتيني') + (shOn() ? ' · ' + LVNAME[shLevel()] : '') + (lockOn() ? ' · 🔒 بدون زيادة حروف' : '') + ' · ' + R.ms + ' ms' }), h('button', { class: 'labsave', text: '☆ حفظ البحث', onclick: function () { pickColl({ k: 'q', q: QV.trim(), eq: '' }); } })));
    box.append(h('div', { class: 'labtabs' },
      [['words', 'الكلمات'], ['card', 'بطاقة اللفظ'], ['signs', 'العلامات']].map(function (x) {
        return h('button', { class: VIEW === x[0] ? 'on' : '', text: x[1], onclick: function () {
          if (VIEW === x[0] && !SUB) return;
          var b = el(); if (b) SCR[VIEW + '\u0001' + QV] = b.scrollTop;
          VIEW = x[0]; SUB = null; results();
          var t = SCR[VIEW + '\u0001' + QV]; if (b && t != null) b.scrollTop = t;
        } });
      })));

    if (VIEW === 'signs') { signsView(box, R); return; }
    if (VIEW === 'card') { cardView(box); return; }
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
        if (id === 'near') {   // how many with 1, 2, 3 … exchanged letters, so the closest ones are easy to see
          var pc = {}; arr.forEach(function (x) { pc[x.ns] = (pc[x.ns] || 0) + 1; });
          sec.append(h('div', { class: 'labgd', text: Object.keys(pc).map(Number).sort(function (a, b) { return a - b; }).map(function (n) { return nsubTxt(n) + ': ' + pc[n].toLocaleString('ar-EG'); }).join(' · ') }));
        }
        var n = Math.min(arr.length, SHOW[id] || (id === 'variant' || id === 'near' ? 10 : STEP));
        var frag = document.createDocumentFragment();
        for (var i = 0; i < n; i++) frag.append(row(arr[i], id));
        sec.append(frag);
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
      sp.slice(0, 40).forEach(function (x) { w5.append(codeRun(x.codes, function () { SUB = { title: 'كلمات بالكتابة ' + (x.lk || x.codes), code: x.codes, list: x.recs.slice() }; SHOW.sub = 0; results(); }, x.n + ' مدخل' + (x.lk && x.lk !== x.codes ? ' · ' + x.lk : ''))); });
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
    box.append(h('button', { class: 'labback', text: QV.trim() ? '‹ رجوع إلى العلامات' : '‹ رجوع', onclick: function () { SUB = null; if (!QV.trim()) VIEW = 'words'; results(); } }));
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
    if (gid === 'near' && x.why) meta.push(h('span', { class: 'labsc', text: x.why }));
    if (gid === 'variant' && x.why) meta.push(h('span', { class: 'labwhy', text: x.why }));
    if (gid === 'sub' && r.g) meta.push(h('span', { class: 'labcode', text: r.g }));
    (extra || []).forEach(function (m) { if (m) meta.push(m); });
    var main = h('button', { class: 'labmain', onclick: function () { hd.openDetail(r.i); } },
      hi, h('div', { class: 'labtx' }, pr,
        h('div', { class: 'labmn' + (hd.isMT(r) ? ' mtr' : ''), text: ar || r.e || '' }),
        meta.length ? h('div', { class: 'labmeta' }, meta) : null));
    var acts = h('div', { class: 'labacts' },
      h('button', { class: 'labact', title: 'علاقات الكلمة', 'aria-label': 'علاقات الكلمة', text: '🔗', onclick: function () { openRel(r.i); } }),
      h('button', { class: 'labact' + ((CMP[0] === r.i || CMP[1] === r.i) ? ' on' : ''), title: 'اختر للمقارنة', 'aria-label': 'اختر للمقارنة', text: '⚖', onclick: function () { setCmp(r.i); } }),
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
      var R = ix.query(qk, { shifts: shOpt(), maxSubs: shLevel() });
      R.groups.variant.slice(0, 200).forEach(function (x) { add('pn', x.r, x.why); });
      R.groups.near.slice(0, 200).forEach(function (x) { add('pn', x.r, x.why); });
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
        (SGX.byCode.get(cs[0]) || []).forEach(function (x) { if (x !== r && codesOf(x).join('-') === full && sameWriting(x, r)) add('st', x, full); });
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

  function openRel(id) {
    var b = el(); if (VIEW !== 'rel') BACK = { view: VIEW === 'signs' && SUB ? 'signs' : VIEW, sub: SUB, q: QV, top: b ? b.scrollTop : 0 };
    RVIEW = { id: id, show: {} }; SUB = null; VIEW = 'rel'; results(); if (b) b.scrollTop = 0;
  }
  function goBack() {   // back to the same view and the same place in it
    var B = BACK; BACK = null; RVIEW = null;
    if (B && B.q === QV) { VIEW = B.view; SUB = B.sub || null; results(); var b = el(); if (b) b.scrollTop = B.top; }
    else { VIEW = 'words'; results(); }
  }
  function relView(box) {
    var hd = H(), h = hd.h, r = hd.byId(RVIEW.id);
    if (!r) { RVIEW = null; VIEW = 'words'; results(); return; }
    if (!JS || !SGX || SGN !== hd.version()) { box.append(h('div', { class: 'empty', text: 'جاري تجهيز العلامات… لحظة' })); loadJS().then(function () { ensureSigns(); results(); }); return; }
    if (!RVIEW.data) { box.append(h('div', { class: 'empty', text: 'جاري حساب العلاقات… لحظة' })); setTimeout(function () { RVIEW.data = relationsOf(r); results(); }, 30); return; }
    box.append(h('button', { class: 'labback', text: BACK && BACK.view === 'card' && BACK.q === QV ? '‹ رجوع إلى بطاقة اللفظ' : '‹ رجوع إلى النتائج', onclick: goBack }));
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
      h('span', { class: 'labmapn' }, 'لكل نوع ', h('button', { text: '−', onclick: function () { MAPN = Math.max(3, MAPN - 2); results(); } }), h('b', { text: String(MAPN) }), h('button', { text: '+', onclick: function () { MAPN = Math.min(20, MAPN + 2); results(); } })));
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

  /* ---------- phase 6: assistant ----------
     Local answers (offline, no AI): fixed questions computed from the dictionary itself.
     Free questions (inside Claude only, needs internet): Claude answers ONLY from what the page's own tools return
     (search, word, relations, signs, comparison, patterns), cites each entry as [#id] with its source, and is told
     never to invent words, roots, historical pronunciations or sign values. The basic search never depends on it. */
  var CMP = [null, null], CHAT = [], AIBUSY = false, AICTRL = null, SAMPLE = undefined;
  function sampleFn() {
    if (SAMPLE !== undefined) return Promise.resolve(SAMPLE);
    if (typeof root.claude === 'undefined' || !root.claude || !root.claude.use) { SAMPLE = null; return Promise.resolve(null); }
    return root.claude.use('sample').then(function (s) { SAMPLE = s || null; return SAMPLE; }).catch(function () { SAMPLE = null; return null; });
  }
  function setCmp(id) {
    if (CMP[0] === id || CMP[1] === id) { H().toast('الكلمة مختارة للمقارنة'); return; }
    if (!CMP[0]) CMP[0] = id; else if (!CMP[1]) CMP[1] = id; else { CMP[0] = CMP[1]; CMP[1] = id; }
    H().toast(CMP[1] ? 'جاهزة للمقارنة — افتح «🤖 المساعد»' : 'اختر الكلمة الثانية للمقارنة');
    results();
  }
  function wInfo(r, full) {
    var hd = H();
    var o = { id: String(r.i), pron_ar: r._pa || '', pron_lat: r._pl || '', translit: r.t || '', codes: r.g || '', meaning_en: hd.E.cleanE(r) || '', meaning_ar: hd.effAr(r) || '', arabic_is_machine_translation: !!hd.isMT(r), source: hd.srcName(r) };
    if (full) { if (r.d) o.meaning_de = r.d; if (r.w) o.reference = r.w; if (r.y) o.type = r.y; if (r.o) o.old_entry = true; }
    return o;
  }
  function compareWords(a, b) {
    var hd = H(), ca = codesOf(a), cb = codesOf(b);
    var sa = {}, shared = []; ca.forEach(function (c) { sa[c] = 1; }); cb.forEach(function (c) { if (sa[c] && shared.indexOf(c) === -1) shared.push(c); });
    var runs = []; for (var i = 0; i + 1 < ca.length; i++) { var rr = ca[i] + '-' + ca[i + 1]; if (('-' + cb.join('-') + '-').indexOf('-' + rr + '-') !== -1 && runs.indexOf(rr) === -1) runs.push(rr); }
    var ka = arExact(a._xa), kb = arExact(b._xa), d = (ka && kb) ? dist(arConv(ka), arConv(kb), 99) : null;
    var ta = {}, tb = {}, common = []; mtoks(a).forEach(function (w) { ta[w] = 1; }); mtoks(b).forEach(function (w) { tb[w] = 1; }); Object.keys(ta).forEach(function (w) { if (tb[w]) common.push(w); });
    var RL = hd.rel(), doc = [];
    if (RL) [['rootsOf', 'جذر'], ['kids', 'مشتقة'], ['seeOut', 'انظر أيضًا'], ['seeIn', 'تُحيل'], ['partUp', 'جزء من'], ['partDown', 'تحتوي']].forEach(function (m) { var L = RL[m[0]].get(a.i); if (L && L.indexOf(b.i) !== -1) doc.push(m[1]); });
    var rv = []; RTYPES.forEach(function (t) { var x = review(t[0], a.i, b.i); if (x) rv.push(t[1] + ': ' + (x.s === 'c' ? 'أكدتها' : 'رفضتها')); });
    return {
      a: wInfo(a, true), b: wInfo(b, true),
      sound: { same_reading: !!ka && ka === kb, same_after_unifying_conventions: !!ka && arConv(ka) === arConv(kb), same_consonants: !!ka && arWeak(ka) === arWeak(kb), edit_distance: d },
      writing: { same_sequence: ca.join('-') === cb.join('-'), same_writing: ca.length > 0 && sameWriting(a, b), arrangement_a: (hd.layoutKey && hd.layoutKey(a)) || null, arrangement_b: (hd.layoutKey && hd.layoutKey(b)) || null, shared_signs: shared, shared_runs: runs, only_a: ca.filter(function (c) { return cb.indexOf(c) === -1; }), only_b: cb.filter(function (c) { return ca.indexOf(c) === -1; }) },
      meaning: { identical: hd.meanOf(a) === hd.meanOf(b), shared_words: common },
      documented_relation_in_source: doc, your_reviews: rv
    };
  }
  /* ----- tools Claude may call (all read-only, all from the dictionary on this device) ----- */
  function aiTools() {
    var hd = H();
    function brief(list, n) { return list.slice(0, n).map(function (x) { return wInfo(x.r || x); }); }
    return [
      { name: 'search_pronunciation', description: 'Search the dictionary by pronunciation (Arabic or Latin letters). Returns the six result groups (exact, start, end, contains, variant, near) with counts and the first entries of each.',
        inputSchema: { type: 'object', properties: { q: { type: 'string' }, per_group: { type: 'integer' } }, required: ['q'] },
        execute: function (inp) { var R = ensureIndex().query(inp.q, { eq: eqOpt(), shifts: shOpt(), lock: lockOn(), maxSubs: shLevel() }), n = Math.min(+inp.per_group || 8, 20), o = { query: R.q, total: R.total, groups: {} }; GROUPS.forEach(function (g) { o.groups[g[0]] = { label: g[1], count: R.groups[g[0]].length, first: brief(R.groups[g[0]], n) }; }); return o; } },
      { name: 'word', description: 'Full stored data of one entry by id.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
        execute: function (inp) { var r = hd.byId(String(inp.id)); if (!r) throw new Error('no entry ' + inp.id); return wInfo(r, true); } },
      { name: 'relations', description: 'The seven relation kinds of one entry (same/close pronunciation, shared sign, shared sign run, identical sign sequence, documented in the source, shared meaning words). Only "documented" comes from a source; the others are machine suggestions.',
        inputSchema: { type: 'object', properties: { id: { type: 'string' }, per_kind: { type: 'integer' } }, required: ['id'] },
        execute: function (inp) { var r = hd.byId(String(inp.id)); if (!r) throw new Error('no entry'); ensureSigns(); var D = relationsOf(r), n = Math.min(+inp.per_kind || 8, 20), o = {}; RTYPES.forEach(function (t) { o[t[0]] = { label: t[1], origin: t[3], count: D[t[0]].length, first: D[t[0]].slice(0, n).map(function (x) { var w = wInfo(x.r); w.why = x.info; var rv = review(t[0], r.i, x.r.i); if (rv) w.user_review = rv.s === 'c' ? 'confirmed' : 'rejected'; return w; }) }; }); return o; } },
      { name: 'signs_for_sound', description: 'Gardiner signs whose RECORDED sound value equals or shares part of a sound (values from the JSesh sign list and the user\'s book table only).',
        inputSchema: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] },
        execute: function (inp) { ensureSigns(); var isAr = /[؀-ۿ]/.test(inp.q), q = isAr ? arExact(inp.q) : latExact(inp.q), x = SGX.forSound(q, isAr ? 'ar' : 'lat', eqOpt()); function m(v) { return { code: v.code, value: v.v, source: v.src, words_with_sign: (SGX.byCode.get(v.code) || []).length }; } return { exact: x.exact.map(m), partial: x.part.slice(0, 30).map(m) }; } },
      { name: 'sign_words', description: 'Entries whose Gardiner codes contain a sign (or a run like "D21-X1").', inputSchema: { type: 'object', properties: { codes: { type: 'string' }, limit: { type: 'integer' } }, required: ['codes'] },
        execute: function (inp) { ensureSigns(); var cs = String(inp.codes).split(/[\s\-]+/).filter(Boolean), L = SGX.byCode.get(cs[0]) || []; if (cs.length > 1) L = L.filter(function (r) { return ('-' + codesOf(r).join('-') + '-').indexOf('-' + cs.join('-') + '-') !== -1; }); return { count: L.length, first: brief(L, Math.min(+inp.limit || 15, 40)) }; } },
      { name: 'compare', description: 'Compare two entries by sound, writing (signs), meaning, documented relation and the user\'s reviews.', inputSchema: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } }, required: ['a', 'b'] },
        execute: function (inp) { var a = hd.byId(String(inp.a)), b = hd.byId(String(inp.b)); if (!a || !b) throw new Error('entry not found'); return compareWords(a, b); } },
      { name: 'sign_stats', description: 'Most frequent signs and repeated sign runs among the entries that carry a sound (exact/start/end/contains groups only).', inputSchema: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] },
        execute: function (inp) { var R = ensureIndex().query(inp.q, { eq: eqOpt(), shifts: shOpt(), lock: lockOn(), maxSubs: shLevel() }), recs = []; ['exact', 'start', 'end', 'contains'].forEach(function (g) { R.groups[g].forEach(function (x) { recs.push(x.r); }); }); var st = signStats(recs); return { words: recs.length, top_signs: st.signs, pairs: st.pairs, triples: st.triples, spellings: st.spellings.length }; } }
    ];
  }
  var AI_RULES = [
    'أنت مساعد داخل قاموس هيروغليفي شخصي للدراسة. أجب بالعربية بوضوح وباختصار مناسب لشاشة جوال.',
    'اعتمد فقط على ما تعيده الأدوات من قاعدة بيانات القاموس. استدعِ الأدوات قبل أن تجيب، ولا تجب من معرفتك العامة.',
    'اذكر بعد كل معلومة رقم المدخل بالشكل [#الرقم] ومصدره كما في حقل source.',
    'ممنوع منعًا باتًا اختلاق كلمات أو جذور أو نطق تاريخي أو قيم صوتية للعلامات. القيم الصوتية للعلامات فقط من أداة signs_for_sound.',
    'اشتراك كلمتين في صوت أو علامة ليس دليلًا على جذر واحد؛ الجذر لا يُذكر إلا إذا كان في العلاقات الموثقة في المصدر (origin = المصدر).',
    'إذا كانت الترجمة العربية آلية (arabic_is_machine_translation) فقل ذلك. إذا لم تجد الجواب في البيانات فقل بوضوح إنه غير موجود في القاموس.',
    'ميّز دائمًا بين ما في المصدر وبين الاستنتاج الآلي، وسمِّ الاستنتاج «اقتراحًا آليًا».'
  ].join('\n');

  // local (offline) quick answers
  function localAnswer(kind) {
    var hd = H(), h = hd.h, out = h('div', { class: 'labans' }), q = QV.trim();
    function need(t) { out.append(h('div', { class: 'labnone', text: t })); return out; }
    function wl(list, n) { var box = h('div'); list.slice(0, n).forEach(function (r) { box.append(row({ r: r }, 'ai')); }); return box; }
    if (kind === 'sound') {
      if (!q) return need('اكتب لفظًا في مربع البحث أولًا.');
      var R = ensureIndex().query(q, { eq: eqOpt(), shifts: shOpt(), lock: lockOn(), maxSubs: shLevel() });
      out.append(h('p', { text: 'اللفظ «' + q + '» موجود في ' + R.total.toLocaleString('ar-EG') + ' كلمة:' }),
        h('ul', null, GROUPS.map(function (g) { return h('li', null, g[1] + ': ' + R.groups[g[0]].length.toLocaleString('ar-EG')); })));
      var ex = R.groups.exact.concat(R.groups.start).map(function (x) { return x.r; });
      if (ex.length) out.append(h('div', { class: 'labsubt', text: 'أول الكلمات المطابقة:' }), wl(ex, 8));
      return out;
    }
    if (kind === 'signs') {
      if (!q) return need('اكتب لفظًا في مربع البحث أولًا.');
      ensureSigns(); var R2 = ensureIndex().query(q, { eq: eqOpt() }), recs = [];
      ['exact', 'start', 'end', 'contains'].forEach(function (g) { R2.groups[g].forEach(function (x) { recs.push(x.r); }); });
      if (!recs.length) return need('لا توجد كلمات تحمل هذا اللفظ.');
      var st = signStats(recs), w = h('div', { class: 'labsigns' });
      st.signs.slice(0, 10).forEach(function (x) { w.append(signChip(x[0], x[1] + ' كلمة', function () { VIEW = 'signs'; openSign(x[0]); })); });
      out.append(h('p', { text: 'أكثر العلامات في ' + recs.length.toLocaleString('ar-EG') + ' كلمة تحمل «' + q + '» (بلا المجموعات التقريبية):' }), w);
      if (st.pairs.length) out.append(h('p', { text: 'أكثر علامتين متتاليتين: ' + st.pairs.slice(0, 5).map(function (x) { return x[0] + ' (' + x[1] + ')'; }).join('، ') }));
      return out;
    }
    if (kind === 'similar') {
      if (!q) return need('اكتب لفظًا في مربع البحث أولًا.');
      var ix = ensureIndex(), isAr = /[؀-ۿ]/.test(q), keys = isAr ? ix.ar : ix.lat, w0 = isAr ? arWeak(arExact(q)) : latWeak(latExact(q));
      if (!w0) return need('لا توجد حروف ساكنة في اللفظ.');
      var same = keys.filter(function (e) { return e.w === w0; });
      out.append(h('p', { text: 'نطقات لها نفس الحروف الساكنة «' + w0 + '» (بعد إهمال حروف العلة وتوحيد طريقة الكتابة): ' + same.length }));
      var ks = h('div', { class: 'labpchs' }); same.slice(0, 40).forEach(function (e) { ks.append(h('button', { class: 'labpch', onclick: function () { VIEW = 'words'; setQ(e.k); } }, h('b', { text: e.k }), h('span', { text: String(e.rs.length) }))); });
      out.append(ks, h('div', { class: 'labnote', text: 'تشابه التركيب الصوتي اقتراح آلي، وليس دليلًا على علاقة.' }));
      return out;
    }
    if (kind === 'common' || kind === 'compare') {
      var a = CMP[0] && hd.byId(CMP[0]), b = CMP[1] && hd.byId(CMP[1]);
      if (!a || !b) return need('اختر كلمتين بزر ⚖ بجانب الكلمات أولًا.');
      ensureSigns(); var C = compareWords(a, b);
      function line(l, v) { return h('div', { class: 'labcmp' }, h('b', { text: l }), h('span', { text: v })); }
      out.append(h('div', { class: 'labsubt', text: 'الصوت' }),
        line('نفس القراءة', C.sound.same_reading ? 'نعم' : 'لا'), line('نفس الحروف بعد توحيد الكتابة', C.sound.same_after_unifying_conventions ? 'نعم' : 'لا'),
        line('نفس الحروف الساكنة', C.sound.same_consonants ? 'نعم' : 'لا'), line('عدد الفروق في الحروف', C.sound.edit_distance == null ? '—' : String(C.sound.edit_distance)),
        h('div', { class: 'labsubt', text: 'الكتابة والعلامات' }),
        line('نفس تسلسل العلامات', C.writing.same_sequence ? 'نعم' : 'لا'), line('نفس الكتابة (الترتيب المكاني)', !C.writing.same_sequence ? 'لا' : (C.writing.arrangement_a && C.writing.arrangement_b) ? (C.writing.same_writing ? 'نعم' : 'لا — الترتيب المكاني مختلف') : 'الترتيب المكاني غير مسجل في المصدر'), line('علامات مشتركة', C.writing.shared_signs.join(' ') || 'لا شيء'),
        line('مجموعات مشتركة', C.writing.shared_runs.join('، ') || 'لا شيء'), line('في الأولى فقط', C.writing.only_a.join(' ') || '—'), line('في الثانية فقط', C.writing.only_b.join(' ') || '—'));
      if (kind === 'compare') out.append(h('div', { class: 'labsubt', text: 'المعنى والمصدر' }),
        line('نفس المعنى في المصدر', C.meaning.identical ? 'نعم' : 'لا'), line('كلمات مشتركة في المعنى', C.meaning.shared_words.join('، ') || 'لا شيء'),
        line('علاقة موثقة في المصدر', C.documented_relation_in_source.join('، ') || 'لا توجد'), line('مراجعاتك', C.your_reviews.join('، ') || 'لا توجد'),
        line('مصدر الأولى', C.a.source), line('مصدر الثانية', C.b.source));
      out.append(h('div', { class: 'labnote', text: 'الاشتراك في صوت أو علامة ليس دليلًا على جذر واحد.' }));
      return out;
    }
    if (kind === 'leads') {
      if (!PAT || PATN !== hd.version()) { out.append(h('div', { class: 'empty', text: 'جاري تحليل الأنماط… لحظات' })); if (!PATBUSY) buildPatterns(function () { AILOC = 'leads'; results(); }); return out; }
      var ids = {}; if (q) { var R3 = ensureIndex().query(q, { eq: eqOpt() }); ['exact', 'start', 'end', 'contains'].forEach(function (g) { R3.groups[g].forEach(function (x) { ids[x.r.i] = 1; }); }); }
      var L = PAT.leadA.concat(PAT.leadB).filter(function (x) { return !q || ids[x.a.i] || ids[x.b.i]; });
      out.append(h('p', { text: (q ? 'مؤشرات مرتبطة بـ«' + q + '»: ' : 'أهم المؤشرات في القاموس كله: ') + L.length.toLocaleString('ar-EG') + ' — اقتراحات آلية فقط' }));
      L.slice(0, 10).forEach(function (x) { out.append(h('div', { class: 'labpair' },
        h('button', { class: 'labpw', text: (x.a._pa || x.a._pl || x.a.t), onclick: function () { openRel(x.a.i); } }), h('span', { class: 'labpt', text: '↔' }),
        h('button', { class: 'labpw', text: (x.b._pa || x.b._pl || x.b.t), onclick: function () { openRel(x.b.i); } }), h('div', { class: 'labmrel', text: x.why }))); });
      if (L.length > 10) out.append(h('button', { class: 'more', text: 'كل المؤشرات في «اكتشاف الأنماط»', onclick: function () { VIEW = 'pat'; results(); } }));
      return out;
    }
    return out;
  }
  var AILOC = null;
  function linkify(text) {   // [#id] → button that opens the word; everything else as plain text
    var hd = H(), h = hd.h, box = h('div', { class: 'labaitext' }), re = /\[#([^\]\s]+)\]/g, last = 0, m;
    text = String(text || '');
    while ((m = re.exec(text))) {
      if (m.index > last) box.append(document.createTextNode(text.slice(last, m.index)));
      var id = m[1], r = hd.byId(id);
      box.append(r ? h('button', { class: 'labref', text: '#' + id, onclick: function (i) { return function () { hd.openDetail(i); }; }(id) }) : document.createTextNode(m[0]));
      last = re.lastIndex;
    }
    if (last < text.length) box.append(document.createTextNode(text.slice(last)));
    return box;
  }
  function aiView(box) {
    var hd = H(), h = hd.h;
    box.append(h('button', { class: 'labback', text: '‹ رجوع', onclick: function () { VIEW = 'words'; results(); } }));
    if (!JS || !SGX || SGN !== hd.version()) { box.append(h('div', { class: 'empty', text: 'جاري التجهيز… لحظة' })); loadJS().then(function () { ensureIndex(); ensureSigns(); results(); }); return; }
    // context
    var ctx = h('div', { class: 'labctx' }, h('div', null, 'اللفظ الحالي: ', h('b', { text: QV.trim() || '—' })));
    var cmp = h('div', { class: 'labcmps' }, 'المقارنة: ');
    CMP.forEach(function (id, k) { var r = id && hd.byId(id); cmp.append(r ? h('button', { class: 'labpw', text: (r._pa || r._pl || r.t) + ' ✕', onclick: function () { CMP[k] = null; if (k === 0) { CMP[0] = CMP[1]; CMP[1] = null; } results(); } }) : h('span', { class: 'labnote', text: k ? '(الثانية)' : '(الأولى)' })); });
    ctx.append(cmp, h('div', { class: 'labnote', text: 'اختر كلمات للمقارنة بزر ⚖ بجانب أي كلمة.' }));
    box.append(ctx);
    // local questions — always available, no internet
    var QS = [['sound', 'ما الكلمات التي تحمل هذا الصوت؟'], ['signs', 'ما أكثر العلامات تكرارًا في هذه الكلمات؟'], ['similar', 'ما الكلمات التي تتشابه في تركيبها الصوتي؟'],
      ['common', 'ما العلامات المشتركة بين الكلمتين؟'], ['compare', 'قارن بين الكلمتين (صوت، كتابة، علامات، معنى)'], ['leads', 'ما العلاقات التي تستحق الدراسة؟']];
    var qb = h('div', { class: 'labqs' });
    QS.forEach(function (x) { qb.append(h('button', { class: 'labq' + (AILOC === x[0] ? ' on' : ''), text: x[1], onclick: function () { AILOC = x[0]; results(); } })); });
    box.append(card('أسئلة جاهزة', 'تُجاب محليًا من بيانات القاموس — تعمل بدون إنترنت', qb));
    if (AILOC) box.append(card(QS.find(function (x) { return x[0] === AILOC; })[1], 'جواب محسوب من القاموس مباشرة', localAnswer(AILOC)));
    // free questions through Claude
    var sec = h('section', { class: 'labg on' }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: 'اسأل المساعد الذكي' }), h('span', { class: 'labsrc', text: 'يحتاج إنترنت' })));
    box.append(sec);
    sampleFn().then(function (S) {
      if (!S) { sec.append(h('div', { class: 'labgd', text: 'الأسئلة الحرة تعمل داخل Claude فقط (تحتاج إنترنت). في هذه النسخة استخدم الأسئلة الجاهزة أعلاه — كل ميزات المختبر الأخرى تعمل بدون إنترنت.' })); return; }
      sec.append(h('div', { class: 'labgd', text: 'يجيب من قاعدة بيانات القاموس فقط، ويذكر رقم كل مدخل ومصدره. لا يخترع كلمات ولا جذورًا ولا نطقًا تاريخيًا ولا قيمًا صوتية.' }));
      var log = h('div', { class: 'labchat' });
      CHAT.forEach(function (m) { log.append(m.role === 'user' ? h('div', { class: 'labmsg me', text: m.content }) : h('div', { class: 'labmsg ai' }, linkify(m.content))); });
      var live = h('div', { class: 'labmsg ai', style: AIBUSY ? '' : 'display:none' }); log.append(live);
      var ta = h('textarea', { rows: '2', dir: 'rtl', placeholder: 'مثال: قارن بين الكلمتين المختارتين، أو ما العلامات التي تحمل صوت «نفر»؟' });
      var send = h('button', { class: 'btn pri', text: AIBUSY ? 'إيقاف' : 'اسأل' });
      send.onclick = function () {
        if (AIBUSY) { if (AICTRL) AICTRL.abort(); return; }
        var text = ta.value.trim(); if (!text) { ta.focus(); return; }
        var ctxTxt = 'سياق الصفحة: اللفظ الحالي في المختبر = «' + (QV.trim() || 'لا يوجد') + '»' + (shOn() ? ' (التبادل الصوتي مفعّل)' : '') +
          (CMP[0] ? '؛ الكلمة المختارة الأولى للمقارنة id=' + CMP[0] : '') + (CMP[1] ? '؛ الثانية id=' + CMP[1] : '') + '.';
        CHAT.push({ role: 'user', content: text });
        var msgs = CHAT.map(function (m, i) { return { role: m.role, content: i === 0 ? AI_RULES + '\n\n' + ctxTxt + '\n\nالسؤال: ' + m.content : (m.role === 'user' && i === CHAT.length - 1 ? ctxTxt + '\n\nالسؤال: ' + m.content : m.content) }; });
        AIBUSY = true; AICTRL = new AbortController(); results();
        S(msgs, { tools: aiTools(), signal: AICTRL.signal, cache: false, modelTier: 'default',
          onText: function (p) { var lv = document.querySelector('.labmsg.ai.live'); if (lv) { lv.textContent = ''; lv.append(linkify(p.text)); } } })
          .then(function (res) { CHAT.push({ role: 'assistant', content: res.text + (res.truncated ? '\n…(الجواب مقطوع)' : '') }); })
          .catch(function (err) {
            var t = err && err.code === 'not_granted' ? 'لم يُسمح باستخدام المساعد في هذه الصفحة.' : err && err.code === 'rate_limited' ? 'كثرت الأسئلة — انتظر قليلًا ثم حاول.' : (err && err.name === 'AbortError') || (err && err.code === 'aborted') ? 'أوقفت الجواب.' : 'تعذّر الحصول على جواب: ' + ((err && err.message) || err);
            CHAT.push({ role: 'assistant', content: (err && err.text ? err.text + '\n\n' : '') + '⚠ ' + t });
          })
          .then(function () { AIBUSY = false; AICTRL = null; results(); });
      };
      live.classList.add('live');
      sec.append(log, h('div', { class: 'labask' }, ta, send));
      if (CHAT.length && !AIBUSY) sec.append(h('button', { class: 'btn', text: 'محادثة جديدة', onclick: function () { CHAT = []; results(); } }));
    });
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
        else sec.append(h('div', { class: 'labrow' }, h('button', { class: 'labmain labqrow', onclick: function () { VIEW = 'words'; COLL = null; setQ(it.q); } },
          h('span', { class: 'labqi', text: '⌕' }), h('span', { class: 'labpa', text: it.q }), it.eq ? h('span', { class: 'labwhy', text: 'مع توحيد ' + it.eq }) : null), h('div', { class: 'labacts' }, del)));
      });
      box.append(sec);
      box.append(h('div', { class: 'row' },
        h('button', { class: 'btn', text: 'إعادة تسمية', onclick: function () {
          closePop(); var inp = h('input', { dir: 'rtl' }); inp.value = c.name;
          var pop = h('div', { id: 'labpop', class: 'labpop', onclick: function (e) { if (e.target === pop) closePop(); } },
            h('div', { class: 'labpopc' }, h('b', { text: 'اسم المجموعة' }), h('div', { class: 'row' }, inp,
              h('button', { class: 'btn pri', text: 'حفظ', onclick: function () { var n = inp.value.trim(); if (!n) { inp.focus(); return; } c.name = n; c.u = Date.now(); hd.save(); closePop(); results(); } })),
              h('button', { class: 'btn', text: 'إلغاء', onclick: closePop })));
          el().append(pop); try { inp.focus(); } catch (e) { }
        } }),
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
  /* ---------- «بطاقة اللفظ» ----------
     One pronunciation on one card, for the user's own study:
       1 every sign spelling of EXACTLY this pronunciation, shown once; identical meanings under it fold into «×n», each with its source
       2 meaning clusters: entries whose source meaning shares the same word (exact word, no stemming, no inference);
         next to each cluster, the signs that ALL its spellings share
       3 very close pronunciations (same letters once ꜣ ꜥ j w y / ا و ي ع and the writing conventions are left aside) —
         a separate tier, closed by default
       4 the user's own conclusion, saved in his notebook as a «فرضية» (never mixed with source data)
     Nothing is merged, chosen or changed: meanings, pronunciations and codes are shown as stored. */
  var ARSTOP = {}; 'من في على الى إلى عن او أو التي الذي الذين ما مع هو هي ذلك هذا هذه كان بين عند ثم قد كل'.split(' ').forEach(function (w) { ARSTOP[w] = 1; });
  // only the weak letters are left aside; every other letter (ḥ ≠ h ≠ ḫ, ب ≠ پ …) must stay exactly the same
  function closeKey(k, isAr) {
    return isAr ? arExact(k).replace(/[اأإآءؤئىويع]/g, '')
      : String(k || '').toLowerCase().normalize('NFC').replace(/i̯/g, '').replace(/[ꜣꜥʾʿʼꞽjiywaeou]/g, '');
  }
  function meanToks(r) {
    var t = mtoks(r); if (t.length) return t;
    var hd = H(), a = String(hd.effAr(r) || '').replace(MARKS, '');
    return a.split(/[^ء-ي]+/).filter(function (w) { return w.length >= 3 && !ARSTOP[w]; });
  }
  function cardData(raw) {
    var ix = ensureIndex(), s = String(raw || '').trim(), isAr = /[؀-ۿ]/.test(s), q = isAr ? arExact(s) : latExact(s);
    var D = { q: q, isAr: isAr, recs: [], spell: [], clusters: [], close: [], nomean: 0 };
    if (!q) return D;
    var keys = isAr ? ix.ar : ix.lat, ck = closeKey(q, isAr), seen = new Set(), cl = [];
    for (var i = 0; i < keys.length; i++) {
      var e = keys[i];
      if (e.k === q) { e.rs.forEach(function (r) { if (!seen.has(r)) { seen.add(r); D.recs.push(r); } }); continue; }
      if (!ck) continue;
      if (e.ck === undefined || e.ckA !== isAr) { e.ck = closeKey(e.k, isAr); e.ckA = isAr; }
      if (e.ck === ck) cl.push(e);
    }
    var cm = new Map();
    cl.forEach(function (e) {
      var rs = e.rs.filter(function (r) { return !seen.has(r); }); if (!rs.length) return;
      var x = cm.get(e.k); if (!x) { x = { k: e.k, n: 0, why: 'حروف ضعيفة' }; cm.set(e.k, x); }
      x.n += rs.length;
    });
    D.close = Array.from(cm.values()).sort(function (a, b) { return b.n - a.n || (a.k < b.k ? -1 : 1); });
    // 1 spellings
    D.spell = writingGroups(D.recs).sort(function (a, b) { return ((a.k === '—') - (b.k === '—')) || b.recs.length - a.recs.length || (a.k < b.k ? -1 : 1); });   // entries with no sign drawing go last
    // 2 clusters by shared word in the source meaning
    var tm = new Map();
    D.recs.forEach(function (r) {
      var ts = meanToks(r); if (!ts.length) { D.nomean++; return; }
      Array.from(new Set(ts)).forEach(function (w) { var a = tm.get(w); if (!a) { a = []; tm.set(w, a); } a.push(r); });
    });
    var bySet = new Map();
    tm.forEach(function (rs, w) {
      if (rs.length < 2) return;
      var sig = rs.map(function (r) { return r.i; }).sort().join(',');
      var c = bySet.get(sig); if (!c) { c = { words: [], recs: rs }; bySet.set(sig, c); } c.words.push(w);
    });
    D.clusters = Array.from(bySet.values()).map(function (c) {
      var withC = c.recs.map(codesOf).filter(function (a) { return a.length; }), shared = [];
      if (withC.length >= 2) shared = Array.from(new Set(withC[0])).filter(function (x) { return withC.every(function (a) { return a.indexOf(x) !== -1; }); });
      var nsp = writingGroups(c.recs).length;
      return { words: c.words.sort(), recs: c.recs, shared: shared, nsp: nsp, nc: withC.length };
    }).sort(function (a, b) { return b.recs.length - a.recs.length || (a.words[0] < b.words[0] ? -1 : 1); });
    return D;
  }
  function meanLines(recs) {   // identical meaning + source folds into one line with ×n
    var hd = H(), m = new Map();
    recs.forEach(function (r) {
      var ar = hd.effAr(r) || '', en = r.e || '', src = hd.srcName(r), k = ar + '\u0001' + en + '\u0001' + src;
      var x = m.get(k); if (!x) { x = { ar: ar, en: en, src: src, r: r, n: 0, mt: hd.isMT(r) }; m.set(k, x); } x.n++;
    });
    return Array.from(m.values());
  }
  function meanEl(x) {
    var h = H().h;
    return h('button', { class: 'lcm', onclick: function () { H().openDetail(x.r.i); } },
      x.ar ? h('div', { class: 'labmn' + (x.mt ? ' mtr' : ''), text: x.ar }) : null,
      x.en ? h('div', { class: 'lcen', text: x.en }) : null,
      h('div', { class: 'lcsrc' }, h('span', { text: x.src }), x.n > 1 ? h('b', { class: 'lcx', text: '×' + x.n.toLocaleString('ar-EG') }) : null));
  }
  function pronsOf(recs, isAr) {   // the card shows the pronunciation in the script that was searched (no Latin under an Arabic search)
    var a = new Set(), l = new Set();
    recs.forEach(function (r) { if (r._pa) a.add(r._pa); if (r._pl) l.add(r._pl); else if (r.t) l.add(r.t); });
    return isAr ? Array.from(a) : Array.from(l);
  }
  function cardView(box) {
    var hd = H(), h = hd.h, S = hd.state();
    var key = 'card\u0001' + QV + '\u0001' + IXN;
    if (!CARD || CARD.k !== key) CARD = { k: key, d: cardData(QV) };
    var D = CARD.d, q = D.q;
    if (CSTACK.length) {
      var prev = CSTACK[CSTACK.length - 1];
      box.append(h('button', { class: 'labback', dir: 'rtl', text: '‹ رجوع إلى «' + prev.q + '»', onclick: function () { CSTACK.pop(); setQ(prev.q, true); var b = el(); if (b) b.scrollTop = prev.top; } }));
    }
    var srcs = new Set(D.recs.map(function (r) { return hd.srcName(r); }));
    box.append(h('div', { class: 'lchead' },
      h('div', { class: 'lcq', dir: D.isAr ? 'rtl' : 'ltr', text: q }),
      h('div', { class: 'lcstat', text: D.recs.length.toLocaleString('ar-EG') + ' مدخل · ' + D.spell.length.toLocaleString('ar-EG') + ' كتابة بالعلامات · ' + srcs.size.toLocaleString('ar-EG') + ' مصدر' }),
      h('div', { class: 'labnote', text: 'تطابق كامل فقط — مفتاح التبادل والقفل لا يغيّران البطاقة. كل شيء معروض كما هو في المصدر.' })));
    if (!D.recs.length) box.append(h('div', { class: 'empty', text: 'لا توجد كلمة نطقها «' + q + '» بالضبط.' }));
    // 1 spellings
    if (D.spell.length) {
      var s1 = h('section', { class: 'labg on' }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: 'الكتابات بالعلامات' }), h('span', { class: 'labgn', text: D.spell.length.toLocaleString('ar-EG') })));
      var n1 = Math.min(D.spell.length, SHOW.c_sp || 8);
      D.spell.slice(0, n1).forEach(function (x) {
        // the drawing shown is an entry that records this writing's arrangement, so the signs keep their original places
        var r0 = (x.lk && x.recs.find(function (r) { return r.h && hd.layoutKey(r) === x.lk; })) || x.recs.find(function (r) { return r.h; }) || x.recs[0], gl = hd.disp(r0), gn = Array.from(gl || '').length;
        var lines = meanLines(x.recs);
        s1.append(h('div', { class: 'lcsp' },
          h('div', { class: 'lcsph' },
            gl && hd.hiero() ? h('div', { class: 'labhi' }, hd.hieroEl('hi', gl, gn <= 3 ? 2.4 : gn <= 6 ? 1.8 : 1.4, 124, r0.h ? r0.mdc : null)) : h('div', { class: 'labhi nog', text: r0.g || 'بدون رسم بالعلامات' }),
            h('div', { class: 'labtx' },
              h('div', { class: 'labpr' }, pronsOf(x.recs, D.isAr).slice(0, 4).map(function (p) { return h('span', { class: D.isAr ? 'labpa' : 'labpl', text: p }); })),
              h('div', { class: 'lcsrc' }, h('span', { text: x.recs.length.toLocaleString('ar-EG') + ' مدخل' }), x.k.indexOf('|') !== -1 ? h('span', { class: 'labwhy', text: 'نفس العلامات بترتيب مكاني مختلف' }) : null)),
            h('button', { class: 'labact', title: 'علاقات هذه الكتابة', 'aria-label': 'علاقات هذه الكتابة', text: '🔗', onclick: function () { openRel(r0.i); } })),
          h('div', { class: 'lcms' }, lines.map(meanEl))));
      });
      if (D.spell.length > n1) s1.append(h('button', { class: 'more', text: 'عرض المزيد (' + (D.spell.length - n1).toLocaleString('ar-EG') + ')', onclick: function () { SHOW.c_sp = n1 + 10; results(); } }));
      box.append(s1);
    }
    // 2 meaning clusters
    if (D.recs.length) {
      var s2 = h('section', { class: 'labg on' }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: 'مجموعات المعنى' }), h('span', { class: 'labgn', text: D.clusters.length.toLocaleString('ar-EG') })));
      s2.append(h('div', { class: 'labgd', text: 'مدخلات يتكرر في معناها (في المصدر) نفس الكلمة بالضبط. ترتيب فقط — لا جذر ولا علاقة مستنتجة. بجانب كل مجموعة: العلامات الموجودة في كل كتاباتها.' }));
      if (!D.clusters.length) s2.append(h('div', { class: 'labgd', text: 'لا توجد كلمة معنى مشتركة بين مدخلين أو أكثر.' }));
      var n2 = Math.min(D.clusters.length, SHOW.c_cl || 8);
      D.clusters.slice(0, n2).forEach(function (c, ci) {
        var op = !!(OPEN['c_cl' + ci + q]);
        var hdr = h('button', { class: 'lccl', onclick: function () { OPEN['c_cl' + ci + q] = op ? 0 : 1; results(); } },
          h('div', { class: 'lcclt' }, h('b', { dir: 'auto', text: c.words.join(' · ') }), h('span', { class: 'lcsrc', text: c.recs.length.toLocaleString('ar-EG') + ' مدخل · ' + c.nsp.toLocaleString('ar-EG') + ' كتابة' }), h('span', { class: 'labgc', text: op ? '▾' : '◂' })),
          c.shared.length ? h('div', { class: 'lcsh' }, h('span', { class: 'lcsrc', text: 'علامات مشتركة:' }), c.shared.map(function (code) { return h('span', { class: 'lcsg' }, hd.signEl(code, hd.glyphOf(code), 30, 28)); }))
            : h('div', { class: 'lcsrc', text: c.nc >= 2 ? 'لا علامة مشتركة بين كل الكتابات' : 'العلامات غير مسجلة لمقارنتها' }));
        var wrap = h('div', { class: 'lcclw' }, hdr);
        if (op) wrap.append(h('div', { class: 'lcms' }, meanLines(c.recs).map(meanEl)));
        s2.append(wrap);
      });
      if (D.clusters.length > n2) s2.append(h('button', { class: 'more', text: 'عرض المزيد (' + (D.clusters.length - n2).toLocaleString('ar-EG') + ')', onclick: function () { SHOW.c_cl = n2 + 10; results(); } }));
      if (D.nomean) s2.append(h('div', { class: 'labgd', text: D.nomean.toLocaleString('ar-EG') + ' مدخل بدون معنى في المصدر.' }));
      box.append(s2);
    }
    // 3 very close pronunciations (separate tier, closed by default)
    var op3 = !!OPEN['c_close'];
    var s3 = h('section', { class: 'labg' + (op3 ? ' on' : '') }, h('button', { class: 'labgh', onclick: function () { OPEN['c_close'] = op3 ? 0 : 1; results(); } },
      h('span', { class: 'labgt', text: 'ألفاظ قريبة جدًا' }), h('span', { class: 'labgn', text: D.close.length.toLocaleString('ar-EG') }), h('span', { class: 'labgc', text: op3 ? '▾' : '◂' })));
    if (op3) {
      s3.append(h('div', { class: 'labgd', text: D.isAr ? 'نفس الحروف بالضبط، ويختلف فقط في الحروف الضعيفة أ إ ا ى و ي ع. اضغط أي لفظ لفتح بطاقته.' : 'نفس الحروف بالضبط، ويختلف فقط في الحروف الضعيفة ꜣ ꜥ j i y w وحروف العلة. اضغط أي لفظ لفتح بطاقته.' }));
      var n3 = Math.min(D.close.length, SHOW.c_close || 20);
      var wr = h('div', { class: 'lcclose' });
      D.close.slice(0, n3).forEach(function (x) { wr.append(h('button', { class: 'lcck', onclick: function () { var b = el(); CSTACK.push({ q: QV.trim(), top: b ? b.scrollTop : 0 }); setQ(x.k, true); if (b) b.scrollTop = 0; } }, h('b', { dir: 'auto', text: x.k }), h('span', { class: 'lcsrc', text: x.n.toLocaleString('ar-EG') + ' · ' + x.why }))); });
      s3.append(wr);
      if (D.close.length > n3) s3.append(h('button', { class: 'more', text: 'عرض المزيد (' + (D.close.length - n3).toLocaleString('ar-EG') + ')', onclick: function () { SHOW.c_close = n3 + 40; results(); } }));
    }
    box.append(s3);
    // 4 the user's own conclusion
    var mine = (S.nb || []).filter(function (n) { return n.p === q && n.k === 'h'; });
    var s4 = h('section', { class: 'labg on lcmine' }, h('div', { class: 'labgh' }, h('span', { class: 'labgt', text: 'استنتاجك' }), h('span', { class: 'labgn', text: mine.length.toLocaleString('ar-EG') })));
    s4.append(h('div', { class: 'labgd', text: 'يُحفظ في «دفتري» كفرضية مع التاريخ، ويدخل في النسخة الاحتياطية. نصك الشخصي، منفصل عن بيانات المصادر.' }));
    mine.sort(function (a, b) { return (b.u || 0) - (a.u || 0); }).forEach(function (n) {
      s4.append(h('div', { class: 'lchyp' }, h('div', { class: 'nbtext', text: n.t }),
        h('div', { class: 'lcsrc' }, h('span', { text: new Date(n.u || n.c).toLocaleDateString('ar-EG') }),
          h('button', { class: 'lcdel', text: 'حذف', onclick: function () {
            if (!confirm('حذف هذا الاستنتاج؟')) return;
            S.nb = S.nb.filter(function (x) { return x.id !== n.id; }); S.nd = (S.nd || []).concat([n.id]); hd.save(); results();
          } }))));
    });
    var ta = h('textarea', { class: 'labeqta', dir: 'rtl', rows: '3', placeholder: 'مثال: القاسم المشترك بين المعاني: الحرارة' });
    s4.append(h('div', { class: 'lcadd' }, ta, h('button', { class: 'btn pri', text: 'حفظ الاستنتاج', onclick: function () {
      var t = ta.value.trim(); if (!t) { hd.toast('النص فارغ'); return; }
      var now = Date.now();
      S.nb = S.nb || []; S.nb.unshift({ id: 'n' + now.toString(36) + Math.random().toString(36).slice(2, 5), k: 'h', t: t, g: 'بطاقة اللفظ', p: q, w: [], s: [], c: now, u: now });
      hd.save(); hd.toast('حُفظ في دفتري'); results();
    } })));
    box.append(s4);
  }
  var CARD = null;

  var COLL = null;

  root.HDLab = {
    open: open, close: close, isOpen: isOpen, index: function () { return ensureIndex(); },
    query: function (q, eq, sh, lock, level) { var lv = level === undefined ? shLevel() : level; return ensureIndex().query(q, { eq: eq ? parseEq(eq) : null, shifts: sh === undefined ? (lv ? parseShifts(shTxt()) : null) : (sh && lv !== 0 ? parseShifts(sh) : null), lock: lock === undefined ? lockOn() : !!lock, maxSubs: lv }); },
    level: function () { return shLevel(); }, setLevel: function (v) { setLevel(v); results(); },
    signs: function () { return loadJS().then(function () { return ensureSigns(); }); }, signStats: signStats, codesOf: codesOf,
    patterns: function () { return new Promise(function (ok) { loadJS().then(function () { ensureIndex(); ensureSigns(); buildPatterns(function () { ok(PAT); }); }); }); },
    compare: function (a, b) { return loadJS().then(function () { ensureSigns(); return compareWords(H().byId(a), H().byId(b)); }); }, tools: function () { return loadJS().then(function () { ensureIndex(); ensureSigns(); return aiTools(); }); },
    card: function (q) { return cardData(q); }, relations: function (id) { return loadJS().then(function () { ensureIndex(); ensureSigns(); return relationsOf(H().byId(id)); }); }, openRel: openRel
  };
})(typeof window !== 'undefined' ? window : this);
