/* Search engine for the hieroglyph dictionary. Pure functions, no DOM: runs in the browser and in node. */
(function (root) {
  'use strict';

  var LAT_MAP = { 'ꜣ': 'a', 'ꜥ': 'a', 'ʾ': 'a', 'ʿ': 'a', 'ʼ': 'a', 'ꞽ': 'i' };

  // Transliteration letters (ꜣ ꜥ ḥ ḫ ẖ š ḳ ṯ ḏ ...) fold to plain a-z so "hwi" finds "ḥwi̯".
  function foldLat(s) {
    s = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    s = s.replace(/[ꜣꜥʾʿʼꞽ]/g, function (c) { return LAT_MAP[c]; });
    return s.replace(/[^a-z0-9]/g, '');
  }

  // Arabic: drop diacritics and tatweel, unify alef / ya / ta marbuta forms.
  function foldAr(s) {
    return String(s || '')
      .replace(/[ً-ٰٟـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[^ء-ي0-9a-z]+/gi, ' ')
      .trim();
  }


  // Arabic-letter reading of an Egyptian transliteration (consonantal; weak letters as ا ي و ع).
  var TR_AR = { 'ꜣ': 'ا', 'ꜥ': 'ع', 'ꞽ': 'ي', 'j': 'ي', 'i': 'ي', 'y': 'يي', 'w': 'و', 'b': 'ب', 'p': 'پ', 'f': 'ف',
    'm': 'م', 'n': 'ن', 'r': 'ر', 'h': 'ه', 'ḥ': 'ح', 'ḫ': 'خ', 'ẖ': 'غ', 's': 'س', 'z': 'ز', 'š': 'ش',
    'q': 'ق', 'ḳ': 'ق', 'k': 'ك', 'g': 'ج', 't': 'ت', 'ṯ': 'ث', 'd': 'د', 'ḏ': 'چ', 'ṭ': 'ط', 'ʾ': 'ا', 'ʿ': 'ع', 'a': 'ا', 'u': 'و', 'e': '', 'o': 'و', 'ỉ': 'ي', 'x': 'خ', 'l': 'ل', 'ṱ': 'ث' };
  function arReading(t) {
    var s = String(t || '').toLowerCase().normalize('NFC');
    var out = '';
    s = s.replace(/i̯/g, 'j').replace(/ı̯/g, 'j');
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === '-' || c === '=' || c === ' ') { out += (c === ' ' ? ' ' : '-'); continue; }
      if (TR_AR[c] !== undefined) out += TR_AR[c];
    }
    return out.replace(/-+/g, '-').replace(/^-|-$/g, '');
  }

  // Plain-letter pronunciation (no diacritics): Latin ("nefer") and Arabic with fatha ("نَفَر").
  // Plain «i» is the reed leaf in the Vygus, Dickson, Android-app and multilingual sources (TLA writes it j / ꞽ): إ, like j.
  // (Before 2026-12-09 it was read ي by mistake; y — the double reed — stays ي.)
  // Egyptologists' convention: an "e" is inserted between consecutive consonants.
  var RL = { 'ꜣ': ['a', 'أ', 1], 'ꜥ': ['a', 'ع', 1], 'ꞽ': ['i', 'إ', 1], 'j': ['i', 'إ', 1], 'i': ['i', 'إ', 1], 'y': ['y', 'ي', 0],
    'w': ['w', 'و', 0], 'b': ['b', 'ب', 0], 'p': ['p', 'پ', 0], 'f': ['f', 'ف', 0], 'm': ['m', 'م', 0], 'n': ['n', 'ن', 0],
    'r': ['r', 'ر', 0], 'h': ['h', 'ه', 0], 'ḥ': ['h', 'ح', 0], 'ḫ': ['kh', 'خ', 0], 'ẖ': ['kh', 'غ', 0], 's': ['s', 'س', 0],
    'z': ['s', 'ز', 0], 'š': ['sh', 'ش', 0], 'q': ['q', 'ق', 0], 'ḳ': ['q', 'ق', 0], 'k': ['k', 'ك', 0], 'g': ['g', 'ج', 0],
    't': ['t', 'ت', 0], 'ṯ': ['tj', 'ث', 0], 'd': ['d', 'د', 0], 'ḏ': ['dj', 'چ', 0], 'ṭ': ['t', 'ط', 0], 'ʾ': ['a', 'ا', 1],
    'ʿ': ['a', 'ع', 1], 'a': ['a', 'ا', 1], 'u': ['u', 'و', 1], 'e': ['e', '', 1], 'o': ['o', 'و', 1],
    'ỉ': ['i', 'إ', 1], 'ı': ['i', 'ي', 1], 'x': ['kh', 'خ', 0], 'l': ['l', 'ل', 0], 'ṱ': ['tj', 'ث', 0] };
  // Source conventions. The MC-style layer (ml_new: Vygus 2018 etc.) writes a = ꜥ, x = ḫ and capitals A H D S T X = ꜣ ḥ ḏ š ṯ ẖ.
  // The text of r.t is never changed; only the reading derived from it uses this table.
  var MDC = { a: 'ꜥ', x: 'ḫ', A: 'ꜣ', H: 'ḥ', D: 'ḏ', S: 'š', T: 'ṯ', X: 'ẖ' };
  function convMdc(t) { return String(t || '').replace(/[aAHDSTXx]/g, function (c) { return MDC[c]; }); }
  // Why a transliteration field cannot be trusted as a pronunciation source (null = fine).
  //  g  : the field holds Gardiner sign codes (columns shifted during extraction)
  //  en : the field holds an English word whose letters a, i were replaced by ꜥ, ỉ (English index of the book)
  //  j  : stray punctuation / single symbol
  //  ph : empty or "_" placeholder
  function pronFlag(r) {
    var t = String(r.t || '').trim();
    if (!t || /^[_\-.?]+$/.test(t)) return r.t === undefined || r.t === '' ? null : 'ph';
    if (/[\u0600-\u06FF]/.test(t)) return null;
    if (/^[A-Z][A-Za-zꜣꜥ]?\d+[A-Za-z]?(?:[-:*]|$)/.test(t) || /^ꜣꜥ\d/.test(t)) return 'g';
    if (/[`\\"<!,]/.test(t) || (t.length === 1 && !/[\p{L}]/u.test(t))) return 'j';
    if (r.ml && /[lvcoeu]/.test(t.toLowerCase().replace(/ꜥ/g, 'a').replace(/ỉ/g, 'i'))) return 'en';
    return null;
  }
  // ml_new (book layer): in multi-word entries only the first transliteration word landed in `t`; the next word(s) are
  // written in MdC at the start of the meaning field (t "ḥtp", e "nTr god's offerings" = ḥtp nṯr). Returns that MdC word or ''.
  function mdcTail(r) {
    if (!r.ml || !r.e || pronFlag(r)) return '';
    var m = String(r.e).match(/^\s*([A-Za-zꜣꜥỉ]+)(?=[\s,;.\/]|$)/); if (!m) return '';
    var w = m[1];
    if (!/^[AaijwbpfmnrhHxXsSqkgtTdDyzꜣꜥỉ]+$/.test(w)) return '';
    return (/[a-z][A-Z]/.test(w) || /^[A-Z]{2,}$/.test(w) || /^[A-Z][a-z]*[A-Z]/.test(w)) ? w : '';
  }
  // Display only: the book layer left runs of Gardiner codes ("D21 - V28 - D36 -") at the end of some meaning fields.
  var CODE_RUN = /(?:\s+(?:[A-Z]|Aa|NL|NU)\d{1,3}[A-Z]?\s*-)+(?:\s*(?:[A-Z]|Aa|NL|NU)\d{1,3}[A-Z]?)?\s*$/;
  function cleanE(r) { var e = String(r.e || ''); if (r.ml) e = e.replace(CODE_RUN, ''); return e.replace(/\s+/g, ' ').trim(); }   // display only: stray double spaces in the source ('sift (flour  etc)')
  function readParts(t, skel) {
    // i̯ (TLA: weak final radical, a glide) keeps its reading ي; it is mapped to «ı» so it is not taken for the reed leaf «i» (إ)
    var s = String(t || '').toLowerCase().normalize('NFC').replace(/i̯/g, 'ı').replace(/ı̯/g, 'ı');
    var words = s.split(/[\s=]+/), res = [];
    words.forEach(function (w) {
      w.split('-').forEach(function (seg) {
        var lat = '', ar = '', prev = null;
        for (var i = 0; i < seg.length; i++) {
          var u = RL[seg.charAt(i)];
          if (!u) continue;
          if (!skel && prev && !prev[2] && !u[2]) { lat += 'e'; ar += 'َ'; }
          lat += u[0]; ar += u[1]; prev = u;
        }
        if (lat) res.push([lat, ar]);
      });
    });
    return res;
  }
  function readLat(t) { return readParts(t).map(function (p) { return p[0]; }).join('-'); }
  function readAr(t) { return readParts(t).map(function (p) { return p[1]; }).join('-'); }

  // Query-side: Persian پ گ چ and Arabic-letter variants collapse to the phonetic classes.
  function normAr(s) { return String(s || '').replace(/پ/g, 'ب').replace(/گ/g, 'ج').replace(/چ/g, 'ذ').replace(/ک/g, 'ك').replace(/ی/g, 'ي'); }

  var TCACHE = new Map(), FECACHE = new Map(), FACACHE = new Map();
  var AR_MARKS = /[\u064B-\u0652\u0670\u0640]/g;
  // Precompute the folded search fields on a record. ar = effective Arabic text.
  function index(r, ar) {
    // stray spaces in the source transliteration ("jnj.t ", "inm  ꜥ") must not hide an entry from exact search
    var tk = String(r.t || '').replace(/\s+/g, ' ').trim(), tc = TCACHE.get(tk);
    if (!tc) {
      tc = {};
      tc._ft = foldLat(tk);
      tc._rd = arReading(tk);
      tc._pl = readLat(tk);
      tc._pa = readAr(tk);
      tc._fr = normAr(tc._rd).replace(/[^ء-ي]/g, '');
      tc._fw = tc._fr.replace(/[اويى]/g, '');
      tc._fp = foldLat(tc._pl);
      tc._xa = tc._pa.replace(AR_MARKS, '');
      tc._xs = readParts(tk, true).map(function (p) { return p[0]; }).join('-');
      tc._xt = tk.toLowerCase().normalize('NFC');
      TCACHE.set(tk, tc);
    }
    r._ft = tc._ft; r._rd = tc._rd; r._pl = tc._pl; r._pa = tc._pa; r._fr = tc._fr; r._fw = tc._fw; r._fp = tc._fp;
    r._cl = r.e ? (/^\[/.test(r.e) ? 0 : 1) : 0;
    // the same meaning text repeats across sources: fold each distinct text once (same result, less work at startup)
    var ek = String(r.e || ''), fe = FECACHE.get(ek); if (fe === undefined) { fe = ' ' + ek.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '; FECACHE.set(ek, fe); }
    r._fe = fe;
    var ak = ar == null ? '' : String(ar), fa = FACACHE.get(ak); if (fa === undefined) { fa = ' ' + foldAr(ak) + ' '; FACACHE.set(ak, fa); }
    r._fa = fa;
    r._fd = ' ' + String(r.d || '').toLowerCase() + ' ';
    r._fg = ' ' + String(r.g || '').toLowerCase().replace(/-/g, ' ') + ' ';
    r._hasAr = !!(ar && String(ar).trim());
    // exact-search fields (the displayed pronunciation, nothing folded or merged)
    r._xa = tc._xa; r._xs = tc._xs; r._xt = tc._xt; // pronunciation fields shared per transliteration string
    return r;
  }

  // Search is by Egyptian PRONUNCIATION only (translation is never searched).
  // Arabic letters are mapped to the folded transliteration alphabet; vowel letters are optional
  // because Egyptian writes few vowels: "جاد" finds ḏd (Djed), "حتب" finds ḥtp.
  var V = '[aijwy]*';
  var AR = {
    'ا': V, 'ء': V, 'و': V, 'ي': V, 'ى': V, 'ئ': V, 'ؤ': V,
    'ع': 'a?', 'غ': 'h', 'ب': '[bp]', 'ت': 't', 'ث': '[ts]', 'ج': '[dgj]', 'ح': 'h', 'خ': 'h',
    'د': 'd', 'ذ': 'd', 'ر': 'r', 'ز': 's', 'س': 's', 'ش': 's', 'ص': 's', 'ض': 'd', 'ط': 't',
    'ظ': 'd', 'ف': '[fp]', 'ق': '[kq]', 'ك': 'k', 'ل': '[rn]', 'م': 'm', 'ن': 'n', 'ه': 'h', 'ة': '[ht]?'
  };
  function arToRe(ar) {
    var out = '';
    for (var i = 0; i < ar.length; i++) {
      var c = ar.charAt(i);
      if (AR[c] !== undefined) out += AR[c];
      else if (/[a-z0-9]/.test(c)) out += c;
    }
    return out.replace(/(\[aijwy\]\*)+/g, V);
  }
  // Latin typed by an Arabic speaker ("jad", "hotep"): same idea, vowels optional, j can be ḏ/g.
  var LAT = { j: '[jdg]', g: '[gj]', c: '[ks]', v: 'f', z: 's', x: 'ks', q: '[kq]', e: V, o: V, u: V, a: V, i: V, y: V, w: '[wu]?' };
  function latToRe(lat) {
    lat = lat.replace(/kh|ch/g, 'h').replace(/sh/g, 's').replace(/th/g, 't').replace(/dj/g, 'd').replace(/ph/g, 'f').replace(/gh/g, 'g');
    var out = '';
    for (var i = 0; i < lat.length; i++) out += LAT[lat.charAt(i)] || lat.charAt(i);
    return out.replace(/(\[aijwy\]\*)+/g, V);
  }
  function mkRe(src, anchor) {
    try { return new RegExp(anchor === 'full' ? '^' + src + '$' : anchor === 'start' ? '^' + src : src); }
    catch (e) { return null; }
  }

  function parseQuery(q) {
    return String(q || '').trim().split(/\s+/).filter(Boolean).map(function (tok) {
      var hasAr = /[؀-ۿ]/.test(tok);
      var ar = hasAr ? foldAr(normAr(tok)) : '';
      var lat = hasAr ? '' : foldLat(tok);
      var src = hasAr ? arToRe(ar) : '';
      var psrc = (!hasAr && lat) ? latToRe(lat) : '';
      return {
        hasAr: hasAr, lat: lat, arExact: hasAr ? ar.replace(/[^ء-ي]/g, '') : '', arWeak: hasAr ? normAr(ar).replace(/[^ء-ي]/g, '').replace(/[اويى]/g, '') : '',
        code: (!hasAr && /^[a-z]{1,2}\d{1,3}[a-z]?$/i.test(tok)) ? tok.toLowerCase() : null,
        reFull: mkRe(src || psrc, 'full'), reStart: mkRe(src || psrc, 'start'), reAny: mkRe(src || psrc, 'any'),
        ok: !!(src || psrc)
      };
    }).filter(function (t) { return t.ok; });
  }

  function scoreToken(r, t) {
    var s = 0, f = r._ft;
    if (t.lat) {                       // exact letters typed: best ranking
      if (f === t.lat || r._fp === t.lat) s = 100;
      else if (f === t.lat + 'w' || f === t.lat + 'y' || r._fp === t.lat + 'w') s = 94;
      else if (f.indexOf(t.lat) === 0 || r._fp.indexOf(t.lat) === 0) s = 85;
      else if (f.indexOf(t.lat) !== -1 || r._fp.indexOf(t.lat) !== -1) s = 55;
    }
    if (t.arExact) {                   // exact Arabic letters of the stored reading
      if (r._fr === t.arExact) s = 100;
      else if (t.arWeak && r._fw === t.arWeak) s = 96;          // same consonants (ا و ي ignored)
      else if (r._fr.indexOf(t.arExact) === 0) s = 88;
      else if (t.arWeak && r._fw.indexOf(t.arWeak) === 0) s = 80;
      else if (r._fr.indexOf(t.arExact) !== -1) s = 58;
    }
    if (!s && t.reFull) {              // phonetic (Arabic letters, or loose Latin)
      if (t.reFull.test(f)) s = 90;
      else if (t.reStart.test(f)) s = 70;
      else if (t.reAny.test(f)) s = 40;
    }
    if (t.code && r._fg.indexOf(' ' + t.code + ' ') !== -1) s = Math.max(s, 95);
    return s;
  }

  // Every query word must match somewhere; results are ranked by best-field scores.
  function searchApprox(list, q) {
    var hq = String(q || '').replace(/[^\u{13000}-\u{1342F}]/gu, '');
    if (hq) {
      return list.filter(function (r) { return r.h && r.h.indexOf(hq) !== -1; })
        .sort(function (a, b) { return (a.h.indexOf(hq) === 0 ? 0 : 1) - (b.h.indexOf(hq) === 0 ? 0 : 1) || a.h.length - b.h.length; });
    }
    var toks = parseQuery(q);
    if (!toks.length) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i], tot = 0, ok = true;
      for (var k = 0; k < toks.length; k++) {
        var s = scoreToken(r, toks[k]);
        if (!s) { ok = false; break; }
        tot += s;
      }
      if (ok) {
        if (toks.length === 1 && toks[0].hasAr && toks[0].arExact.length > 1 && r._fa.indexOf(' ' + foldAr(toks[0].arExact) + ' ') !== -1) tot += 8;
        tot += (r.h ? 6 : 0) + (r.o ? 5 : 0) + (r._cl ? 2 : 0) + (r.y === 'entity_name' || r.y === 'verb' || r.y === 'substantive' ? 1 : 0) - r._ft.length * 0.05;
        out.push([tot, r]);
      }
    }
    out.sort(function (a, b) { return b[0] - a[0] || a[1]._ft.length - b[1]._ft.length; });
    return out.map(function (x) { return x[1]; });
  }


  /* ---------- EXACT search (default) ----------
     The typed letters must appear as one unbroken sequence, in the same order, in a field of the word, and only in a
     field of the SAME writing system as the query. No letter is replaced by a similar one and no vowel letter is optional.
       Arabic letters  -> Arabic pronunciation shown on the card (the fatha that is only added between two consonants is ignored)
       Latin ascii     -> Latin pronunciation shown on the card, its consonant skeleton (added "e" removed), the transliteration as written
       Latin with special letters (ḥ ꜣ š ...) -> transliteration as written only
       Gardiner code   -> whole code (D2 does not match D21)
       Hieroglyphs     -> the sign string
     Only shape variants are unified in the query: alef forms آ ٱ -> ا (but أ, إ and ا stay three different letters), ى/ی -> ي, ک -> ك, diacritics, tatweel. */
  var AR_OK = /[ء-يپچگ-]/g;
  function exactQuery(q) {
    var s = String(q || '').trim();
    var hq = s.replace(/[^\u{13000}-\u{1342F}]/gu, '');
    if (hq) return [{ kind: 'hg', q: hq }];
    return s.split(/\s+/).filter(Boolean).map(function (tok) {
      if (/[؀-ۿ]/.test(tok)) {
        var a = tok.replace(AR_MARKS, '').replace(/[آٱ]/g, 'ا').replace(/[ىی]/g, 'ي').replace(/ک/g, 'ك').match(AR_OK);
        return a ? { kind: 'ar', q: a.join('') } : null;
      }
      var l = tok.toLowerCase().normalize('NFC');
      if (/[^\x00-\x7F]/.test(l)) return { kind: 'sp', q: l };
      var al = l.replace(/[^a-z0-9\-]/g, '');
      if (!al && !l) return null;
      return { kind: 'lat', q: al, raw: l, code: /^[a-z]{1,2}\d{1,3}[a-z]?$/.test(l) ? l : null };
    }).filter(Boolean);
  }
  var LOCK = false; // whole-pronunciation mode: the field must equal the typed letters (hyphens ignored), nothing added
  /* Match tiers (lower is better), always kept apart in the result order:
       1 = exact     the searched field is exactly the typed letters (hyphens between parts ignored)
       2 = prefix    the field starts with the typed letters and continues after them
       3 = contains  the typed letters appear later in the field (middle or end)
     The tier only orders results; which words match is unchanged (same unbroken letter sequence as before). */
  function tierOf(field, q, p) {
    if (field === q || field.replace(/-/g, '') === q.replace(/-/g, '')) return 1;
    return p === 0 ? 2 : 3;
  }
  function fieldScore(field, q, pen) {
    if (!q) return null;
    if (LOCK) return field.replace(/-/g, '') === q.replace(/-/g, '') ? { s: 100 - pen, p: 0, tier: 1, pen: pen, fl: field.length } : null;
    var p = field.indexOf(q);
    if (p === -1) return null;
    var tier = tierOf(field, q, p);
    return { s: (tier === 1 ? 100 : tier === 2 ? 90 : 70 - Math.min(p, 20) * 0.5) - pen, p: p, tier: tier, pen: pen, fl: field.length };
  }
  // better(x, y): x is a better match than y — tier first, then earlier position, then field priority.
  function better(x, y) { return !y || x.tier < y.tier || (x.tier === y.tier && (x.p < y.p || (x.p === y.p && x.pen < y.pen))); }
  function matchToken(r, t) {
    var best = null, f = null;
    function take(x, name) { if (x && better(x, best)) { best = x; f = name; } }
    if (t.kind === 'hg') {
      var p = r.h ? (LOCK ? (r.h === t.q ? 0 : -1) : r.h.indexOf(t.q)) : -1;
      if (p !== -1) take({ s: r.h === t.q ? 100 : p === 0 ? 90 : 70, p: p, tier: r.h === t.q ? 1 : p === 0 ? 2 : 3, pen: 0, fl: r.h.length }, 'hg');
    }
    else if (t.kind === 'ar') take(fieldScore(r._xa, t.q, 0), 'pa');
    else if (t.kind === 'sp') take(fieldScore(r._xt, t.q, 0), 't');
    else {
      take(fieldScore(r._pl, t.q, 0), 'pl');
      take(fieldScore(r._xs, t.q, 1), 'sk');
      take(fieldScore(r._xt, t.raw, 2), 't');
      if (t.code && r._fg.indexOf(' ' + t.code + ' ') !== -1) {
        var g = r._fg.trim(), cp = r._fg.indexOf(' ' + t.code + ' ');
        take({ s: 95, p: cp, tier: g === t.code ? 1 : cp === 0 ? 2 : 3, pen: 0, fl: g.length }, 'code');
      }
    }
    // lit 0 = the transliteration as written is itself the typed letters (preferred over a match through the reading only)
    var lit = (t.kind === 'lat' && r._xt === t.raw) || (t.kind === 'sp' && r._xt === t.q) ? 0 : 1;
    return best ? { s: best.s, p: best.p, f: f, len: t.q.length, tier: best.tier, pen: best.pen, fl: best.fl, lit: lit } : null;
  }
  // Stable, fixed order: tier (1 exact, 2 prefix, 3 contains) → position of the match → field priority →
  // shorter field → has hieroglyphs → not an old entry → shorter transliteration → id. Never random.
  function cmpHit(a, b) {
    var x = a[0], y = b[0];
    return (x.tier - y.tier) || (x.p - y.p) || (x.pen - y.pen) || (x.lit - y.lit) || (x.fl - y.fl)
      || ((a[1].h ? 0 : 1) - (b[1].h ? 0 : 1)) || ((a[1].o ? 1 : 0) - (b[1].o ? 1 : 0))
      || ((a[1]._ft || '').length - (b[1]._ft || '').length) || idCmp(a[1].i, b[1].i);
  }
  function idCmp(a, b) { var x = +a, y = +b; return (x === x && y === y && x !== y) ? x - y : (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0); }
  function searchExact(list, q) {
    var toks = exactQuery(q);
    if (!toks.length) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i], first = null, ok = true, key = { tier: 0, p: 0, pen: 0, fl: 0, lit: 0 };
      for (var k = 0; k < toks.length; k++) {
        var m = matchToken(r, toks[k]);
        if (!m) { ok = false; break; }
        // several words typed: the entry's tier is its weakest word's tier
        key.tier = Math.max(key.tier, m.tier); key.p += m.p; key.pen += m.pen; key.fl += m.fl; key.lit += m.lit;
        if (!first) first = m;
      }
      if (ok) { r._mt = first; r._tier = key.tier; out.push([key, r, i]); }
    }
    out.sort(cmpHit);
    return out.map(function (x) { return x[1]; });
  }
  function search(list, q, mode, lock) {
    if (mode === 'approx') return searchApprox(list, q);
    LOCK = !!lock;
    try { return searchExact(list, q); } finally { LOCK = false; }
  }

  var api = { tierOf: tierOf, cleanE: cleanE, mdcTail: mdcTail, convMdc: convMdc, pronFlag: pronFlag, searchApprox: searchApprox, searchExact: searchExact, readLat: readLat, readAr: readAr, arReading: arReading, foldLat: foldLat, foldAr: foldAr, index: index, search: search, parseQuery: parseQuery };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HieroEngine = api;
})(typeof window !== 'undefined' ? window : this);
