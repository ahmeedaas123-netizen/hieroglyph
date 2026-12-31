/* Hieroglyph dictionary UI. Data: words.json (records: i id, t translit, h hieroglyphs, g Gardiner codes,
   y type, e English, a Arabic, d German, w reference, o obsolete). Personal state (favorites, history,
   added words, edited Arabic) is saved per person via the db capability, with localStorage as a fallback. */
(function () {
  'use strict';
  var E = window.HieroEngine;

  var TYPES = {
    substantive: 'اسم', verb: 'فعل', adjective: 'صفة', preposition: 'حرف جر', pronoun: 'ضمير', adverb: 'ظرف',
    particle: 'أداة', numeral: 'عدد', entity_name: 'اسم علم', epitheton_title: 'لقب', interjection: 'تعجّب',
    root: 'جذر', undefined: 'غير محدد'
  };
  var FS = [0.9, 1, 1.15, 1.3];
  var PAGE = 60;

  /* ---------- tiny DOM helper ---------- */
  function h(tag, props) {
    var e = document.createElement(tag);
    if (props) {
      for (var k in props) {
        var v = props[k];
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
        else if (v !== false && v != null) e.setAttribute(k, v);
      }
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) { c.forEach(function (x) { if (x) e.append(x.nodeType ? x : document.createTextNode(x)); }); }
      else e.append(c.nodeType ? c : document.createTextNode(c));
    }
    return e;
  }
  function $(id) { return document.getElementById(id); }
  var HIERO_OK = true;
  function detectHiero() {
    try {
      var c = document.createElement('canvas'); c.width = c.height = 48;
      var x = c.getContext('2d'); x.textBaseline = 'top'; x.font = '32px "Noto Sans Egyptian Hieroglyphs","Segoe UI Historic","Apple Symbols",serif';
      function snap(ch) { x.clearRect(0, 0, 48, 48); x.fillStyle = '#000'; x.fillText(ch, 4, 4); return c.toDataURL(); }
      var a1 = snap('\u{13080}'), a2 = snap('\u{13000}'), a3 = snap('\u{131B2}');
      return !(a1 === a2 && a2 === a3);
    } catch (e) { return true; }
  }
  function glyphLen(s) { return Array.from(s || '').length; }

  var toastTimer;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.style.display = 'none'; }, 2200);
  }

  /* ---------- personal state ---------- */
  var S = { fav: [], hist: [], words: [], edits: {}, ok: [], known: [], srs: {}, nb: [], nl: [], nd: [], fs: 1, theme: 'saqqara', sg: {}, arx: {}, dr: {}, lr: {}, lc: [] };
  var FILTER = 'all';
  var MEAN = false;   // separate mode: search the Arabic / English meaning instead of the pronunciation
  var LOCKW = false;   // 🔒 whole-pronunciation lock: only words whose pronunciation is exactly the typed letters
  try { LOCKW = localStorage.getItem('hd_lock') === '1'; } catch (e) {}
  var APPROX = false;   // default: exact letter-sequence matching; true = old similarity search
  var storeRef = null, storeKind = 'none', lastSaved = '', saving = false, saveTimer = null;

  function snapshotState() {
    return JSON.stringify({ fav: S.fav, hist: S.hist, words: S.words, edits: S.edits, ok: S.ok, known: S.known, srs: S.srs, nb: S.nb, nl: S.nl, nd: S.nd, fs: S.fs, theme: S.theme, sg: S.sg, arx: S.arx, dr: S.dr, lr: S.lr, lc: S.lc, lsh: S.lsh, lshOn: S.lshOn, lshLv: S.lshLv, llock: S.llock });
  }
  function loadLocal() {
    try {
      var t = localStorage.getItem('hdict.v1');
      if (t) { var d = JSON.parse(t); mergeInto(d, true); }
    } catch (e) { /* storage may be unavailable */ }
  }
  function uniq(a) { return Array.from(new Set(a)); }
  function mergeInto(d, localFirst) {
    S.fav = uniq((d.fav || []).concat(S.fav));
    S.hist = uniq((d.hist || []).concat(S.hist)).slice(0, 40);
    var have = {}; S.words.forEach(function (w) { have[w.i] = 1; });
    (d.words || []).forEach(function (w) { if (w && w.i && !have[w.i]) S.words.push(w); });
    S.edits = Object.assign({}, S.edits, d.edits || {});
    S.ok = uniq((d.ok || []).concat(S.ok));
    S.known = uniq((d.known || []).concat(S.known));
    S.srs = Object.assign({}, d.srs || {}, S.srs || {});
    mergeNotebook(d);
    S.arx = Object.assign({}, S.arx, d.arx || {});
    S.dr = Object.assign({}, d.dr || {}, S.dr);
    S.sg = Object.assign({}, d.sg || {}, S.sg);
    // lab: relation reviews {key: {s:'c'|'r', t}} and study collections [{id, name, items, u, del}] — newest change wins
    var lr = Object.assign({}, S.lr || {}); Object.keys(d.lr || {}).forEach(function (k) { var x = d.lr[k]; if (x && (!lr[k] || (x.t || 0) > (lr[k].t || 0))) lr[k] = x; }); S.lr = lr;
    var lc = {}; (S.lc || []).forEach(function (c) { lc[c.id] = c; }); (d.lc || []).forEach(function (c) { if (c && c.id && (!lc[c.id] || (c.u || 0) > (lc[c.id].u || 0))) lc[c.id] = c; });
    S.lc = Object.keys(lc).map(function (k) { return lc[k]; });
    if (typeof d.lsh === 'string' && typeof S.lsh !== 'string') S.lsh = d.lsh;   // the lab's sound-shift table
    if (typeof d.lshOn === 'boolean' && typeof S.lshOn !== 'boolean') S.lshOn = d.lshOn;
    if (typeof d.llock === 'boolean' && typeof S.llock !== 'boolean') S.llock = d.llock;
    if (typeof d.lshLv === 'number' && typeof S.lshLv !== 'number') S.lshLv = d.lshLv;   // the lab's sound-shift level
    if (d.theme && THEMES[d.theme]) S.theme = d.theme;
    if (typeof d.fs === 'number' && d.fs >= 0 && d.fs < FS.length) S.fs = d.fs;
  }
  /* personal notebook: notes (n) / hypotheses (h), linked to words and signs, plus word-to-word links.
     Stored only in the user's own state; never mixed into the source data. */
  function mergeNotebook(d) {
    var del = uniq((d.nd || []).concat(S.nd || [])); S.nd = del;
    var by = {}; (S.nb || []).forEach(function (n) { by[n.id] = n; });
    (d.nb || []).forEach(function (n) { if (n && n.id && (!by[n.id] || (n.u || 0) > (by[n.id].u || 0))) by[n.id] = n; });
    S.nb = Object.keys(by).map(function (k) { return by[k]; }).filter(function (n) { return del.indexOf(n.id) === -1; });
    var lk = {}; (S.nl || []).concat(d.nl || []).forEach(function (l) { if (l && l.a && l.b) lk[l.a + '|' + l.b + '|' + (l.l || '')] = l; });
    S.nl = Object.keys(lk).map(function (k) { return lk[k]; });
  }
  function scheduleSave() { DV++; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 700); }
  async function flush() {
    var s = snapshotState();
    if (s === lastSaved) return;
    if (saving) { scheduleSave(); return; }
    saving = true;
    try {
      try { localStorage.setItem('hdict.v1', s); } catch (e) { /* ignore */ }
      if (storeRef) await storeRef.set(JSON.parse(s));
      lastSaved = s;
    } catch (e) {
      toast('تعذّر الحفظ السحابي، الحفظ على هذا الجهاز فقط');
    } finally { saving = false; }
  }
  async function initCloud() {
    if (typeof claude === 'undefined' || !claude || !claude.use) return;
    try {
      var got = await Promise.all([claude.use('user'), claude.use('db')]);
      var user = got[0], db = got[1];
      if (!user || !db) return;
      var id = await user.id();
      if (!id) return;
      var ref = db.collection('data/users/' + id).doc('state');
      var snap = await ref.get();
      if (snap.exists) { mergeInto(snap.data() || {}, false); }
      storeRef = ref; storeKind = 'db';
      applyFs(); applyTheme(); rebuildUser(); render();
      scheduleSave();
    } catch (e) { /* stay local */ }
  }
  var THEMES = { saqqara: 'سقارة (الأصلي)', alabaster: 'المرمر (فاتح)', ka: 'كا (داكن)' };
  var THEME_COLOR = { saqqara: '#e4b04a', alabaster: '#e0e0e0', ka: '#90a4ae' };
  function applyTheme() {
    var t = THEMES[S.theme] ? S.theme : 'saqqara';
    if (t === 'saqqara') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('hdict.theme', t === 'saqqara' ? '' : t); } catch (e) { /* ignore */ }
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', THEME_COLOR[t]);
  }
  function applyFs() { document.documentElement.style.setProperty('--fs', String(FS[S.fs] || 1)); }

  /* ---------- data ---------- */
  var ALL = [], BYID = new Map(), BROWSE = [];
  /* Writings for entries whose source record has no hieroglyph string (hx, from ha.json, never replaces h):
     s='a' = most frequent writing attested for the same TLA id in the TLA v18/v19 sentence corpora */
  function disp(r) { return r.h || r.hx || ''; }
  var XF2 = null, XF2SRC = null, WMLATE = {}, LEMA = [], AEDSPSRC = null;
  var LEMQ = [], WDSRC = null, LEMQF = {}, LXSRC = null, BAAR = null, BASRC = null; var LEMO = [], ORSRC = null, LEMT = [], TNSRC = null, TNMT = null; var TLASRC = null, AAEWSRC = null, HRWSRC = null, MLSRC = null, VGSRC = null, DKSRC = null, DKMT = null, VEGASRC = null, VEGAMT = null, PNSRC = null, PNMT = null;
  var VGREP = null, VGMT = null;   // report of the Vygus 2018 import: { file, added, dup, ex, noGlyph }
  var HXLEM = 'كتابة من قائمة TLA Lemmata 2024 (مصدر المدخل نفسه)';
  var HXLX = 'كتابة من قائمة كلمات TLA الحالية (v19، واجهة LexFCS) — الشكل المعجمي للكلمة نفسها';
  var HXKK = 'كتابة من ويكيقاموس (Wiktionary) المصري القديم، مطابقة بالنطق'; var KKSRC = null, KKSV = {}, WMSRC = null;
  var HXAED = 'كتابة مشهودة لنفس الكلمة في AED (Ancient Egyptian Dictionary، مستخرجة من نصوص TLA)', HXX = 'كتابة الكلمة نفسها (نفس النطق والمعنى) في مدخل آخر بالقاموس';
  function hxLabel(r) { return r.hs && r.hs.src === 'aed' ? HXAED : r.hs && r.hs.src === 'x' ? HXX : r.hs && r.hs.src === 'lx' ? HXLX : r.hs && r.hs.src === 'kk' ? HXKK : r.hs && r.hs.src === 'lem' ? HXLEM : HXLABEL; }
  var HXLABEL = 'كتابة مشهودة في نصوص TLA (v18/v19) — ليست كتابة المعجم';

  /* ---------- documentation of the Arabic translation ----------
     Original source data (words.json: t h g y e d w o s, and `a` = the Arabic text as first added) is never changed.
     Provenance of the base Arabic text comes from ar_meta.json (separate file). Everything the user records lives in
     the personal state S.arx[id] = { m method, src source, st status, ref reference, note, ts date, prev [older texts] }. */
  var TRG = {}; var META = null, MT1 = new Set(), MT2 = new Set(); var MT3 = new Set(), MT4 = new Set(), MT5 = new Set(), MT6 = new Set(), MT7 = new Set(); var EXTSRC = null, USRSRC = null, BKSRC = null, LEMSRC = null, APPSRC = null; var BK_ON = false; /* book word-image layer disabled at the user's request; backup: backup_bk/ */
  var METHODS = { machine: 'ترجمة آلية', human: 'ترجمة بشرية', academic: 'من مصدر أكاديمي', unknown: 'مصدر غير موثق' };
  var STATUS = { unreviewed: 'غير مراجعة', inreview: 'قيد المراجعة', reviewed: 'مراجعة', confirmed: 'مؤكدة بمصدر' };
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function arxOf(id) { return S.arx[id] || {}; }
  function baseProv(r) {
    var g = META && META.groups;
    if (TRG[r.i] && g && g[TRG[r.i]]) return g[TRG[r.i]];
    if (r.as && r.sx === 't') return { m: 'academic', src: 'الترجمة العربية الواردة في قائمة كلمات Thesaurus Linguae Aegyptiae (TLA)', date: '2026-12-07' };
    if (MT7.has(r.i) && g && g.mt7) return g.mt7;
    if (MT6.has(r.i) && g && g.mt6) return g.mt6;
    if (MT5.has(r.i) && g && g.mt5) return g.mt5;
    if (MT4.has(r.i) && g && g.mt4) return g.mt4;
    if (MT3.has(r.i) && g && g.mt3) return g.mt3;
    if (MT2.has(r.i) && g && g.mt2) return g.mt2;
    if (MT1.has(r.i) && g && g.mt1) return g.mt1;
    return (g && g.unk) || { m: 'unknown', src: 'مصدر غير موثق', date: null };
  }
  /* what is known about the Arabic text shown for record r */
  function prov(r) {
    var a = arxOf(r.i), edited = Object.prototype.hasOwnProperty.call(S.edits, r.i), b = r.u ? null : baseProv(r);
    return {
      m: a.m || (r.u || edited ? 'human' : b.m),
      src: a.src || (r.u ? 'إضافة شخصية' : edited ? 'تعديل شخصي من المستخدم' : b.src),
      date: a.ts || ((r.u || edited) ? null : b.date),
      dateLabel: a.ts ? 'آخر تعديل أو مراجعة' : 'تاريخ الإعداد',
      st: a.st || (isOk(r.i) ? 'reviewed' : 'unreviewed'),
      ref: a.ref || '', note: a.note || '', prev: a.prev || [],
      edited: edited, base: b
    };
  }
  function provLabel(p) { return p.m === 'unknown' ? 'مصدر غير موثق' : METHODS[p.m]; }
  function syncOk(id, st) {
    var k = S.ok.indexOf(id), want = (st === 'reviewed' || st === 'confirmed');
    if (want && k === -1) S.ok.push(id); else if (!want && k !== -1) S.ok.splice(k, 1);
  }
  function pushPrev(id, text) {
    var a = S.arx[id] = S.arx[id] || {};
    a.prev = (a.prev || []).concat([{ t: String(text || ''), ts: todayStr() }]).slice(-5);
  }

  function effAr(r) { return Object.prototype.hasOwnProperty.call(S.edits, r.i) ? S.edits[r.i] : r.a; }
  var INDEXING = false, LOADED = false;   // LOADED: every layer is in ALL (lab index waits for it)
  function reindex(r) {
    DV++;
    r._ix = 1;
    var t0 = r.t;
    /* Hierowords / Vygus-2008 entries keep their transliteration only in the source encoding (r.tl, MdC: A=ꜣ a=ꜥ H=ḥ x=ḫ …).
       Without a converted form they could not be found by pronunciation. Index a converted copy; r.t / r.tl stay untouched. */
    var tlx = (!String(t0 || '').trim() && r.hf && r.tl && !r.ar && !r.im) ? E.convMdc(String(r.tl).trim()) : '';
    if (tlx) r.t = tlx;
    r._tlx = tlx ? 1 : 0;
    var pf = ((r.im && !r.vga) || r.ar) ? null : E.pronFlag(r);
    r._pf = pf; r._pt = pf ? '' : E.mdcTail(r);
    if (r.ml && !pf && t0) r.t = E.convMdc(t0);   /* source convention (a=ꜥ, x=ḫ, capitals); r.t itself is never changed */
    if (BAAR && BAAR[r.i]) r.ba = BAAR[r.i];
    E.index(r, r.ba ? (effAr(r) || '') + ' ' + r.ba : effAr(r));
    if (r.t !== t0) { r.t = t0; r._xt = String(tlx ? r.tl : t0).replace(/\s+/g, ' ').trim().toLowerCase().normalize('NFC'); }
    if (pf && pf !== 'ph') { r._pl = ''; r._pa = ''; r._xs = ''; r._xa = ''; r._xt = ''; r._fr = ''; r._fw = ''; r._ft = ''; r._fp = ''; r._rd = ''; }
    if ((r.im && !r.vga) || r.ar) { /* book entries and user-typed Arabic pronunciations: the pronunciation is the book's own Arabic, searched as written */
      var p = String(r.t || ''); r._pl = ''; r._pa = p; r._xa = p.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[آٱ]/g, 'ا').replace(/[ىی]/g, 'ي').replace(/ک/g, 'ك').replace(/[^ء-ي\u067E\u0686\u06AF]/g, '');
      var _xf = r._xa.replace(/[أإ]/g, 'ا');
      r._fr = _xf.replace(/[^ء-ي]/g, ''); r._fw = r._fr.replace(/[اويى]/g, ''); r._ft = _xf; r._xt = _xf; r._xs = ''; r._fp = '';
    }
  }
  function addUserRecord(w) {
    var r = { i: w.i, t: w.t || '', h: w.h || '', g: '', y: w.y || '', e: w.e || '', a: w.a || '', u: 1 };
    reindex(r); ALL.push(r); BYID.set(r.i, r); return r;
  }
  function rebuildUser() {
    // add user words missing from ALL; refresh edited records
    S.words.forEach(function (w) { if (!BYID.has(w.i)) addUserRecord(w); });
    Object.keys(S.edits).forEach(function (id) { var r = BYID.get(id); if (r) reindex(r); });
    Object.keys(S.dr || {}).forEach(function (id) { var r = BYID.get(id), v = S.dr[id]; if (r && r.n === 6) applyDr(r, v, false); });
  }
  /* pronunciation / meaning typed by the user for a drawing-only entry (layer n=6); stored in S.dr, source data untouched */
  function applyDr(r, v, doBrowse) {
    r.t = v.t || ''; r.ar = r.t ? 1 : 0; r.a = v.a || ''; r.e = v.e || ''; r.y = v.y || ''; r.yt = v.yt || '';
    reindex(r);
    if (doBrowse !== false && typeof BROWSE !== 'undefined' && r.a && BROWSE.indexOf(r) < 0) BROWSE.push(r);
  }
  function editDraw(r) {
    var cur = S.dr[r.i] || {}; var yt = h('input', { placeholder: 'نوع الكلمة كما هو في المصدر (نقل حرفي)، مثل: اسم جمع' }); yt.value = cur.yt || '';
    var t = h('input', { dir: 'rtl', placeholder: 'النطق الهيروغليفي بالحروف العربية، مثل: حتب' }); t.value = cur.t || '';
    var a = h('textarea', { placeholder: 'الترجمة العربية' }); a.value = cur.a || '';
    var e = h('input', { class: 'ltr', dir: 'ltr', placeholder: 'English (optional)' }); e.value = cur.e || '';
    var y = h('select', null, h('option', { value: '', text: 'النوع (اختياري)' }),
      Object.keys(TYPES).filter(function (k) { return k !== 'undefined'; }).map(function (k) { return h('option', { value: k, text: TYPES[k] }); })); y.value = cur.y || '';
    openModal([
      h('h2', { text: 'النطق والترجمة' }),
      h('div', { class: 'note ltr', style: 'direction:ltr;text-align:left', text: r.g || '' }),
      h('label', { text: 'النطق الهيروغليفي (بالحروف العربية)' }), t,
      h('label', { text: 'الترجمة العربية' }), a,
      h('label', { text: 'الترجمة الإنجليزية' }), e,
      h('label', { text: 'نوع الكلمة (للتصنيف)' }), y,
      h('label', { text: 'نوع الكلمة كما هو في المصدر (نقل حرفي)' }), yt,
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', text: 'حفظ', onclick: function () {
          var v = { t: t.value.trim(), a: a.value.trim(), e: e.value.trim(), y: y.value, yt: yt.value.trim() };
          if (!v.t && !v.a && !v.e && !v.y && !v.yt) delete S.dr[r.i]; else S.dr[r.i] = v;
          if (v.a) { var x = S.arx[r.i] = S.arx[r.i] || {}; x.m = 'human'; x.src = 'أدخلها المستخدم'; x.ts = todayStr(); }
          applyDr(r, v);
          scheduleSave(); closeModal(); showDetail(r.i); render(); toast('تم الحفظ');
        } }),
        h('button', { class: 'btn', text: 'إلغاء', onclick: closeModal }))
    ]);
    setTimeout(function () { t.focus(); }, 50);
  }
  var PF = {};
  function expand(X) {
    var mg = X.mg, ntp = X.ntp;
    (X.w || []).forEach(function (r) {
      if (mg && r.mdc === undefined && r.g !== undefined) r.mdc = r.g;
      if (ntp && r.nt) r.nt = r.nt.charAt(0) === '!' ? r.nt.slice(1) : ntp + r.nt;
    });
    return X.w || [];
  }
  async function pushChunks(arr) {
    for (var i = 0; i < arr.length; i += 2500) {
      var e = Math.min(arr.length, i + 2500);
      for (var j = i; j < e; j++) { var r = arr[j]; if (BYID.has(r.i)) continue; reindex(r); ALL.push(r); BYID.set(r.i, r); }
      await new Promise(function (ok) { setTimeout(ok, 0); });
    }
  }
  async function loadData() {
    var res0 = fetch('words.json');
    ['ar_meta.json', 'ha.json', 'tla_new.json', 'ext_new.json', 'usr_new.json', 'lem_new.json', 'kk_new.json', 'wm_new.json', 'cd_new.json'].forEach(function (n) { PF[n] = fetch(n).catch(function () { return null; }); });
    var res = await res0;
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var arr = await res.json();
    ['app_new.json', 'apk2_new.json', 'aaew_new.json', 'hrw_new.json', 'ml_new.json', 'vg_new.json', 'dk_new.json', 'vega_new.json', 'pn_new.json'].forEach(function (n) { PF[n] = fetch(n).catch(function () { return null; }); });
    arr.forEach(function (r) { r.h = r.h || ''; BYID.set(r.i, r); });
    ALL = arr; INDEXING = true; /* search fields are built after the first screen is shown: finishIndex() */
    /* Library of Alexandria Arabic (ba_ar.json): turned off at the user's request (2026-12-20) — machine translation only; file kept, not loaded */
    try { var bar = await PF['ba_ar.json']; if (bar && bar.ok) { var BX = await bar.json(); BASRC = BX.src || null; BAAR = {}; Object.keys(BX.m || {}).forEach(function (id) { BAAR[id] = BX.t[BX.m[id]]; }); } } catch (e) { /* optional layer */ }
    try { var mr = await PF['ar_meta.json']; if (mr && mr.ok) { META = await mr.json(); MT1 = new Set(META.mt1 || []); MT2 = new Set(META.mt2 || []); MT3 = new Set(META.mt3 || []); MT4 = new Set(META.mt4 || []); MT5 = new Set(META.mt5 || []); MT6 = new Set(META.mt6 || []); MT7 = new Set(META.mt7 || []); } } catch (e) { /* provenance file optional */ }
    try { var hr = await PF['ha.json']; if (hr && hr.ok) { var hx = await hr.json(); Object.keys(hx).forEach(function (id) { var r = BYID.get(id); if (r && !r.h) { r.hx = hx[id].h; r.hs = hx[id]; } }); } } catch (e) { /* optional */ }
    try { var tr = await PF['tla_new.json']; if (tr && tr.ok) { var TL = await tr.json(); TLASRC = TL.src || null;
      (TL.w || []).forEach(function (r) { if (BYID.has(r.i)) return; r.h = r.h || ''; reindex(r); ALL.push(r); BYID.set(r.i, r); });
      Object.keys(TL.fill || {}).forEach(function (id) { var r = BYID.get(id); if (r && !r.h) { r.hx = TL.fill[id]; r.hs = { src: 'lem' }; } }); } } catch (e) { /* optional layer */ }
    try { var er = await PF['ext_new.json']; if (er && er.ok) { var EX = await er.json(); EXTSRC = EX.src || null;
      (EX.w || []).forEach(function (r) { if (BYID.has(r.i)) return; reindex(r); ALL.push(r); BYID.set(r.i, r); }); } } catch (e) { /* optional layer */ }
    try { var ur = await PF['usr_new.json']; if (ur && ur.ok) { var UX = await ur.json(); USRSRC = UX.src || null;
      (UX.w || []).forEach(function (r) { if (BYID.has(r.i)) return; reindex(r); ALL.push(r); BYID.set(r.i, r); }); } } catch (e) { /* optional layer */ }
    try { var lr = await PF['lem_new.json']; if (lr && lr.ok) { var LX = await lr.json(); LEMSRC = LX.src || null; LEMO = LX.o || []; ORSRC = LX.src2 || null; LEMQ = LX.q || []; WDSRC = LX.src4 || null; LEMQF = LX.qf || {}; LEMT = LX.t || []; TNSRC = LX.src3 || null; TNMT = LX.mt3 || null; LXSRC = LX.src5 || null; XF2 = LX.xf2 || null; XF2SRC = LX.src6 || null; LEMA = LX.a || []; AEDSPSRC = LX.src7 || null;
      Object.keys(LX.xf || {}).forEach(function (id) { var r = BYID.get(id); if (r && !r.h && !r.hx) { r.hx = LX.xf[id]; r.hs = { src: 'lx' }; } });
      (LX.w || []).forEach(function (r) { if (BYID.has(r.i)) return; reindex(r); ALL.push(r); BYID.set(r.i, r); }); } } catch (e) { /* optional layer */ }
    try { var kr = await PF['kk_new.json']; if (kr && kr.ok) { var KX = await kr.json(); KKSRC = KX.src || null; KKSV = KX.sv || {};
      (KX.w || []).forEach(function (r) { if (BYID.has(r.i)) return; reindex(r); ALL.push(r); BYID.set(r.i, r); });
      Object.keys(KX.fill || {}).forEach(function (id) { var r = BYID.get(id); if (r && !r.h && !r.hx) { r.hx = KX.fill[id].h; r.mdcx = KX.fill[id].m || null; r.hs = { src: 'kk', c: KX.fill[id].c, k: KX.fill[id].k }; } }); } } catch (e) { /* optional layer */ }
    BROWSE = ALL.filter(function (r) { return (disp(r) || r.im) && (r.a || (BAAR && BAAR[r.i]) || (r.n === 6 && r.e) || (r.n === 8 && r.e)) && !r.o; });
    await buildGroups(); BROWSE = collapse(BROWSE);
    rebuildUser();
    $('count').textContent = ALL.length.toLocaleString('ar-EG') + ' كلمة — يُحمَّل الباقي…';
    loadRel();
  }

  async function finishIndex() {
    for (var i = 0; i < ALL.length; i += 3000) {
      var e = Math.min(ALL.length, i + 3000);
      for (var j = i; j < e; j++) { if (!ALL[j]._ix) reindex(ALL[j]); }
      await new Promise(function (ok) { setTimeout(ok, 0); });
    }
    INDEXING = false;
    if (query.trim() || anyFilter() || tab !== 'search') render();
  }
  /* heavy draw-only / list layers load after the first screen is shown, in small slices so the page stays responsive */
  async function loadLayers() {
    var trp = fetch('tr_ar.json').catch(function () { return null; });
    $('count').textContent = ALL.length.toLocaleString('ar-EG') + ' كلمة — يُحمَّل الباقي…';
    try { var pr = await PF['app_new.json']; if (pr && pr.ok) { var PX = await pr.json(); APPSRC = PX.src || null;
      await pushChunks(expand(PX)); } } catch (e) { /* optional layer */ }
    try { var p2 = await PF['apk2_new.json']; if (p2 && p2.ok) { var P2 = await p2.json(); Object.keys(P2.sp || {}).forEach(function (k) { SPR[k] = P2.sp[k]; });
      await pushChunks(expand(P2)); } } catch (e) { /* optional layer */ }
    try { var a7 = await PF['aaew_new.json']; if (a7 && a7.ok) { var A7 = await a7.json(); AAEWSRC = A7.src || null; Object.keys(A7.sp || {}).forEach(function (k) { SPR[k] = A7.sp[k]; });
      await pushChunks(A7.w || []); } } catch (e) { /* optional layer */ }
    try { var h8 = await PF['hrw_new.json']; if (h8 && h8.ok) { var H8 = await h8.json(); HRWSRC = H8.src || null; Object.keys(H8.sp || {}).forEach(function (k) { SPR[k] = H8.sp[k]; });
      await pushChunks(H8.w || []); } } catch (e) { /* optional layer */ }
    try { var m9 = await PF['ml_new.json']; if (m9 && m9.ok) { var M9 = await m9.json(); MLSRC = M9.src || null; Object.keys(M9.sp || {}).forEach(function (k) { SPR[k] = M9.sp[k]; });
      await pushChunks(expand(M9)); } } catch (e) { /* optional layer */ }
    try { var trr = await trp; if (trr && trr.ok) { var TRD = await trr.json(); META = META || { groups: {} }; META.groups = META.groups || {};
      Object.keys(TRD.groups || {}).forEach(function (k) { META.groups[k] = TRD.groups[k]; });
      Object.keys(TRD.t || {}).forEach(function (gk) { var m = TRD.t[gk]; Object.keys(m).forEach(function (id) { var r = BYID.get(id); if (r && !r.a) { r.a = m[id]; TRG[id] = gk; if (r.im || r.ar) reindex(r); else { r._fa = ' ' + E.foldAr(r.a) + ' '; r._hasAr = !!String(r.a).trim(); } } }); }); } } catch (e) { /* optional layer */ }
    try { var wr = await PF['wm_new.json']; if (wr && wr.ok) { var WMX = await wr.json(); WMSRC = WMX.src || null;
      Object.keys(WMX.m || {}).forEach(function (id) { var m = WMX.m[id], r = BYID.get(id), sr = BYID.get(m.s); if (r && !sr && !r.t) WMLATE[id] = m; if (!r || !sr || r.t) return; if (r.e) { if (!m.p) return; r.t = m.t; r.wm = { s: m.s, t: m.t, k: m.k || 1, o: 0, c: m.c || 0, p: 1 }; reindex(r); return; }
        r.t = m.t; r.e = m.e; if (m.d) r.d = m.d; r.a = m.a; if (m.y) r.y = m.y; r.wm = { s: m.s, t: m.t, k: m.k || 1, o: m.o || 0, c: m.c || 0 };
        if (TRG[m.s]) TRG[id] = TRG[m.s]; [MT1, MT2, MT3, MT4, MT5, MT6, MT7].forEach(function (S) { if (S.has(m.s)) S.add(id); });
        reindex(r); }); } } catch (e) { /* optional layer */ }
    /* ORAEC: attested spellings of dictionary words (TLA texts). Pronunciation, meaning and Arabic come from the word itself. */
    try { var oadd = []; LEMO.forEach(function (r) { if (BYID.has(r.i)) return; var L = BYID.get(r.lm); if (!L || !L.e) return;
        r.n = 5; r.sx = 'o'; r.t = L.t; r.e = L.e; if (L.d) r.d = L.d; if (L.y) r.y = L.y; if (L.s) r.s = L.s; if (L.w) r.w = L.w; if (L.a) r.a = L.a;
        if (TRG[r.lm]) TRG[r.i] = TRG[r.lm]; [MT1, MT2, MT3, MT4, MT5, MT6, MT7].forEach(function (S) { if (S.has(r.lm)) S.add(r.i); });
        oadd.push(r); }); LEMO = []; await pushChunks(oadd); } catch (e) { /* optional layer */ }
    try { var qadd = []; Object.keys(LEMQF).forEach(function (id) { var r = BYID.get(id); if (r && !r.h && !r.hx) { r.hx = LEMQF[id]; r.hs = { src: 'wd' }; } });
      LEMQ.forEach(function (r) { if (BYID.has(r.i)) return; var L = BYID.get(r.lm); if (!L || !L.e) return;
        r.n = 5; r.sx = 'q'; r.t = L.t; r.e = L.e; if (L.d) r.d = L.d; if (L.y) r.y = L.y; if (L.s) r.s = L.s; if (L.w) r.w = L.w; if (L.a) r.a = L.a;
        if (TRG[r.lm]) TRG[r.i] = TRG[r.lm]; [MT1, MT2, MT3, MT4, MT5, MT6, MT7].forEach(function (S) { if (S.has(r.lm)) S.add(r.i); });
        qadd.push(r); }); LEMQ = []; LEMQF = {}; await pushChunks(qadd); } catch (e) { /* optional layer */ }
    /* New TLA words (current lemma list) with spellings attested 3+ times; Arabic from TLA when given, otherwise machine translation (mt14) */
    try { if (TNMT) { META = META || { groups: {} }; META.groups = META.groups || {}; META.groups.mt14 = TNMT; }
      var tadd = []; LEMT.forEach(function (r) { if (BYID.has(r.i)) return; r.n = 5; r.sx = 't'; if (r.a && !r.as) TRG[r.i] = 'mt14'; tadd.push(r); }); LEMT = []; await pushChunks(tadd); } catch (e) { /* optional layer */ }
    try { var nr = await fetch('nomerge.json'); if (nr.ok) NOMERGE = new Set(await nr.json()); } catch (e) { /* optional */ }
    try { var cr = await PF['cd_new.json']; if (cr && cr.ok) { var CDX = await cr.json(); Object.keys(CDX.m || {}).forEach(function (id) { var r = BYID.get(id); if (!r || r.g) return; r.g = CDX.m[id]; r.cg = 1; reindex(r); }); } } catch (e) { /* optional layer */ }
    try { if (!BK_ON) throw 0; var br = await fetch('bk_new.json'); if (br.ok) { var BK = await br.json(); BKSRC = BK.src || null; (BK.w || []).forEach(function (r) { if (BYID.has(r.i)) return; r.h = ''; reindex(r); ALL.push(r); BYID.set(r.i, r); }); } } catch (e) { /* optional layer */ }
    try { var vr = await (PF['vg_new.json'] || fetch('vg_new.json')); if (vr.ok) { var VG = await vr.json(); VGSRC = VG.src || null; VGMT = VG.mt || null; await addVygus(VG.w || [], !!VG.pre); } } catch (e) { /* optional layer */ }
    try { var dkr = await (PF['dk_new.json'] || fetch('dk_new.json')); if (dkr.ok) { var DK = await dkr.json(); DKSRC = DK.src || null; DKMT = DK.mt || null; await addDickson(DK.w || []); } } catch (e) { /* optional layer */ }
    try { var vgr = await (PF['vega_new.json'] || fetch('vega_new.json')); if (vgr.ok) { var VA = await vgr.json(); VEGASRC = VA.src || null; VEGAMT = VA.mt || null; await addVega(VA.w || [], VA.tr || {}); } } catch (e) { /* optional layer */ }
    /* PNM (Persons and Names of the Middle Kingdom): personal names absent from the dictionary and from TLA; each spelling is its own entry; Arabic = machine translation (group mt22) */
    try { var pnr = await (PF['pn_new.json'] || fetch('pn_new.json')); if (pnr.ok) { var PNX = await pnr.json(); PNSRC = PNX.src || null; PNMT = PNX.mt || null;
      if (PNMT) { META = META || { groups: {} }; META.groups = META.groups || {}; META.groups.mt22 = PNMT; }
      var padd = (PNX.w || []).filter(function (r) { return !BYID.has(r.i); }); padd.forEach(function (r) { if (r.a) TRG[r.i] = 'mt22'; }); await pushChunks(padd); } } catch (e) { /* optional layer */ }
    try { Object.keys(WMLATE).forEach(function (id) { var m = WMLATE[id], r = BYID.get(id), sr = BYID.get(m.s); if (!r || !sr || r.t) return; if (r.e) { if (!m.p) return; r.t = m.t; r.wm = { s: m.s, t: m.t, k: m.k || 1, o: 0, c: m.c || 0, p: 1 }; reindex(r); return; }
        r.t = m.t; r.e = m.e; if (m.d) r.d = m.d; r.a = m.a; if (m.y) r.y = m.y; r.wm = { s: m.s, t: m.t, k: m.k || 1, o: m.o || 0, c: m.c || 0 };
        if (TRG[m.s]) TRG[id] = TRG[m.s]; [MT1, MT2, MT3, MT4, MT5, MT6, MT7].forEach(function (S) { if (S.has(m.s)) S.add(id); });
        reindex(r); }); WMLATE = {}; } catch (e) { /* optional layer */ }
    /* AED: other attested spellings of dictionary words, each its own entry. Pronunciation, meaning and Arabic come from the word itself. */
    try { var aadd = []; LEMA.forEach(function (r) { if (BYID.has(r.i)) return; var L = BYID.get(r.lm); if (!L || !L.t) return;
        r.n = 5; r.sx = 'a'; r.t = L.t; if (L.e) r.e = L.e; if (L.d) r.d = L.d; if (L.y) r.y = L.y; if (L.s) r.s = L.s; if (L.w) r.w = L.w; if (L.a) r.a = L.a;
        if (TRG[r.lm]) TRG[r.i] = TRG[r.lm]; [MT1, MT2, MT3, MT4, MT5, MT6, MT7].forEach(function (S) { if (S.has(r.lm)) S.add(r.i); });
        aadd.push(r); }); LEMA = []; await pushChunks(aadd); } catch (e) { /* optional layer */ }
    try { if (XF2) Object.keys(XF2).forEach(function (id) { var r = BYID.get(id), v = XF2[id]; if (r && !r.h && !r.hx) { r.hx = v[0]; r.hs = v[1] === 'aed' ? { src: 'aed', n: v[2] } : { src: 'x', f: v[2] }; } }); } catch (e) { /* optional layer */ }
    applySvgSigns(); fixPlaceholders(); DV++;
    await dedupe();
    BROWSE = ALL.filter(function (r) { return (disp(r) || r.im) && (r.a || (BAAR && BAAR[r.i]) || (r.n === 6 && r.e) || (r.n === 8 && r.e)) && !r.o; });
    await buildGroups(); BROWSE = collapse(BROWSE);
    rebuildUser();
    LOADED = true;
    $('count').textContent = ALL.length.toLocaleString('ar-EG') + ' كلمة';
  }

  /* ---------- Vygus 2018 (Hierowords 4) words ----------
     Added only when the dictionary does not already hold the same word: an entry already present with the SAME Gardiner
     codes (same signs, same order) and the SAME meaning text is a repeat and is not added (whatever layer it is in).
     Same signs with a different meaning, or a different spelling of a known word, is added as its own entry. */
  function nmean(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function meanOf(r) { var e = E.cleanE(r), t = E.mdcTail(r); if (t && e.indexOf(t) === 0) e = e.slice(t.length); return nmean(e); }
  /* Dickson 2006 layer: only words that were not in the dictionary when it was built; the same runtime check
     (same Gardiner codes + same meaning) skips anything that is already there. Arabic = machine translation (group mt13). */
  async function addDickson(list) {   // already checked against the whole dictionary when the file was built
    if (DKMT) { META = META || { groups: {} }; META.groups = META.groups || {}; META.groups.mt13 = DKMT; }
    var add = list.filter(function (r) { return !BYID.has(r.i); });
    add.forEach(function (r) { if (r.a) TRG[r.i] = 'mt13'; });
    await pushChunks(add);
  }
  /* VÉgA layer: validated entries that were new to the dictionary; the hieroglyphs are VÉgA's own drawings (r.im, an SVG data URI).
     Arabic is VÉgA's own; where VÉgA has none, a machine translation (group mt21) is used. */
  async function addVega(list, tr) {
    if (VEGAMT) { META = META || { groups: {} }; META.groups = META.groups || {}; META.groups.mt21 = VEGAMT; }
    var add = list.filter(function (r) { return !BYID.has(r.i); });
    add.forEach(function (r) { if (!r.a && tr[r.i]) { r.a = tr[r.i]; TRG[r.i] = 'mt21'; } });
    await pushChunks(add);
  }
  async function addVygus(list, pre) {
    var idx = new Map();
    if (!pre) ALL.forEach(function (r) { var g = String(r.g || '').toUpperCase(); if (!g) return; var m = meanOf(r); if (!m) return; var s0 = idx.get(g); if (!s0) { s0 = new Map(); idx.set(g, s0); } if (!s0.has(m)) s0.set(m, r.i); });
    var add = [], rep = { file: list.length, added: 0, dup: 0, ex: [], noGlyph: 0, layers: {} };
    list.forEach(function (r) {
      if (BYID.has(r.i)) return;
      if (pre) { add.push(r); return; }   // file already holds only the words that are not elsewhere in the dictionary
      var g = String(r.g || '').toUpperCase(), m = nmean(r.e), s0 = idx.get(g), hit = s0 && s0.get(m);
      if (hit) { rep.dup++; var o = BYID.get(hit), lay = !o || o.vg ? 'مكرر داخل ملف Vygus نفسه' : o.ml ? 'المجموعة المعجمية' : o.hf ? 'Hierowords/Vygus 2008' : o.n === 6 ? 'تطبيق الأندرويد' : 'القاموس الأساسي والطبقات الأخرى'; rep.layers[lay] = (rep.layers[lay] || 0) + 1; if (rep.ex.length < 12) rep.ex.push([r.tl, r.e, r.g, hit]); return; }
      if (!r.h) rep.noGlyph++;
      if (!s0) { s0 = new Map(); idx.set(g, s0); } s0.set(m, r.i);   // a repeat inside the file itself is caught too
      add.push(r);
    });
    rep.added = add.length; rep.ar = 0; VGREP = rep;
    // Arabic meanings of this layer are machine translations (group mt12), shown in the machine-translation colour
    if (VGMT) { META = META || { groups: {} }; META.groups = META.groups || {}; META.groups.mt12 = VGMT; }
    add.forEach(function (r) { if (r.a) { TRG[r.i] = 'mt12'; rep.ar++; } });
    await pushChunks(add);
  }
  function vgModal() {
    var nf = function (n) { return Number(n || 0).toLocaleString('ar-EG'); };
    if (!VGREP) { openModal([h('h2', { text: 'تقرير Vygus 2018' }), h('div', { class: 'note', text: 'لم يكتمل تحميل الملف بعد. أعد المحاولة بعد لحظات.' }), h('div', { class: 'row' }, h('button', { class: 'btn', text: 'إغلاق', onclick: closeModal }))]); return; }
    var R = VGREP;
    openModal([h('h2', { text: 'تقرير إضافة قاموس Vygus 2018' }),
      h('div', { class: 'strow' }, h('span', { text: 'كلمات في الملف (بعد حذف المكرر داخله)' }), h('b', { text: nf(R.file) })),
      h('div', { class: 'strow' }, h('span', { text: 'أُضيفت للقاموس' }), h('b', { text: nf(R.added) })),
      h('div', { class: 'strow' }, h('span', { text: 'لم تُضف لأنها موجودة (نفس الرموز ونفس المعنى)' }), h('b', { text: nf(R.dup) })),
      Object.keys(R.layers).length ? h('div', { class: 'note', text: 'المكرر كان موجودًا في: ' + Object.keys(R.layers).map(function (k) { return k + ' ' + nf(R.layers[k]); }).join('، ') }) : null,
      h('div', { class: 'strow' }, h('span', { text: 'من المضافة: بلا رسم (رموزها خارج يونيكود)' }), h('b', { text: nf(R.noGlyph) })),
      h('div', { class: 'strow' }, h('span', { text: 'من المضافة: لها ترجمة عربية (آلية)' }), h('b', { text: nf(R.ar) })),
      h('div', { class: 'strow' }, h('span', { text: 'من المضافة: بانتظار الترجمة العربية' }), h('b', { text: nf(R.added - R.ar) })),
      h('div', { class: 'note', text: 'المعنى الإنجليزي كما في المصدر، والعربي ترجمة آلية بلون الترجمة الآلية. النقحرة محوّلة من MdC، والرموز من أكواد جاردنر بالترتيب المكتوب.' }),
      R.ex.length ? h('div', { class: 'lab', text: 'أمثلة على المكرر (اضغط لفتح الكلمة الموجودة)' }) : null,
      h('div', { class: 'rellist' }, R.ex.map(function (x) { return h('button', { class: 'sgword', onclick: function () { closeModal(); openDetail(x[3]); } }, h('span', { class: 'sgwt', text: x[0] + '  ' + x[2] }), h('span', { class: 'sgwa', text: x[1] })); })),
      h('div', { class: 'lab', text: 'المعاني التي تحتاج ترجمة (للكلمات المضافة فعلًا في قاموسك)' }),
      h('div', { class: 'row' }, h('button', { class: 'btn pri', text: 'نسخ المعاني غير المترجمة', onclick: async function () {
        var seen = new Set(), out = [];
        ALL.forEach(function (r) { if (r.vg && !effAr(r) && r.e) { var k = nmean(r.e); if (!seen.has(k)) { seen.add(k); out.push(r.e); } } });
        var txt = 'VYGUS-TODO ' + out.length + '\n' + out.join('\n');
        try { await navigator.clipboard.writeText(txt); toast('نُسخ ' + out.length.toLocaleString('ar-EG') + ' معنى — الصقه في المحادثة'); }
        catch (e) { openModal([h('h2', { text: 'انسخ النص' }), h('textarea', { style: 'width:100%;height:50vh', text: txt }), h('div', { class: 'row' }, h('button', { class: 'btn', text: 'إغلاق', onclick: closeModal }))]); }
      } })),
      h('div', { class: 'row' }, h('button', { class: 'btn', text: 'إغلاق', onclick: closeModal }))]);
  }

  /* ---------- export of the large data files (for building the offline phone apps) ----------
     Packs the dictionary files that are too big to reach from the build workspace into one .zip on the phone.
     Small built-in zip writer: deflate via CompressionStream when the browser has it, otherwise stored. */
  var EXPORT_FILES = ['words.json', 'app_new.json', 'ml_new.json', 'vg_new.json', 'signs_rp.json'];
  var CRCT = null;
  function crc32(u8) {
    if (!CRCT) { CRCT = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRCT[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) crc = CRCT[(crc ^ u8[i]) & 0xFF] ^ (crc >>> 8); return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  async function deflateRaw(u8) {
    if (typeof CompressionStream === 'undefined') return null;
    try { var cs = new CompressionStream('deflate-raw'); var out = new Response(new Blob([u8]).stream().pipeThrough(cs)); return new Uint8Array(await out.arrayBuffer()); } catch (e) { return null; }
  }
  async function makeZip(files, onStep) {   // files: [{name, data:Uint8Array}]
    var parts = [], central = [], off = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    for (var i = 0; i < files.length; i++) {
      var f = files[i], name = new TextEncoder().encode(f.name), crc = crc32(f.data), z = await deflateRaw(f.data), method = z ? 8 : 0, body = z || f.data;
      if (onStep) onStep(i + 1, files.length);
      var head = new Uint8Array([].concat([0x50, 0x4b, 0x03, 0x04], u16(20), u16(0x0800), u16(method), u16(0), u16(0x21), u32(crc), u32(body.length), u32(f.data.length), u16(name.length), u16(0)));
      parts.push(head, name, body);
      central.push(new Uint8Array([].concat([0x50, 0x4b, 0x01, 0x02], u16(20), u16(20), u16(0x0800), u16(method), u16(0), u16(0x21), u32(crc), u32(body.length), u32(f.data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), name);
      off += head.length + name.length + body.length;
    }
    var csize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var end = new Uint8Array([].concat([0x50, 0x4b, 0x05, 0x06], u16(0), u16(0), u16(files.length), u16(files.length), u32(csize), u32(off), u16(0)));
    return new Blob(parts.concat(central, [end]), { type: 'application/zip' });
  }
  async function exportForApps(btn) {
    var dl = await claude.use('downloads');
    if (!dl) { toast('التصدير غير متاح هنا — افتح القاموس في متصفح Safari أو كروم'); return; }
    btn.disabled = true;
    try {
      var files = [];
      for (var i = 0; i < EXPORT_FILES.length; i++) {
        btn.textContent = 'تحميل ' + (i + 1) + ' من ' + EXPORT_FILES.length + '…';
        var r = await fetch(EXPORT_FILES[i], { cache: 'reload' }); if (!r.ok) throw new Error(EXPORT_FILES[i]);
        files.push({ name: EXPORT_FILES[i], data: new Uint8Array(await r.arrayBuffer()) });
      }
      var blob = await makeZip(files, function (k, n) { btn.textContent = 'ضغط ' + k + ' من ' + n + '…'; });
      btn.textContent = 'حفظ الملف…';
      await dl.save({ filename: 'hieroglyph-dictionary-data.zip', data: blob });
      toast('تم — أرسل الملف في المحادثة');
    } catch (e) { toast(e && e.code === 'declined' ? 'أُلغي الحفظ' : 'تعذّر التصدير، حاول مرة أخرى'); }
    btn.disabled = false; btn.textContent = 'تصدير ملفات القاموس (لتطبيق الجوال)';
  }

  /* ---------- 100% duplicates ----------
     Two entries are a useless duplicate only when ALL of these are identical: the hieroglyph signs (exact Unicode string),
     the pronunciation (transliteration as written), and every piece of information the second one carries
     (English/German meaning, Arabic translation, word type, bibliography) is empty or the same as in the first.
     Same signs + same pronunciation but a different meaning/type/reference is NOT removed (it carries information).
     Entries with any personal data (favourite, edit, my word, study progress, notebook link) are never removed.
     Nothing is deleted from the source files: the duplicate is only left out of the dictionary list and search
     (it still opens by id), and the setting «إظهار المكرر» brings everything back. */
  var DUP = { on: true, removed: [], groups: 0, kept: 0, keptGroups: 0, ex: [] };
  try { DUP.on = localStorage.getItem('hd_dedup') !== '0'; } catch (e) {}
  /* the same strings repeat across sources: each distinct text is normalized once (same result, much less work at startup).
     Pure-ASCII text is already in NFC form, so it skips normalize(). */
  var DKC = null;
  function dkey0(x) { var s = x == null ? '' : String(x); if (!s) return ''; return (/^[\x00-\x7f]*$/.test(s) ? s : s.normalize('NFC')).replace(/\s+/g, ' ').trim(); }   // mostly unique texts (signs): no memo
  function dkey(x) {
    var s = x == null ? '' : String(x); if (!s) return '';
    if (DKC) { var c = DKC.get(s); if (c !== undefined) return c; }
    var v = (/^[\x00-\x7f]*$/.test(s) ? s : s.normalize('NFC')).replace(/\s+/g, ' ').trim();
    if (DKC) DKC.set(s, v);
    return v;
  }
  function protectedIds() {
    var P = new Set();
    S.fav.forEach(function (i) { P.add(i); }); S.hist.forEach(function (i) { P.add(i); });
    Object.keys(S.edits).forEach(function (i) { P.add(i); }); Object.keys(S.srs).forEach(function (i) { P.add(i); });
    S.words.forEach(function (w) { P.add(w.i); }); (S.ok || []).forEach(function (i) { P.add(i); }); (S.known || []).forEach(function (i) { P.add(i); });
    Object.keys(S.arx || {}).forEach(function (i) { P.add(i); }); Object.keys(S.dr || {}).forEach(function (i) { P.add(i); });
    (S.nb || []).forEach(function (n) { (n.w || []).forEach(function (i) { P.add(i); }); });
    return P;
  }
  // information fields: a copy that has a different value in any of these is kept. Source/reference fields are not
  // compared: the removed copy stays reachable from the kept word («نسخ مطابقة من مصادر أخرى»), so nothing is lost.
  var DUPF = ['e', 'd', 'a', 'y', 's', 'fm'];
  function adds(x, k) {   // does x carry something that k lacks?
    for (var f = 0; f < DUPF.length; f++) { var v = dkey(x[DUPF[f]]); if (v && v !== dkey(k[DUPF[f]])) return true; }
    if (x.u || x.im) return true;
    return false;
  }
  function richness(r) { var n = 0; DUPF.forEach(function (f) { if (dkey(r[f])) n++; }); return n + (r.mdc ? 1 : 0) + (r.g ? 1 : 0); }
  async function dedupe() {
    DUP.removed = []; DUP.groups = 0; DUP.kept = 0; DUP.keptGroups = 0; DUP.ex = [];
    DKC = new Map();
    /* one pass: groups hold entry positions (a single number until a second copy appears), so no per-entry arrays or
       maps are built for the ~130,000 words that have no copy; position in ALL = dictionary order. Fields are only
       cleared where set: writing a new property onto every one of ~180,000 entries reshapes them all (slow). */
    var by = new Map(), A = ALL;
    for (var ix = 0; ix < A.length; ix++) {
      if (ix && ix % 20000 === 0) await YIELD();   // in slices: the page stays responsive at the end of loading
      var r0 = A[ix];
      if (r0._also) r0._also = null; if (r0._dupOf) r0._dupOf = null;
      if (r0.u) continue;
      var hh = dkey0(r0.h); if (!hh) continue;
      var tt = dkey(r0._tlx ? E.convMdc(String(r0.tl).trim()) : r0.t); if (!tt) continue;   // Hierowords: converted form of the source transliteration
      var k = hh + '\u0001' + tt, g = by.get(k);
      if (g === undefined) by.set(k, ix); else if (typeof g === 'number') by.set(k, [g, ix]); else g.push(ix);
    }
    var P = protectedIds(), drop = new Set();
    var groups = [];
    by.forEach(function (g) { if (typeof g !== 'number') groups.push(g); });
    by = null;
    for (var gi = 0; gi < groups.length; gi++) {
      if (gi && gi % 4000 === 0) await YIELD();
      var g = groups[gi];
      // keeper: most information, then earliest in the dictionary (original source first); richness counted once per entry
      var dg = g.map(function (i) { return [richness(A[i]), i]; });
      dg.sort(function (x, y) { return (y[0] - x[0]) || (x[1] - y[1]); });
      var a = dg.map(function (p) { return A[p[1]]; });
      var keep = [a[0]], gone = [];
      for (var i = 1; i < a.length; i++) {
        var r = a[i];
        // removed only if one kept entry already holds everything this one has
        var k0 = keep.find(function (k) { return !adds(r, k); });
        if (P.has(r.i) || !k0) { keep.push(r); continue; }
        r._dupOf = k0.i; (k0._also = k0._also || []).push(r.i); gone.push(r);
      }
      if (gone.length) { DUP.groups++; gone.forEach(function (r) { drop.add(r); DUP.removed.push(r.i); }); if (DUP.ex.length < 40) DUP.ex.push([keep[0].i, gone.map(function (r) { return r.i; })]); }
      if (keep.length > 1) { DUP.keptGroups++; DUP.kept += keep.length - 1; }
    }
    if (DUP.on && drop.size) ALL = ALL.filter(function (r) { return !drop.has(r); });   // still in BYID: links/history open it
    DKC = null;
    window.__DUP = DUP;
  }
  function dupModal() {
    var nf = function (n) { return Number(n).toLocaleString('ar-EG'); };
    var list = h('div', { class: 'rellist' });
    DUP.ex.forEach(function (g) {
      var k = BYID.get(g[0]); if (!k) return;
      list.append(h('button', { class: 'sgword', onclick: function () { closeModal(); openDetail(k.i); } },
        h('span', { class: 'sgwt', text: (k.h || '') + '  ' + (k._pl || k.t || '') }),
        h('span', { class: 'sgwa', text: (effAr(k) || k.e || '') + '  — ' + nf(g[1].length) + ' نسخة مطابقة' })));
    });
    openModal([h('h2', { text: 'الكلمات المكررة ١٠٠٪' }),
      h('div', { class: 'note', text: 'المكرر = نفس العلامات الهيروغليفية + نفس النطق + لا يضيف معنى أو ترجمة أو نوعًا مختلفًا. يبقى من كل مجموعة النسخة الأكمل، وتظهر النسخ المزالة ومصادرها داخل صفحتها.' }),
      h('div', { class: 'strow' }, h('span', { text: 'مجموعات فيها مكرر' }), h('b', { text: nf(DUP.groups) })),
      h('div', { class: 'strow' }, h('span', { text: DUP.on ? 'نُسخ مكررة أُزيلت من القاموس' : 'نُسخ مكررة (ظاهرة الآن)' }), h('b', { text: nf(DUP.removed.length) })),
      h('div', { class: 'strow' }, h('span', { text: 'نفس العلامات والنطق لكن بمعنى أو نوع مختلف (أُبقيت)' }), h('b', { text: nf(DUP.kept) })),
      h('div', { class: 'note', text: 'ملفات المصدر لم تُحذف منها أي كلمة، فيمكن إرجاع المكرر في أي وقت.' }),
      DUP.ex.length ? h('div', { class: 'lab', text: 'أمثلة (اضغط لفتح الكلمة الباقية)' }) : null, list,
      h('div', { class: 'row' },
        h('button', { class: 'btn' + (DUP.on ? '' : ' pri'), text: DUP.on ? 'إظهار المكرر' : 'إزالة المكرر', onclick: function () {
          try { localStorage.setItem('hd_dedup', DUP.on ? '0' : '1'); } catch (e) {}
          toast('يُطبَّق عند إعادة فتح القاموس'); setTimeout(function () { location.reload(); }, 600); } }),
        h('button', { class: 'btn', text: 'إغلاق', onclick: closeModal }))]);
  }

  /* ---------- list view ---------- */
  var tab = 'search', sect = 'search', libSub = 'fav', query = '', shown = PAGE, current = [];

  function sourceFor(t) {
    if (t === 'fav') return S.fav.map(function (id) { return BYID.get(id); }).filter(Boolean);
    if (t === 'hist') return S.hist.map(function (id) { return BYID.get(id); }).filter(Boolean);
    if (t === 'mine') {
      var ids = uniq(S.words.map(function (w) { return w.i; }).concat(Object.keys(S.edits)));
      return ids.map(function (id) { return BYID.get(id); }).filter(Boolean);
    }
    return ALL;
  }
  function emptyText() {
    if (query.trim()) return LOCKW && !APPROX && !MEAN ? 'لا توجد كلمة لفظها بالضبط هذه الأحرف. افتح القفل لتظهر الكلمات التي فيها زيادة حروف.' : APPROX ? 'لا توجد نتائج. جرّب كلمة أخرى أو اكتب النطق بحروف إنجليزية عادية.' : 'لا توجد كلمة تحتوي هذا التسلسل من الأحرف بالضبط. (للبحث بالتشابه فعّل «بحث تقريبي»).';
    if (tab === 'fav') return 'لا توجد كلمات مفضلة بعد. افتح أي كلمة واضغط ★.';
    if (tab === 'mine') return 'لم تضف كلمات أو تعديلات بعد. اضغط «إضافة كلمة» أو عدّل ترجمة أي كلمة.';
    if (tab === 'hist') return 'السجل فارغ.';
    return '';
  }
  var SPR = {"𓇑𓇑": ["sprites/c_M22M22_q.png", 560, 301, "M22 M22"], "𓐖": ["atlas0.webp", 60, 28, "Aa8", 650, 1471, 2048, 1545], "𓐛": ["sprites/c_Aa13_u.png", 560, 133, "Aa13"], "𓐜": ["atlas0.webp", 52, 17, "Aa14", 72, 1528, 2048, 1545], "𓐝": ["atlas0.webp", 63, 14, "Aa15", 570, 1528, 2048, 1545], "𓐞": ["atlas0.webp", 34, 21, "Aa16", 1265, 1502, 2048, 1545]};
  /* Two consecutive M22 signs (TLA writes "nn" as M22-M22) are drawn as the ONE double-reed sign that the book shows. */
  function hieroToks(text) {
    var a = Array.from(text), o = [];
    for (var i = 0; i < a.length; i++) {
      if (a[i] === '\u{131d1}' && a[i + 1] === '\u{131d1}') { o.push('\u{131d1}\u{131d1}'); i++; }
      else o.push(a[i]);
    }
    return o;
  }
  /* ---------- word layout from the source's own Manuel de Codage (MdC) ----------
     '-' separates groups (quadrats), ':' stacks signs vertically, '*' / '&' put signs side by side inside one group,
     '\50' = the sign drawn at 50 %. The MdC string comes from the source (field `mdc`), signs are matched to it
     one-to-one in order; nothing is re-ordered or guessed. Sizes follow each sign's own proportions. */
  function mkSign(ch, k) {
    var sp = SPR[ch];
    if (sp && sp.length > 4) {
      var mx = Math.max(sp[1], sp[2]), sx = document.createElement('span'); sx.className = 'spr spa lay'; sx.title = sp[3];
      sx.style.cssText = 'width:' + (k * sp[1] / mx) + 'em;height:' + (k * sp[2] / mx) + 'em;background-image:url(' + sp[0] + ');background-size:' + (k * sp[6] / mx) + 'em ' + (k * sp[7] / mx) + 'em;background-position:-' + (k * sp[4] / mx) + 'em -' + (k * sp[5] / mx) + 'em';
      return sx;
    }
    if (sp) { var im = document.createElement('img'); im.decoding = 'async'; im.src = sp[0]; im.alt = sp[3]; im.className = 'spr lay'; var mm = Math.max(sp[1], sp[2]); im.style.height = (k * sp[2] / mm) + 'em'; im.style.width = (k * sp[1] / mm) + 'em'; return im; }
    var tn = document.createElement('span'); tn.className = 'lay lf'; tn.textContent = ch; tn.style.fontSize = k + 'em'; return tn;
  }
  function layoutParse(mdc, text) {
    var chars = Array.from(text), ci = 0, groups = [];
    var raw = mdc.split('-');
    for (var gi = 0; gi < raw.length; gi++) {
      var rows = [];
      raw[gi].split(':').forEach(function (rowS) {
        var cells = [];
        rowS.split(/[*&]/).forEach(function (tok) {
          if (!tok) return;
          var m = /\\(\d+)$/.exec(tok), sc = m ? Math.max(0.1, Math.min(1, parseInt(m[1], 10) / 100)) : 1;
          var ch = chars[ci++]; if (ch === undefined) { ci = -1e9; return; }
          var sp = SPR[ch], mx = sp ? Math.max(sp[1], sp[2]) : 1;
          cells.push({ ch: ch, s: sc, w: (sp ? sp[1] / mx : 1) * sc, h: (sp ? sp[2] / mx : 1) * sc });
        });
        if (cells.length) rows.push(cells);
      });
      if (rows.length) groups.push(rows);
    }
    return ci === chars.length ? groups : null;
  }
  function layoutEl(cls, text, rem, fitPx, mdc) {
    var G = layoutParse(mdc, text); if (!G) return null;
    var tw = 0;
    G.forEach(function (rows) {
      var gw = 0, gh = 0;
      rows.forEach(function (cells) { var rw = 0, rh = 0; cells.forEach(function (c) { rw += c.w; rh = Math.max(rh, c.h); }); rw += 0.06 * (cells.length - 1); gw = Math.max(gw, rw); gh += rh; });
      gh += 0.04 * (rows.length - 1);
      var f = Math.min(1, 1 / gh, gw > 1.3 ? 1.3 / gw : 1);
      rows.f = f; tw += gw * f + 0.1;
    });
    if (fitPx && G.length <= 7) { var mr = fitPx / 16 / Math.max(tw, 1); if (mr < rem) rem = Math.max(mr, 1.6); }
    var d = h('div', { class: cls + ' lay-word', style: 'font-size:' + rem + 'rem' });
    G.forEach(function (rows) {
      var g = document.createElement('span'); g.className = 'lay-g';
      rows.forEach(function (cells) {
        var r = document.createElement('span'); r.className = 'lay-r';
        cells.forEach(function (c) { r.appendChild(mkSign(c.ch, rows.f * c.s)); });
        g.appendChild(r);
      });
      d.appendChild(g);
    });
    return d;
  }
  function hieroEl(cls, text, rem, fitPx, mdc) {
    if (mdc && /[:*&\\]/.test(mdc)) { var LE = layoutEl(cls, text, rem, fitPx, mdc); if (LE) return LE; }
    var TK = hieroToks(text);
    if (fitPx) {   // keep short words on one line: shrink until the row fits the available width
      var tw = 0; TK.forEach(function (c) { var q = SPR[c]; tw += (q ? q[1] / Math.max(q[1], q[2]) : 0.9) + 0.14; });
      var mr = fitPx / 16 / Math.max(tw, 1); if (TK.length <= 7 && mr < rem) rem = Math.max(mr, 1.6);
    }
    var d = h('div', { class: cls, style: 'font-size:' + rem + 'rem' });
    TK.forEach(function (ch) {
      var sp = SPR[ch];
      if (sp && sp.length > 4) {
        var mx = Math.max(sp[1], sp[2]), sx = document.createElement('span'); sx.className = 'spr spa'; sx.title = sp[3];
        sx.style.cssText = 'width:' + (sp[1] / mx) + 'em;height:' + (sp[2] / mx) + 'em;background-image:url(' + sp[0] + ');background-size:' + (sp[6] / mx) + 'em ' + (sp[7] / mx) + 'em;background-position:-' + (sp[4] / mx) + 'em -' + (sp[5] / mx) + 'em';
        d.appendChild(sx);
      }
      else if (sp) { var im = document.createElement('img'); im.src = sp[0]; im.alt = sp[3]; im.className = 'spr'; im.style.height = (sp[2] / Math.max(sp[1], sp[2])) + 'em'; d.appendChild(im); }
      else { var tn = document.createElement('span'); tn.textContent = ch; d.appendChild(tn); }
    });
    return d;
  }
  var FLABEL = { pa: 'النطق العربي', pl: 'النطق اللاتيني', sk: 'هيكل النطق اللاتيني (بدون حروف العلة المضافة)', t: 'الكتابة الحرفية', code: 'كود Gardiner', hg: 'الرموز الهيروغليفية' };
  function hlRange(text, a, b) {
    return [text.slice(0, a), h('mark', { text: text.slice(a, b) }), text.slice(b)];
  }
  // highlight `len` letters starting at letter index `p` of the Arabic reading, ignoring the added fatha marks
  function hlArabic(text, p, len) {
    var c = 0, a = -1, b = text.length;
    for (var i = 0; i < text.length; i++) {
      if (/[\u064B-\u0652\u0670\u0640]/.test(text.charAt(i))) continue;
      if (c === p) a = i;
      if (c === p + len - 1) { b = i + 1; break; }
      c++;
    }
    return a < 0 ? [text] : hlRange(text, a, b);
  }
  var BKMODE = null, BKFULL = null, BKURL = {};
  function bkSheet(name) {
    if (BKURL[name]) return BKURL[name];
    var m = BKSRC && BKSRC.sheets && BKSRC.sheets[name];
    if (!m) return (BKURL[name] = Promise.resolve(name));
    if (!BKMODE) BKMODE = fetch('bk.webp', { headers: { Range: 'bytes=0-0' } }).then(function (res) {
      if (res.status === 206) return 'range';
      return fetch('bk.webp').then(function (r2) { return r2.arrayBuffer(); }).then(function (b) { BKFULL = b; return 'full'; });
    }).catch(function () { return 'err'; });
    BKURL[name] = BKMODE.then(function (mode) {
      if (mode === 'full') return URL.createObjectURL(new Blob([BKFULL.slice(m[0], m[0] + m[1])], { type: 'image/webp' }));
      if (mode === 'range') return fetch('bk.webp', { headers: { Range: 'bytes=' + m[0] + '-' + (m[0] + m[1] - 1) } }).then(function (res) { return res.arrayBuffer(); }).then(function (b) { return URL.createObjectURL(new Blob([b], { type: 'image/webp' })); });
      return '';
    });
    return BKURL[name];
  }
  function bkImg(r, cls) {
    var Z = r.iz || 1, ew = r.iw / Z, eh = r.ih / Z;
    var sc = cls === 'bighi' ? Math.min(1.8, (Math.min(window.innerWidth, 520) - 90) / ew) : Math.min(1.25, (Math.min(window.innerWidth, 520) - 100) / ew);
    var d = h('div', { role: 'img', 'aria-label': r.vga ? 'الكتابة الهيروغليفية كما رسمها معجم VÉgA' : 'الكلمة الهيروغليفية كما وردت في الكتاب', style: 'width:' + Math.round(ew * sc) + 'px;height:' + Math.round(eh * sc) + 'px;margin:0 auto;border-radius:6px;background:' + (r.vga ? '#fbf8f1' : '#ecd082') + ' no-repeat;background-size:' + Math.round(r.iW / Z * sc) + 'px ' + Math.round(r.iH / Z * sc) + 'px;background-position:0 -' + Math.round(r.iy / Z * sc) + 'px' });
    bkSheet(r.im).then(function (u) { if (u) d.style.backgroundImage = 'url(' + u + ')'; });
    return h('div', { class: cls + ' bkimg' }, d);
  }
  function noGlyphEl(cls, r) {
    /* word with no hieroglyph writing in the source: show its transliteration, plus its Gardiner code when the source has one */
    var d = h('div', { class: cls }, h('div', { class: 'ntl', text: r.t }));
    if (r.g) d.append(h('div', { class: 'ngc', text: r.g }));
    return d;
  }
  var PFNOTE = { g: 'حقل النطق في المصدر يحتوي رموز Gardiner (انزياح أعمدة عند الاستخراج) — لا يُعتمد كمنطوق', en: 'حقل النطق في المصدر يحتوي كلمة إنجليزية مشوّهة (من الفهرس الإنجليزي للكتاب) — لا يُعتمد كمنطوق', j: 'حقل النطق في المصدر يحتوي رموزًا عشوائية — لا يُعتمد كمنطوق' };
  function isMT(r) { return !!TRG[r.i] && !Object.prototype.hasOwnProperty.call(S.edits, r.i) && !Object.keys(arxOf(r.i)).length; }

  /* ---------- same writing (same Gardiner codes, same order) = one word with variants; no entry is deleted ---------- */
  var NOMERGE = new Set();
  var VCOL = ['#c2410c', '#7c3aed', '#0f766e', '#b45309', '#be123c', '#1d4ed8'], MCOL = '#a21caf';
  function pkey(x) { return String(x || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); }
  /* the arrangement of the signs (side by side «-», stacked «:», grouped «*», inside «&» …) when the source records it
     as MdC; '' = the source does not record the arrangement. Only read, never changed; trivial differences ignored
     (a separator at the very start or end, «:*» written for «:»). */
  function layoutKey(r) {
    var m = String(r.mdc || '').replace(/\s+/g, ''); if (!m) return '';
    if (!(/[:*&()]/.test(m) || /(?:^|[^A-Za-z])(?:[A-IK-Z]|Aa|AA|NL|NU)\d/.test(m))) return '';   // a transliteration, not an arrangement
    return m.replace(/AA(?=\d)/g, 'Aa').replace(/^[-:*&]+|[-:*&]+$/g, '').replace(/:\*/g, ':');
  }
  /* same codes in the same order is not enough: when two entries record DIFFERENT arrangements of those signs they are
     different writings and are never merged; entries whose arrangement is not recorded join the one recorded arrangement,
     or stay apart when there are several */
  function splitLayouts(a) {
    var by = new Map(), unk = [];
    a.forEach(function (r) { var k = layoutKey(r); if (!k) { unk.push(r); return; } var x = by.get(k); if (!x) { x = []; by.set(k, x); } x.push(r); });
    if (by.size <= 1) return [a];
    var out = Array.from(by.values()); if (unk.length) out.push(unk); return out;
  }
  var YIELD = function () { return new Promise(function (ok) { setTimeout(ok, 0); }); };
  /* collected in slices (the page stays responsive at the end of loading); the groups themselves are switched in one
     step afterwards, so a list drawn in between never shows half-built groups */
  async function buildGroups() {
    var by = new Map(), A = ALL;
    for (var i0 = 0; i0 < A.length; i0 += 20000) {
      if (i0) await YIELD();
      for (var j = i0, e = Math.min(A.length, i0 + 20000); j < e; j++) {
        var r = A[j];
        if (!r.g || r.u || r.o || r.im || NOMERGE.has(r.i)) continue;
        if (r.ml && /\[[^\]]+\]|\{[A-Z]\d/.test(r.e || '')) continue;
        var a = by.get(r.g); if (a === undefined) by.set(r.g, r); else if (Array.isArray(a)) a.push(r); else by.set(r.g, [a, r]);
      }
    }
    A.forEach(function (r) { if (r.gp) r.gp = null; if (r.gk) r.gk = null; });   // only where set (no reshaping of every entry)
    var ng = 0, nm = 0, nsplit = 0, parts = [];
    by.forEach(function (a) { if (!Array.isArray(a)) return; var sp = splitLayouts(a); if (sp.length > 1) nsplit++; sp.forEach(function (x) { parts.push(x); }); });
    parts.forEach(function (a) {
      if (a.length < 2) return;
      var best = a[0], bs = -1;
      a.forEach(function (r) { var sc = (effAr(r) ? 4 : 0) + (r.t ? 2 : 0) + (r.n ? 0 : 1); if (sc > bs) { bs = sc; best = r; } });
      best.gk = a.filter(function (r) { return r !== best; });
      best.gk.forEach(function (r) { r.gp = best; });
      ng++; nm += a.length - 1;
    });
    window.__GS = { groups: ng, members: nm, layoutSplit: nsplit };
  }
  // stable re-order by match tier only; inside a tier the engine's order is kept
  function tierSort(list, T) {
    return list.map(function (r, i) { return [r, i]; })
      .sort(function (a, b) { return ((T.get(a[0]) || 3) - (T.get(b[0]) || 3)) || (a[1] - b[1]); })
      .map(function (x) { return x[0]; });
  }
  function collapse(list) {
    var seen = new Set(), out = [];
    list.forEach(function (r) { var p = r.gp || r; if (seen.has(p)) return; seen.add(p); out.push(p); });
    return out;
  }
  function variantsOf(r) {
    if (!r.gk) return [];
    var pk = pkey(r._pl || r.t), pm = String(effAr(r) || r.e || '').trim(), out = [], seenK = new Set([pk + '|' + pm]), cmap = {}, cn = 0;
    r.gk.forEach(function (m) {
      var mp = String(m._pl || m.t || '').trim(), mk = pkey(mp), mm = String(effAr(m) || m.e || '').trim();
      if (!mp && !mm) return;
      var kind = (mk && mk !== pk) ? 'p' : 'm';
      var key = (kind === 'p' ? mk : '') + '|' + mm;
      if (seenK.has(key)) return;
      if (kind === 'm' && !mm) return;
      seenK.add(key);
      var col = MCOL;
      if (kind === 'p') { if (!(mk in cmap)) cmap[mk] = VCOL[cn++ % VCOL.length]; col = cmap[mk]; }
      out.push({ hit: !!(r._hit && r._hit.has(m.i)), kind: kind, p: mp, pa: String(m._pa || '').trim(), m: mm, col: col, id: m.i, mt: isMT(m) });
    });
    out.sort(function (x, y) { return (y.hit ? 1 : 0) - (x.hit ? 1 : 0); });
    return out;
  }
  function varLine(v, cls) {
    var kids = [];
    if (v.kind === 'p') kids.push(h('div', { class: 'vhead' }, h('span', { class: 'vp', text: v.p }), v.pa ? h('span', { class: 'vpa', text: v.pa }) : null));
    if (v.m) kids.push(h('div', { class: 'vm', text: v.m + (v.mt ? ' (ترجمة آلية)' : '') }));
    return h('div', { class: cls || 'vline', style: 'color:' + v.col + ';border-color:' + v.col }, kids);
  }
  function cardVars(r) {
    var vs = variantsOf(r); if (!vs.length) return null;
    var box = h('div', { class: 'vars' }, vs.slice(0, 5).map(function (v) { return varLine(v); }));
    if (vs.length > 5) box.append(h('div', { class: 'vmore', text: '+ ' + (vs.length - 5).toLocaleString('ar-EG') + ' أخرى — في التفاصيل' }));
    return box;
  }
  function makeCard(r) {
    var ar = effAr(r);
    var n = glyphLen(disp(r));
    var hi = r.im ? bkImg(r, 'hi') : (disp(r) && HIERO_OK)
      ? hieroEl('hi', disp(r), (n <= 2 ? 6.2 : n <= 4 ? 5 : n <= 7 ? 3.6 : n <= 11 ? 2.6 : 2), Math.min(window.innerWidth, 520) - 80, r.h ? r.mdc : (r.hs && r.hs.src === 'kk' ? r.mdcx : null))
      : (!disp(r) && r.t && !r.im && !r.ar) ? noGlyphEl('hi none tl', r) : h('div', { class: 'hi none', text: r.g || 'بدون رمز' });
    var tags = [];
    if (r.yt) tags.push(h('span', { class: 'tag', text: r.yt })); else if (r.y && TYPES[r.y]) tags.push(h('span', { class: 'tag', text: TYPES[r.y] }));
    if (subLabel(r)) tags.push(h('span', { class: 'tag', text: subLabel(r), title: r.s }));
    if (!r.h && r.hx) tags.push(h('span', { class: 'tag', text: (r.hs && r.hs.src === 'aed') ? 'كتابة AED' : (r.hs && r.hs.src === 'x') ? 'كتابة من مدخل مطابق' : (r.hs && r.hs.src === 'lx') ? 'كتابة قائمة TLA (v19)' : (r.hs && r.hs.src === 'kk') ? 'كتابة ويكيقاموس' : (r.hs && r.hs.src === 'lem') ? 'كتابة قائمة TLA 2024' : 'كتابة مشهودة (v18/v19)', title: hxLabel(r) }));
    else if (!r.h && !r.im) tags.push(h('span', { class: 'tag old', text: 'بدون رمز في المصدر' }));
    if (effAr(r) && prov(r).st !== 'unreviewed') tags.push(h('span', { class: 'tag mine', text: (prov(r).st === 'confirmed' ? '✓ ' : '') + STATUS[prov(r).st] }));
    if (r._pf && r._pf !== 'ph') tags.push(h('span', { class: 'tag old', text: 'منطوق غير موثوق (خطأ استخراج)', title: PFNOTE[r._pf] }));
    if (r._pt) tags.push(h('span', { class: 'tag old', text: 'النطق ناقص — بقية الكلمة في حقل المعنى', title: 'في المصدر وُضعت الكلمة الثانية من النقل الحرفي (' + r._pt + ') في أول حقل المعنى. لم يُدمج النطق تلقائيًا لأن ترتيب الكلمتين غير مؤكد.' }));
    if (isMT(r)) tags.push(h('span', { class: 'tag mtag', text: 'ترجمة آلية' }));
    if (r.u) tags.push(h('span', { class: 'tag mine', text: 'كلمتي' }));
    if (r.o) tags.push(h('span', { class: 'tag old', text: 'قديم' }));
    var mt = (query.trim() && !APPROX && r._mt) ? r._mt : null;
    var plEl = mt && mt.f === 'pl' ? h('span', { class: 'ptl' }, hlRange(r._pl, mt.p, mt.p + mt.len)) : (r._pl ? h('span', { class: 'ptl', text: r._pl }) : null);
    var paEl = r._pa ? (mt && mt.f === 'pa' ? h('span', { class: 'pta' }, hlArabic(r._pa, mt.p, mt.len)) : h('span', { class: 'pta', text: r._pa })) : null;
    var shownTags = tags.slice(0, 3);
    var body = h('div', { class: 'body' },
      (plEl || paEl) ? h('div', { class: 'prow' }, plEl, paEl) : h('div', { class: 'prow' }, h('span', { class: 'ptl', text: '—' })),
      (mt && mt.f !== 'pl' && mt.f !== 'pa') ? h('div', { class: 'mt', text: mt.txt || ('تطابق حرفي في ' + FLABEL[mt.f] + ' · الموضع ' + (mt.p + 1)) }) : null,
      (r.ba && (!String(ar || '').trim() || isMT(r)))
        ? h('div', { class: 'ar bar', text: r.ba })
        : ar && String(ar).trim()
        ? h('div', { class: 'ar' + (isMT(r) ? ' mtr' : ''), text: ar })
        : h('div', { class: 'ar fallback', text: E.cleanE(r) || r.d || '' }),
      cardVars(r)
    );
    var c = h('div', { class: 'card', role: 'button', tabindex: '0', 'data-id': String(r.i) }, hi, body);
    c.addEventListener('click', function () { openDetail(r.i); });
    c.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') openDetail(r.i); });
    return c;
  }
  /* Classification from the source's own `subtype` field (record key `s`). Labels are translations of the
     original values; no word is classified by guessing its meaning. Group g = filter chip. */
  var SUB = {
    gods_name: ['آلهة', 'اسم إله'], epith_god: ['ألقاب الآلهة', 'لقب إله'],
    kings_name: ['ملوك', 'اسم ملكي (ألقاب الملك الخمسة)'], epith_king: ['ألقاب الملوك', 'لقب ملك'],
    person_name: ['أشخاص', 'اسم شخص'], place_name: ['أماكن', 'اسم مكان'],
    title: ['ألقاب ووظائف', 'لقب أو وظيفة'], artifact_name: ['أسماء أشياء', 'اسم شيء أو مصنوع'],
    org_name: ['مؤسسات', 'اسم مؤسسة أو ضيعة'], animal_name: ['حيوانات', 'اسم حيوان'],
    substantive_masc: ['أسماء', 'اسم مذكر'], substantive_fem: ['أسماء', 'اسم مؤنث'],
    'verb_2-lit': ['أفعال', 'فعل ثنائي الحروف'], 'verb_2-gem': ['أفعال', 'فعل ثنائي مضعّف'],
    'verb_3-lit': ['أفعال', 'فعل ثلاثي الحروف'], 'verb_3-inf': ['أفعال', 'فعل ثلاثي معتل'], 'verb_3-gem': ['أفعال', 'فعل ثلاثي مضعّف'],
    'verb_4-lit': ['أفعال', 'فعل رباعي الحروف'], 'verb_4-inf': ['أفعال', 'فعل رباعي معتل'],
    'verb_5-lit': ['أفعال', 'فعل خماسي الحروف'], 'verb_5-inf': ['أفعال', 'فعل خماسي معتل'], 'verb_6-lit': ['أفعال', 'فعل سداسي الحروف'],
    'verb_caus_2-lit': ['أفعال', 'فعل سببي ثنائي'], 'verb_caus_2-gem': ['أفعال', 'فعل سببي ثنائي مضعّف'],
    'verb_caus_3-lit': ['أفعال', 'فعل سببي ثلاثي'], 'verb_caus_3-inf': ['أفعال', 'فعل سببي ثلاثي معتل'], 'verb_caus_3-gem': ['أفعال', 'فعل سببي ثلاثي مضعّف'],
    'verb_caus_4-lit': ['أفعال', 'فعل سببي رباعي'], 'verb_caus_4-inf': ['أفعال', 'فعل سببي رباعي معتل'], 'verb_caus_5-lit': ['أفعال', 'فعل سببي خماسي'],
    verb_irr: ['أفعال', 'فعل شاذ'],
    personal_pronoun: ['ضمائر', 'ضمير شخصي'], demonstrative_pronoun: ['ضمائر', 'اسم إشارة'],
    relative_pronoun: ['ضمائر', 'اسم موصول'], interrogative_pronoun: ['ضمائر', 'ضمير استفهام'],
    nisbe_adjective_substantive: ['صفات النسبة', 'صفة نسبة (اسمية)'], nisbe_adjective_preposition: ['صفات النسبة', 'صفة نسبة (من حرف جر)'],
    particle_enclitic: ['أدوات', 'أداة ملحقة'], particle_nonenclitic: ['أدوات', 'أداة غير ملحقة'],
    cardinal: ['أعداد', 'عدد أصلي'], ordinal: ['أعداد', 'عدد ترتيبي'], prepositional_adverb: ['أدوات', 'ظرف بحرف جر']
  };
  var CAT_ORDER = ['آلهة', 'ألقاب الآلهة', 'ملوك', 'ألقاب الملوك', 'أشخاص', 'أماكن', 'ألقاب ووظائف', 'أسماء أشياء', 'مؤسسات', 'حيوانات', 'أسماء', 'أفعال', 'ضمائر', 'صفات النسبة', 'أدوات', 'أعداد'];
  var CAT = 'all', SUBCAT = 'all';
  function subLabel(r) { var m = r && r.s && SUB[r.s]; return m ? m[1] : ''; }
  var FILTERS = [['all', 'الكل'], ['hiero', 'برموز أصلية'], ['tr', 'مترجمة'], ['ok', '✓ مراجَعة'], ['cf', 'مؤكدة بمصدر'], ['mt', 'آلية'], ['unk', 'مصدر غير موثق'], ['rev', 'للمراجعة'], ['draw', 'رسم فقط (بلا ترجمة)']];
  function isOk(id) { return S.ok.indexOf(id) !== -1; }
  function needsReview(r) { var ar = effAr(r); return !!(ar && /[؟\[\]]/.test(ar)) && !isOk(r.i); }
  /* Groups that also exist as a source word type (`y`): the group chip covers every word of that type,
     including words whose source entry has no subtype (shown by the «بلا تصنيف فرعي» chip). */
  var GROUPY = { 'أفعال': 'verb', 'أسماء': 'substantive', 'ضمائر': 'pronoun', 'أدوات': 'particle', 'أعداد': 'numeral' };
  function inGroup(r, g) {
    var m = r.s && SUB[r.s];
    return (!!m && m[0] === g) || (!!GROUPY[g] && r.y === GROUPY[g]);
  }
  function catOk(r) {
    if (CAT === 'all') return true;
    if (!inGroup(r, CAT)) return false;
    if (SUBCAT === 'all') return true;
    if (SUBCAT === 'none') return !r.s;
    return r.s === SUBCAT;
  }
  function anyFilter() { return FILTER !== 'all' || CAT !== 'all'; }
  function passes(r) {
    if (!catOk(r)) return false;
    if (FILTER === 'hiero') return !!r.h || !!r.im;
    if (FILTER === 'tr') { var a = effAr(r); return !!(a && String(a).trim()); }
    if (FILTER === 'ok') return isOk(r.i);
    if (FILTER === 'cf' || FILTER === 'mt' || FILTER === 'unk') {
      var ae = effAr(r); if (!(ae && String(ae).trim())) return false;
      var pv = prov(r);
      return FILTER === 'cf' ? pv.st === 'confirmed' : FILTER === 'mt' ? pv.m === 'machine' : pv.m === 'unknown';
    }
    if (FILTER === 'rev') return needsReview(r);
    if (FILTER === 'draw') return r.n === 6 && !effAr(r) && !r.e;
    return true;
  }
  function renderFilters() {
    var f = $('filters'); if (!f) return; f.textContent = '';
    f.append(h('button', { class: 'modechip lockchip' + (LOCKW ? ' on' : ''), title: 'القفل: يطابق اللفظ كله بالضبط بدون أي حرف زائد', text: LOCKW ? '🔒 نفس اللفظ فقط' : '🔓 مع زيادة حروف',
        onclick: function () { LOCKW = !LOCKW; try { localStorage.setItem('hd_lock', LOCKW ? '1' : '0'); } catch (e) {} shown = PAGE; renderFilters(); render(); } }));
    FILTERS.forEach(function (x) {
      f.append(h('button', { class: FILTER === x[0] ? 'on' : '', text: x[1], onclick: function () { FILTER = x[0]; shown = PAGE; renderFilters(); render(); } }));
    });
    f.append(h('span', { class: 'sep', text: '|' }),
      h('button', { class: 'modechip' + (MEAN ? ' on' : ''), title: 'ابحث في المعنى العربي أو الإنجليزي بدل النطق', text: MEAN ? 'بحث بالمعنى: مفعّل' : 'بحث بالمعنى',
        onclick: function () { MEAN = !MEAN; if (MEAN) APPROX = false; shown = PAGE; renderFilters(); render(); } }),
      h('button', { class: 'modechip' + (APPROX ? ' on' : ''), title: 'الافتراضي: مطابقة حرفية دقيقة', text: APPROX ? 'بحث تقريبي: مفعّل' : 'بحث تقريبي',
        onclick: function () { APPROX = !APPROX; if (APPROX) MEAN = false; shown = PAGE; renderFilters(); render(); } }));
    var qi = $('q'); if (qi) qi.placeholder = MEAN ? 'ابحث بالمعنى: عربي أو English' : (qi.getAttribute('data-ph') || (qi.setAttribute('data-ph', qi.placeholder), qi.placeholder));
  }
  function meaningSearch(base, q) {
    var isAr = /[\u0600-\u06FF]/.test(q);
    var tk = (isAr ? E.foldAr(q) : q.toLowerCase().replace(/[^a-z0-9]+/g, ' ')).split(' ').filter(Boolean);
    if (!tk.length) return [];
    var fld = isAr ? '_fa' : '_fe', full = [], ex = [], pf = [], whole = ' ' + tk.join(' ') + ' ';
    for (var i = 0; i < base.length; i++) {
      var r = base[i], f = r[fld]; if (!f) continue;
      var okE = true, okP = true;
      for (var t = 0; t < tk.length; t++) {
        if (f.indexOf(' ' + tk[t] + ' ') === -1) okE = false;
        if (f.indexOf(' ' + tk[t]) === -1) { okP = false; break; }
      }
      r._mt = null;
      if (okE && f === whole) full.push(r); else if (okE) ex.push(r); else if (okP) pf.push(r);
    }
    var by = function (a, b) { return a[fld].length - b[fld].length; };
    return full.sort(by).concat(ex.sort(by), pf.sort(by));
  }
  function renderCats() {
    var f = $('cats'); if (!f) return; f.textContent = '';
    function chip(label, on, fn) { f.append(h('button', { class: on ? 'on' : '', text: label, onclick: fn })); }
    chip('كل التصنيفات', CAT === 'all', function () { CAT = 'all'; SUBCAT = 'all'; shown = PAGE; renderCats(); render(); });
    CAT_ORDER.forEach(function (c) {
      chip(c, CAT === c, function () { CAT = c; SUBCAT = 'all'; shown = PAGE; renderCats(); render(); });
    });
    if (CAT !== 'all') {
      var subs = Object.keys(SUB).filter(function (k) { return SUB[k][0] === CAT; });
      if (subs.length > 1 || GROUPY[CAT]) {
        f.append(h('span', { class: 'sep', text: '›' }));
        chip('الكل', SUBCAT === 'all', function () { SUBCAT = 'all'; shown = PAGE; renderCats(); render(); });
        subs.forEach(function (k) { chip(SUB[k][1], SUBCAT === k, function () { SUBCAT = k; shown = PAGE; renderCats(); render(); }); });
        if (GROUPY[CAT]) chip('بلا تصنيف فرعي في المصدر', SUBCAT === 'none', function () { SUBCAT = 'none'; shown = PAGE; renderCats(); render(); });
      }
    }
  }
  /* ---------- search by drawing ----------
     A panel of Gardiner signs: tapping signs builds a sequence; the dictionary shows the words whose code list
     (r.g) holds those signs — in the same order, next to each other (default), or anywhere in the word (toggle).
     Words with no Gardiner codes (picture-only spellings) cannot be found this way. Arrangement (stacking) is not
     compared; the drawings in the results are shown exactly as in their source. */
  var DR = { open: false, seq: [], any: false, cat: 'top', q: '', mini: false }, DRCOUNT = null, DRUP = null, DRCH = {}, DRSCROLL = false, DRY0 = null;
  function codesOf(r) { return r._gc || (r._gc = String(r.g || '').toUpperCase().split(/[-:*\s]+/).filter(Boolean)); }
  function drCounts() {
    if (DRCOUNT) return DRCOUNT;
    DRCOUNT = {}; DRUP = {}; DRCH = {};
    // every code with a known glyph: the Unicode map, the sign-book list (common signs such as X1, N35, G1) and the extra list
    SIGNS.forEach(function (o) { var c = sgv(o, 'c'); if (c && o.ch && !DRCH[c]) DRCH[c] = o.ch; });
    [GCMAP, NOIMG].forEach(function (m) { Object.keys(m).forEach(function (c) { if (!DRCH[c]) DRCH[c] = m[c]; }); });
    Object.keys(DRCH).forEach(function (c) { DRUP[c.toUpperCase()] = c; });
    ALL.forEach(function (r) { codesOf(r).forEach(function (c) { if (DRUP[c]) DRCOUNT[c] = (DRCOUNT[c] || 0) + 1; }); });
    return DRCOUNT;
  }
  function drawSearch(base, sets) {
    // sets: optional list of code sets (one per position) — used by the spaced pronunciation search («چ أ»)
    var seq = sets ? [] : DR.seq.map(function (c) { return c.toUpperCase(); }), n = sets ? sets.length : seq.length, out = [];
    var need = {}; seq.forEach(function (c) { need[c] = (need[c] || 0) + 1; });
    var any = sets ? false : DR.any;
    base.forEach(function (r) {
      var cs = codesOf(r); if (cs.length < n) return;
      var at = -1;
      for (var i = 0; i + n <= cs.length && at < 0; i++) { var ok = true; for (var k = 0; k < n; k++) if (sets ? !sets[k][cs[i + k]] : cs[i + k] !== seq[k]) { ok = false; break; } if (ok) at = i; }
      var tier;
      if (at === 0) tier = cs.length === n ? 1 : 2;
      else if (at > 0) tier = 3;
      else if (any) {
        var have = {}; cs.forEach(function (c) { have[c] = (have[c] || 0) + 1; });
        for (var c in need) if ((have[c] || 0) < need[c]) return;
        tier = 4;
      } else return;
      r._tier = tier; r._mt = null; out.push(r);
    });
    return out.sort(function (a, b) { return (a._tier - b._tier) || (codesOf(a).length - codesOf(b).length); });
  }
  function drGlyph(code, cls) {
    var ch = DRCH[code] || GCMAP[code], v = svgFor(code, ch);
    if (v) return svgImg(v, cls || 'drimg');
    return h('span', { class: 'drtxt', text: ch || code });
  }
  function drSounds(code, main) {
    // main = only the sign's usual readings (a value used only in group writing and the like is left out)
    var e = SI && SI.sa && SI.sa[code], out = [];
    if (e) (e.f || []).forEach(function (f) { if (main && f.pre) return; (f.t || []).forEach(function (t) { var a = String(E.readAr(E.convMdc(String(t).replace(/^\^/, ''))) || '').replace(/[\u064B-\u0652\u0670\u0640\s-]/g, ''); /* same letters as the dictionary's readings: ꜣ أ, i إ */ if (a && out.indexOf(a) < 0) out.push(a); }); });
    return out;
  }
  /* «چ أ» in the pronunciation search: a space between sounds means one sign per sound (here the cobra, then the vulture);
     letters written together («چأ») stay one reading, as before. Each part must be a sound of the sign exactly. */
  function soundSets(q) {
    var parts = q.split(/\s+/).filter(Boolean);
    if (parts.length < 2 || !SI) return null;
    var cnt = drCounts(), codes = Object.keys(cnt);
    var sets = parts.map(function (p) { var o = {}, n = 0; codes.forEach(function (c) { if (drSounds(DRUP[c], true).indexOf(p) >= 0) { o[c] = 1; n++; } }); return n ? o : null; });
    return sets.some(function (x) { return !x; }) ? false : sets;
  }
  function drawPanel() {
    var p = $('drawpanel');
    if (!p) { p = h('div', { id: 'drawpanel', role: 'dialog', 'aria-label': 'البحث بالرسم' }); document.body.append(p); }
    p.textContent = '';
    var bar = $('drawbar');
    if (!bar && $('hin')) {
      bar = h('div', { class: 'drawbar', id: 'drawbar' },
        h('span', { class: 'drawbar-t', text: 'البحث بالرسم' }),
        h('button', { class: 'drawbar-b', text: 'رجوع للبحث العادي', onclick: function () { DR.open = false; DR.seq = []; DR.mini = false; shown = PAGE; DV++; drawPanel(); render(); } }));
      $('hin').append(bar);
    }
    if (!DR.open) { p.classList.remove('open', 'mini'); document.body.classList.remove('drawing', 'drmini'); DR.mini = false; if (window.__hdrRefresh) window.__hdrRefresh(); return; }
    p.classList.add('open'); document.body.classList.add('drawing'); if (window.__hdrRefresh) window.__hdrRefresh();
    p.classList.toggle('mini', !!DR.mini); document.body.classList.toggle('drmini', !!DR.mini);
    if (!DRSCROLL) {
      // the panel folds to one line (the chosen signs) when the results are scrolled; a tap on that line opens it again
      DRSCROLL = true; var y0 = 0;
      window.addEventListener('scroll', function () {
        if (!DR.open) return;
        var y = window.scrollY || 0;
        // typing in the panel's finder: the keyboard opening scrolls the page (home-screen app), which must not fold the panel
        var ae = document.activeElement;
        if (ae && ae.classList && ae.classList.contains('drq')) { y0 = y; return; }
        if (Date.now() - (DR.ft || 0) < 900) { y0 = y; return; }
        if (!DR.mini && y - y0 > 40) { DR.mini = true; var pp = $('drawpanel'); pp.classList.add('mini'); document.body.classList.add('drmini'); }
        if (DR.mini || y < y0) y0 = y;
      }, { passive: true });
      DRY0 = function () { y0 = window.scrollY || 0; };
    }
    function expand() { DR.mini = false; if (DRY0) DRY0(); p.classList.remove('mini'); document.body.classList.remove('drmini'); }
    var cnt = drCounts();
    function changed() { shown = PAGE; DV++; drawPanel(); render(); try { window.scrollTo(0, 0); } catch (e) {} }
    var seqRow = h('div', { class: 'drseq' },
      h('div', { class: 'drpicked', onclick: function (ev) { if (DR.mini) { ev.stopPropagation(); expand(); } } }, DR.seq.length ? DR.seq.map(function (c, i) { return h('button', { class: 'drpk', 'aria-label': 'إزالة ' + c, onclick: function (ev) { if (DR.mini) return; DR.seq.splice(i, 1); changed(); } }, drGlyph(c, 'drpkimg')); }) : [h('span', { class: 'drhint', text: 'اضغط العلامات تحت لتركيب الكلمة' })]),
      h('button', { class: 'drbtn drexp', text: '⌃', 'aria-label': 'فتح لوحة العلامات', onclick: function () { expand(); } }),
      h('button', { class: 'drbtn', text: '⌫', 'aria-label': 'حذف آخر علامة', onclick: function () { DR.seq.pop(); changed(); } }),
      h('button', { class: 'drbtn', text: 'مسح', onclick: function () { DR.seq = []; changed(); } }),
      h('button', { class: 'drbtn', text: '✕', 'aria-label': 'إغلاق البحث بالرسم', onclick: function () { DR.open = false; DR.seq = []; changed(); } }));
    var inp = h('input', { class: 'drq', type: 'search', placeholder: 'لفظ أو كود: خ، D21، چ أ', value: DR.q, autocomplete: 'off', spellcheck: 'false' });
    inp.addEventListener('input', function () { DR.q = inp.value; drawGrid(); });
    inp.addEventListener('focus', function () { DR.ft = Date.now(); });
    inp.addEventListener('blur', function () { DR.ft = Date.now(); });
    var opt = h('div', { class: 'dropt' },
      h('button', { class: 'drmode' + (DR.any ? '' : ' on'), text: 'بنفس الترتيب', onclick: function () { if (DR.any) { DR.any = false; changed(); } } }),
      h('button', { class: 'drmode' + (DR.any ? ' on' : ''), text: 'في أي مكان', onclick: function () { if (!DR.any) { DR.any = true; changed(); } } }),
      inp);
    var letters = {}; Object.keys(cnt).forEach(function (c) { var m = /^(AA|NL|NU|[A-Z])/.exec(c); if (m) letters[m[1]] = 1; });
    var order = 'A B C D E F G H I K L M N O P Q R S T U V W X Y Z AA NL NU'.split(' ').filter(function (l) { return letters[l]; });
    var cats = h('div', { class: 'drcats' }, [['top', 'الأكثر استعمالًا']].concat(order.map(function (l) { var k = l === 'AA' ? 'Aa' : l; return [l, k + ' ' + (CATN[k] || '')]; })).map(function (x) {
      return h('button', { class: 'drcat' + (DR.cat === x[0] ? ' on' : ''), text: x[1], onclick: function () { DR.cat = x[0]; DR.q = ''; drawPanel(); } });
    }));
    var grid = h('div', { class: 'drgrid', id: 'drgrid' });
    p.append(seqRow, opt, cats, grid);
    drawGrid();
    if (!SI) ensureSI().then(function () { if (DR.open) drawGrid(); });
  }
  function drawGrid() {
    var g = $('drgrid'); if (!g) return;
    var cnt = drCounts(), q = DR.q.trim(), codes = Object.keys(cnt);
    // one sound or code → the signs that match it (exact matches first, then those that start with it)
    function find(part, exact) {
      var qu = part.toUpperCase(), isCode = /^[A-Za-z]{1,2}\d*[A-Za-z]?$/.test(part);
      return codes.filter(function (c) {
        if (isCode) return exact ? c === qu : c.indexOf(qu) === 0;
        return drSounds(DRUP[c]).some(function (a) { return a === part || (!exact && a.indexOf(part) === 0); });
      }).sort(function (a, b) {
        var ea = isCode ? (a === qu ? 0 : 1) : (drSounds(DRUP[a], true).indexOf(part) >= 0 ? 0 : drSounds(DRUP[a]).indexOf(part) >= 0 ? 1 : 2), eb = isCode ? (b === qu ? 0 : 1) : (drSounds(DRUP[b], true).indexOf(part) >= 0 ? 0 : drSounds(DRUP[b]).indexOf(part) >= 0 ? 1 : 2);
        return (ea - eb) || (cnt[b] - cnt[a]);
      }).slice(0, 120);
    }
    function tile(cu, want) {
      var c = DRUP[cu], ss = drSounds(c), snd = (want && ss.indexOf(want) >= 0) ? want : (ss[0] || '');
      return h('button', { class: 'drtile', 'aria-label': 'العلامة ' + c, onclick: function () { DR.seq.push(c); shown = PAGE; DV++; drawPanel(); render(); try { window.scrollTo(0, 0); } catch (e) {} } },
        drGlyph(c), h('span', { class: 'drcode', text: snd || c }));
    }
    g.textContent = '';
    var frag = document.createDocumentFragment();
    // a dash between sounds keeps them apart: «چ-أ» shows the signs for چ and, separately, the signs for أ
    // (without a dash the letters are read together as one sound, e.g. «چأ»)
    var parts = q ? q.split(/\s*[-–—ـ]\s*|\s+/).filter(Boolean) : [];
    if (parts.length > 1) {
      parts.forEach(function (part) {
        // with a dash each part is one exact sound (چ means the sign read چ, not چأ); prefix matches only if none is exact
        var l = find(part, true); if (!l.length) l = find(part);
        frag.append(h('div', { class: 'drgrp', text: part + (l.length ? '' : ' — ما لقيت علامة بهذا اللفظ') }));
        l.forEach(function (cu) { frag.append(tile(cu, part)); });
      });
      g.append(frag); return;
    }
    var list;
    if (q) list = find(parts[0] || q);
    else if (DR.cat === 'top') list = codes.sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 60);
    else {
      var re = new RegExp('^' + DR.cat + '\\d');
      list = codes.filter(function (c) { return re.test(c) && !(DR.cat === 'A' && /^AA/.test(c)) && !(DR.cat === 'N' && /^N[LU]/.test(c)); })
        .sort(function (a, b) { var x = /^\D+(\d+)(.*)$/.exec(a), y = /^\D+(\d+)(.*)$/.exec(b); return (+x[1] - +y[1]) || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0); });
    }
    if (!list.length) { g.append(h('div', { class: 'drhint', text: q ? 'ما لقيت علامة بهذا اللفظ أو الكود' : '' })); return; }
    list.forEach(function (cu) { frag.append(tile(cu, q)); });
    g.append(frag);
  }
  function render() {
    var box = $('list'), q = query.trim();
    if (!ALL.length) return;
    var onSigns = tab === 'signs', onHome = tab === 'home', inDict = tab === 'search';
    ['keys', 'filters', 'cats'].forEach(function (id) { var el = $(id); if (el) el.style.display = inDict ? '' : 'none'; });
    var dpn = $('drawpanel'); if (dpn) { dpn.style.display = inDict ? '' : 'none'; document.body.classList.toggle('drawing', inDict && DR.open); }
    renderSubbar();
    if (onHome) { RC.drawnKey = null; $('summary').textContent = ''; $('morewrap').textContent = ''; renderHome(); return; }
    if (onSigns) { RC.drawnKey = null; renderSigns(); return; }
    if (INDEXING && (q || (inDict && anyFilter()) || !inDict)) { RC.drawnKey = null; box.textContent = ''; $('summary').textContent = ''; box.append(h('div', { class: 'empty', text: 'جاري تجهيز البحث… لحظات' })); return; }
    // Same search, same data → reuse the results and the cards already on screen (no new search, no rebuild):
    // «عرض المزيد» only appends the next cards, coming back from a word or re-rendering keeps the list as it is.
    var drawOn = inDict && DR.open && DR.seq.length > 0;
    var spaced = (!drawOn && inDict && !MEAN && /\S\s+\S/.test(q) && /^[\u0600-\u06FF\s]+$/.test(q)) ? soundSets(q) : null;
    if (spaced === null && !drawOn && inDict && !MEAN && /\S\s+\S/.test(q) && /^[\u0600-\u06FF\s]+$/.test(q) && !SI) ensureSI().then(function () { DV++; render(); });
    var bkey = [tab, MEAN, APPROX, LOCKW, FILTER, CAT, SUBCAT, ALL.length, BROWSE.length, DV, HIERO_OK, SVGN, S.fs, DUP.on, drawOn ? 'DR' + (DR.any ? 1 : 0) + DR.seq.join('-') : '', spaced ? 'SP' : ''].join('\u0001');
    var key = bkey + '\u0001' + q;
    if (RC.key === key && RC.drawnKey === key && box.childElementCount) { current = RC.list; drawMore(box); return; }
    var base;
    if (RC.key === key) current = RC.list;
    else {
      base = inDict ? ((q || anyFilter() || drawOn) ? ALL : BROWSE) : sourceFor(tab);
      if (inDict && anyFilter()) base = base.filter(passes);
      if (drawOn || spaced) {
        current = drawSearch(spaced ? ALL : base, spaced || null);
        var DT = new Map(); current.forEach(function (r) { var pp = r.gp || r; if (!DT.has(pp) || DT.get(pp) > r._tier) DT.set(pp, r._tier); });
        HITS.forEach(function (r) { r._hit = null; }); HITS = [];
        current = tierSort(collapse(current), DT);
        RC.key = key; RC.list = current; RC.raw = null;
      } else {
      current = q ? (MEAN ? meaningSearch(base, q) : E.search(narrowBase(base, bkey, q), q, APPROX ? 'approx' : 'exact', LOCKW && !APPROX)) : base;
      if (q && !MEAN && !APPROX) { RC.raw = current; RC.rawQ = q; RC.rawB = bkey; } else RC.raw = null;
    // match tier of each shown card (1 exact, 2 prefix, 3 contains); a merged card takes the tier of its best matching spelling
    var TIER = new Map();
    if (q && !MEAN && !APPROX) current.forEach(function (r) { var p = inDict ? (r.gp || r) : r; if (!TIER.has(p)) TIER.set(p, r._tier || 3); });
    if (inDict) { HITS.forEach(function (r) { r._hit = null; }); HITS = []; if (q) current.forEach(function (r) { if (r.gp) { if (!r.gp._hit) { r.gp._hit = new Set(); HITS.push(r.gp); } r.gp._hit.add(r.i); } }); current = collapse(current); }
    if (q && !APPROX && !MEAN && !LOCKW) {
      var hq = q.replace(/[^\u{13000}-\u{1342F}]/gu, '');
      if (hq) {
        var seen = new Set(current.map(function (r) { return r.i; }));
        var xs = base.filter(function (r) { return !r.h && r.hx && !seen.has(r.i) && r.hx.indexOf(hq) !== -1; });
        xs.forEach(function (r) { r._mt = { f: 'hx', p: r.hx.indexOf(hq), len: hq.length, txt: (r.hs && r.hs.src === 'aed') ? 'تطابق في كتابة AED' : (r.hs && r.hs.src === 'x') ? 'تطابق في كتابة من مدخل مطابق' : (r.hs && r.hs.src === 'lx') ? 'تطابق في كتابة قائمة TLA (v19)' : (r.hs && r.hs.src === 'kk') ? 'تطابق في كتابة ويكيقاموس' : (r.hs && r.hs.src === 'lem') ? 'تطابق في كتابة قائمة TLA Lemmata 2024' : 'تطابق في كتابة مشهودة في نصوص TLA (v18/v19) — ليست كتابة المعجم' }; });
        xs.forEach(function (r) { TIER.set(r, r.hx === hq ? 1 : r.hx.indexOf(hq) === 0 ? 2 : 3); });
        current = tierSort(current.concat(xs), TIER);
      }
    }
    if (q && APPROX) current.forEach(function (r) { r._mt = null; });
      RC.key = key; RC.list = current;
      }
    }
    RC.drawnKey = key; RC.drawn = 0;
    box.textContent = '';
    var label = drawOn ? 'نتائج البحث بالرسم' + (DR.any ? ' (في أي مكان)' : ' (بنفس الترتيب)') : spaced ? 'كلمات بالعلامات: ' + q.split(/\s+/).join(' + ') : (spaced === false ? 'ما فيه علامة لفظها أحد هذه الأجزاء: ' + q.split(/\s+/).join(' + ') + ' —' : '') + (q ? (MEAN ? 'نتائج البحث بالمعنى' : APPROX ? 'نتائج البحث التقريبي' : LOCKW ? 'نفس اللفظ بالضبط' : 'نتائج المطابقة الحرفية') : (tab === 'search' && !anyFilter() ? 'بطاقات لها هيروغليفي وترجمة عربية' : ''));
    $('summary').textContent = current.length
      ? (label ? label + ': ' : '') + current.length.toLocaleString('ar-EG') + (inDict ? ' بطاقة' : ' كلمة') + (CAT !== 'all' && tab === 'search' && !GROUPY[CAT] ? ' (المصنّفة في المصدر)' : '')
      : '';
    if (!current.length) { box.append(h('div', { class: 'empty', text: emptyText() })); renderMore(); return; }
    drawMore(box);
  }
  var HITS = [];
  var RC = { key: null, list: null, drawnKey: null, drawn: 0, raw: null, rawQ: '', rawB: '' }, DV = 0, SVGN = 0;
  // add only the cards not yet on screen (first page, or the next page after «عرض المزيد»)
  function drawMore(box) {
    var upto = Math.min(shown, current.length);
    if (RC.drawn < upto) {
      var frag = document.createDocumentFragment();
      current.slice(RC.drawn, upto).forEach(function (r) { frag.append(makeCard(r)); });
      box.append(frag); RC.drawn = upto;
    }
    renderMore();
  }
  // typing more letters of the same search can only narrow the matches: search inside the previous matches instead of
  // the whole dictionary. Not used for codes/digits or hieroglyph input, the lock, meaning or approximate modes.
  function narrowBase(base, bkey, q) {
    if (RC.raw && RC.rawB === bkey && !LOCKW && !MEAN && !APPROX && q.length > RC.rawQ.length && q.indexOf(RC.rawQ) === 0
      && !/[0-9]/.test(q) && !/[\u{13000}-\u{1342F}]/u.test(q)) return RC.raw;
    return base;
  }


  /* ---------- sections: home + library sub-bar ---------- */

  function statsModal() {
    var now = Date.now(), ks = Object.keys(S.srs), box = [0, 0, 0, 0, 0, 0], due = 0;
    ks.forEach(function (k) { var e = S.srs[k]; box[Math.min(5, e.b || 0)]++; if (e.d <= now) due++; });
    var learned = ks.filter(function (k) { return S.srs[k].b >= 3; }).length;
    function row(l, v) { return h('div', { class: 'strow' }, h('span', { text: l }), h('b', { text: Number(v).toLocaleString('ar-EG') })); }
    var wk = Object.keys(S.edits).length, mine = S.words.length;
    openModal([h('h2', { text: 'تقدّمي' }),
      row('كلمات بدأت دراستها', ks.length), row('متقنة (٣ مستويات فأكثر)', learned), row('مستحقة للمراجعة الآن', due),
      h('div', { class: 'note', text: 'توزيع المستويات (٠ جديدة ← ٥ متقنة)' }),
      h('div', { class: 'stbars' }, box.map(function (n, i) { var mx = Math.max.apply(null, box) || 1; return h('div', { class: 'stb' }, h('div', { class: 'stbf', style: 'height:' + Math.round(n / mx * 70) + 'px' }), h('div', { text: String(i) }), h('div', { class: 'stn', text: String(n) })); })),
      row('كلمات في المفضلة', S.fav.length), row('كلمات أضفتها', mine), row('ترجمات عدّلتها', wk), row('ملاحظات في الدفتر', S.nb.length),
      h('div', { class: 'row' }, h('button', { class: 'btn pri', text: 'ابدأ المراجعة', onclick: function () { closeModal(); openStudy(); } }), h('button', { class: 'btn', text: 'إغلاق', onclick: closeModal }))]);
  }
  function renderSubbar() {
    var b = $('subbar'); if (!b) return;
    var pb0 = document.getElementById('pickbar'); if (pb0 && sect !== 'signs') pb0.remove();
    b.classList.remove('scroll');
    if (sect === 'signs') { b.style.display = ''; b.textContent = ''; renderSubbarSigns(b); return; }
    if (sect !== 'lib') { b.style.display = 'none'; b.textContent = ''; return; }
    b.style.display = ''; b.textContent = '';
    [['fav', '★ المفضلة'], ['mine', '✎ كلماتي'], ['hist', '↺ السجل']].forEach(function (x) {
      b.append(h('button', { class: libSub === x[0] ? 'on' : '', text: x[1], onclick: function () { libSub = x[0]; tab = x[0]; shown = PAGE; render(); window.scrollTo(0, 0); } }));
    });
    b.append(h('button', { text: '📓 الدفتر', onclick: notebookModal }), h('button', { text: '📊 تقدّمي', onclick: statsModal }));
    if (libSub === 'mine') b.append(h('button', { text: '＋ إضافة كلمة', onclick: addWordModal }));
  }
  function setNav(t) { sect = t; Array.prototype.forEach.call($('nav').children, function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); }); }
  function renderHome() {
    var box = $('list'); box.textContent = '';
    var wrap = h('div', { class: 'home' });
    wrap.append(h('div', { class: 'hgo' },
      h('button', { onclick: function () { setTab('search'); } }, h('span', { class: 'g', text: '⌕' }), 'القاموس'),
      h('button', { onclick: function () { setTab('signs'); } }, h('span', { class: 'g', text: '◈' }), 'العلامات'),
      h('button', { onclick: function () { setTab('study'); } }, h('span', { class: 'g', text: '🎓' }), 'التعلّم')));
    var now = Date.now(), due = 0;
    Object.keys(S.srs).forEach(function (k) { if (S.srs[k].d <= now) due++; });
    if (due) wrap.append(h('button', { class: 'hrev', text: 'مراجعة اليوم: ' + due.toLocaleString('ar-EG') + ' كلمة', onclick: openStudy }));
    function sec(title, ids, goSub) {
      var rs = ids.map(function (id) { return BYID.get(id); }).filter(Boolean).slice(0, 4);
      var s = h('div', { class: 'hsec' }, h('h3', { text: title }));
      if (!rs.length) s.append(h('div', { class: 'hempty', text: 'لا شيء بعد.' }));
      else { rs.forEach(function (r) { if (!r._ix) reindex(r); s.append(makeCard(r)); }); s.append(h('button', { class: 'hmore', text: 'عرض الكل ‹', onclick: function () { libSub = goSub; setTab('lib'); } })); }
      wrap.append(s);
    }
    sec('آخر ما زرته', S.hist, 'hist');
    sec('المحفوظة', S.fav, 'fav');
    box.append(wrap);
  }

  /* ---------- sign list (from the book's sign tables) ---------- */
  var SIGNS = [{"k": "s00", "img": "signs/s00_h.png", "p": "أ", "m": "طائر عقاب", "c": "G1", "ch": "𓄿", "n": ""}, {"k": "s01", "img": "signs/s01_h.png", "p": "إ", "m": "قصبة مزدهرة", "c": "M17", "ch": "𓇋", "n": ""}, {"k": "s02", "img": "signs/s02_h.png", "p": "إي – يى", "m": "قصبة مزدهرة مزدوجة", "c": "", "ch": "", "n": " ويُكتب أيضًا «ي» بشرطتين مائلتين"}, {"k": "s03", "img": "signs/s03_h.png", "p": "ع", "m": "ذراع باليد ـ ساعد", "c": "D36", "ch": "𓂝", "n": ""}, {"k": "s04", "img": "signs/s04_h.png", "p": "و", "m": "فرخ السمان", "c": "G43", "ch": "𓅱", "n": "تأتي «و» مختصرة في بعض النصوص"}, {"k": "s05", "img": "signs/s05_h.png", "p": "ب", "m": "ساق بالقدم", "c": "D58", "ch": "𓃀", "n": ""}, {"k": "s06", "img": "signs/s06_h.png", "p": "پ", "m": "مقعد", "c": "Q3", "ch": "𓊪", "n": ""}, {"k": "s07", "img": "signs/s07_h.png", "p": "ف", "m": "حية ذات قرنين", "c": "I9", "ch": "𓆑", "n": ""}, {"k": "s08", "img": "signs/s08_h.png", "p": "م", "m": "بومة", "c": "G17", "ch": "𓅓", "n": ""}, {"k": "s09", "img": "signs/s09_h.png", "p": "ن", "m": "موجة ماء", "c": "N35", "ch": "𓈖", "n": ""}, {"k": "s10", "img": "signs/s10_h.png", "p": "ر", "m": "فم", "c": "D21", "ch": "𓂋", "n": ""}, {"k": "s11", "img": "signs/s11_h.png", "p": "ه", "m": "مدخل وفناء بيت", "c": "O4", "ch": "𓉔", "n": ""}, {"k": "s12", "img": "signs/s12_h.png", "p": "ح", "m": "جديلة من الكتان", "c": "V28", "ch": "𓎛", "n": ""}, {"k": "s13", "img": "signs/s13_h.png", "p": "خ", "m": "مشيمة الطفل", "c": "Aa1", "ch": "𓐍", "n": ""}, {"k": "s14", "img": "signs/s14_h.png", "p": "غ", "m": "بطن حيوان ثديي", "c": "F32", "ch": "𓄡", "n": ""}, {"k": "s15", "img": "signs/s15_h.png", "p": "ز", "m": "مزلاج باب", "c": "O34", "ch": "𓊃", "n": ""}, {"k": "s16", "img": "signs/s16_h.png", "p": "س", "m": "منديل مطوي", "c": "S29", "ch": "𓋴", "n": ""}, {"k": "s17", "img": "signs/s17_h.png", "p": "ش", "m": "حوض ماء", "c": "N37", "ch": "𓈙", "n": ""}, {"k": "s18", "img": "signs/s18_h.png", "p": "ق", "m": "تل رملي", "c": "N29", "ch": "𓈎", "n": ""}, {"k": "s19", "img": "signs/s19_h.png", "p": "ك", "m": "سلة من الخوص ذات أذن واحدة", "c": "V31", "ch": "𓎡", "n": ""}, {"k": "s20", "img": "signs/s20_h.png", "p": "ج", "m": "حمالة زير", "c": "W11", "ch": "𓎼", "n": ""}, {"k": "s21", "img": "signs/s21_h.png", "p": "ت", "m": "نصف رغيف من الخبز", "c": "X1", "ch": "𓏏", "n": ""}, {"k": "s22", "img": "signs/s22_h.png", "p": "ث", "m": "عقال دواب", "c": "V13", "ch": "𓍿", "n": "تأتي «ت» مفخمة"}, {"k": "s23", "img": "signs/s23_h.png", "p": "د", "m": "يد", "c": "D46", "ch": "𓂧", "n": ""}, {"k": "s24", "img": "signs/s24_h.png", "p": "چ", "m": "ثعبان", "c": "I10", "ch": "𓆓", "n": ""}, {"k": "s25", "img": "signs/s25_h.png", "p": "ل", "m": "أسد", "c": "E23", "ch": "𓃭", "n": "جاء من العهد البطلمي"}, {"k": "s26", "img": "signs/s26_h.png", "p": "أب", "m": "أزميل", "c": "U23", "ch": "𓍋", "n": "وجاء أيضًا في بعض النصوص «مر»"}, {"k": "s27", "img": "signs/s27_h.png", "p": "إن", "m": "سمكة بلطي", "c": "K1", "ch": "𓆛", "n": ""}, {"k": "s28", "img": "signs/s28_h.png", "p": "إر", "m": "عين", "c": "D4", "ch": "𓁹", "n": ""}, {"k": "s29", "img": "signs/s29_k.png", "p": "عا", "m": "عمود", "c": "O29", "ch": "𓉻", "n": ""}, {"k": "s30", "img": "signs/s30_h.png", "p": "وپ", "m": "قرن ثور", "c": "F13", "ch": "𓄋", "n": ""}, {"k": "s31", "img": "signs/s31_h.png", "p": "ون", "m": "أرنب", "c": "E34", "ch": "𓃹", "n": ""}, {"k": "s32", "img": "signs/s32_k.png", "p": "وچ", "m": "عصا وحولها حبل ملفوف", "c": "V24", "ch": "𓎗", "n": ""}, {"k": "s33", "img": "signs/s33_h.png", "p": "بح", "m": "سن فيل", "c": "F18", "ch": "𓄑", "n": ""}, {"k": "s34", "img": "signs/s34_h.png", "p": "پح", "m": "مؤخرة أسد", "c": "F22", "ch": "𓄖", "n": ""}, {"k": "s35", "img": "signs/s35_h.png", "p": "حر", "m": "وجه", "c": "D2", "ch": "𓁷", "n": ""}, {"k": "s36", "img": "signs/s36_h.png", "p": "مر", "m": "فأس", "c": "U6", "ch": "𓌸", "n": ""}, {"k": "s37", "img": "signs/s37_h.png", "p": "نس", "m": "لسان", "c": "F20", "ch": "𓄓", "n": ""}, {"k": "s38", "img": "signs/s38_h.png", "p": "خت", "m": "فرع شجرة", "c": "M3", "ch": "𓆱", "n": ""}, {"k": "s39", "img": "signs/s39_h.png", "p": "چو", "m": "تل رملي", "c": "N26", "ch": "𓈋", "n": ""}, {"k": "s40", "img": "signs/s40_h.png", "p": "شو", "m": "ريشة", "c": "H6", "ch": "𓆄", "n": ""}, {"k": "s41", "img": "signs/s41_h.png", "p": "أو", "m": "ضلوع ونخاع شوكي", "c": "F40", "ch": "𓄫", "n": ""}, {"k": "s42", "img": "signs/s42_h.png", "p": "إو", "m": "عجل صغير ـ ولد الظبية", "c": "E9", "ch": "𓃛", "n": ""}, {"k": "s43", "img": "signs/s43_h.png", "p": "إس", "m": "حزمة من البوص", "c": "M40", "ch": "𓇩", "n": ""}, {"k": "s44", "img": "signs/s44_h.png", "p": "عچ", "m": "مكوك", "c": "V26", "ch": "𓎙", "n": ""}, {"k": "s45", "img": "signs/s45_k.png", "p": "وا", "m": "وهق", "c": "V4", "ch": "𓍯", "n": ""}, {"k": "s46", "img": "signs/s46_h.png", "p": "وع", "m": "شص", "c": "T21", "ch": "𓌡", "n": ""}, {"k": "s47", "img": "signs/s47_h.png", "p": "ون", "m": "زهرة", "c": "M42", "ch": "𓇬", "n": ""}, {"k": "s48", "img": "signs/s48_k.png", "p": "عق", "m": "غاق، طائر مائي لونه أسود", "c": "G35", "ch": "𓅧", "n": "غراب الماء"}, {"k": "s49", "img": "signs/s49_h.png", "p": "ور", "m": "خطاف، طائر سريع الطيران", "c": "G36", "ch": "𓅨", "n": ""}, {"k": "s50", "img": "signs/s50_k.png", "p": "با", "m": "طائر لقلاق", "c": "G29", "ch": "𓅡", "n": "طائر الجابيرو"}, {"k": "s51", "img": "signs/s51_h.png", "p": "پا", "m": "بطة محلقة", "c": "G40", "ch": "𓅮", "n": ""}, {"k": "s52", "img": "signs/s52_h.png", "p": "نر", "m": "نسر", "c": "G14", "ch": "𓅐", "n": "وجاء أيضًا في بعض النصوص «موت»"}, {"k": "s53", "img": "signs/s53_h.png", "p": "نح", "m": "دجاج إفريقي أسود اللون به نقط بيضاء", "c": "G21", "ch": "𓅘", "n": ""}, {"k": "s54", "img": "signs/s54_h.png", "p": "سا", "m": "بطة", "c": "G39", "ch": "𓅭", "n": ""}, {"k": "s55", "img": "signs/s55_k.png", "p": "ثا", "m": "فرخ بط", "c": "G47", "ch": "𓅷", "n": ""}, {"k": "s56", "img": "signs/s56_h.png", "p": "جم", "m": "أبومنجل", "c": "G28", "ch": "𓅠", "n": ""}, {"k": "s57", "img": "signs/s57_h.png", "p": "غن", "m": "جلد عنزة", "c": "F26", "ch": "𓄚", "n": ""}, {"k": "s58", "img": "signs/s58_k.png", "p": "غن", "m": "ساعدان يجدفان", "c": "D33", "ch": "𓂙", "n": ""}, {"k": "s59", "img": "signs/s59_m.png", "p": "پر", "m": "بيت ـ منزل (رسم تخطيطي)", "c": "O1", "ch": "𓉐", "n": ""}, {"k": "s60", "img": "signs/s60_m.png", "p": "مى", "m": "جرة لبن", "c": "W19", "ch": "𓏇", "n": ""}, {"k": "s61", "img": "signs/s61_n.png", "p": "مو", "m": "ماء أمواج", "c": "N35A", "ch": "𓈗", "n": ""}, {"k": "s62", "img": "signs/s62_n.png", "p": "من", "m": "لوحة لعب", "c": "Y5", "ch": "𓏠", "n": "لعبة (سنت)"}, {"k": "s63", "img": "signs/s63_n.png", "p": "مح", "m": "سوط", "c": "V22", "ch": "𓎔", "n": ""}, {"k": "s64", "img": "signs/s64_n.png", "p": "مت", "m": "عضو ذكري", "c": "D52", "ch": "𓂸", "n": ""}, {"k": "s65", "img": "signs/s65_n.png", "p": "مس", "m": "جراب العورة من الجلد", "c": "F31", "ch": "𓄟", "n": ""}, {"k": "s66", "img": "signs/s66_n.png", "p": "نو", "m": "قدوم", "c": "U19", "ch": "𓍇", "n": ""}, {"k": "s67", "img": "signs/s67_n.png", "p": "نو", "m": "قدر", "c": "W24", "ch": "𓏌", "n": ""}, {"k": "s68", "img": "signs/s68_n.png", "p": "نب", "m": "سلة", "c": "V30", "ch": "𓎟", "n": ""}, {"k": "s69", "img": "signs/s69_n.png", "p": "نن", "m": "نبات البوص", "c": "M22", "ch": "𓇑", "n": "في الكتاب جاء النطق والمعنى مبدّلين في هذا الصف"}, {"k": "s70", "img": "signs/s70_n.png", "p": "حن", "m": "ضغث من العشب", "c": "M2", "ch": "𓆰", "n": ""}, {"k": "s71", "img": "signs/s71_n.png", "p": "نم", "m": "سكين في إناء", "c": "T34", "ch": "𓌰", "n": ""}, {"k": "s72", "img": "signs/s72_t.png", "p": "رو", "m": "أسد رابض", "c": "E23", "ch": "𓃭", "n": ""}, {"k": "s73", "img": "signs/s73_t.png", "p": "حم", "m": "بئر ـ مهبل", "c": "N41", "ch": "𓈞", "n": ""}, {"k": "s74", "img": "signs/s74_t.png", "p": "چر", "m": "باقة ـ سلة فواكه", "c": "M36", "ch": "𓇥", "n": ""}, {"k": "s75", "img": "signs/s75_t.png", "p": "چد", "m": "عمود أوزيريس", "c": "R11", "ch": "𓊽", "n": ""}, {"k": "s76", "img": "signs/s76_t.png", "p": "حس", "m": "إبريق", "c": "W14", "ch": "𓎿", "n": ""}, {"k": "s77", "img": "signs/s77_t.png", "p": "سك", "m": "مكنسة", "c": "V29", "ch": "𓎝", "n": "وجاء أيضًا في بعض النصوص «واح»"}, {"k": "s78", "img": "signs/s78_t.png", "p": "سا", "m": "حبل يربط به البعير", "c": "V16", "ch": "𓎂", "n": ""}, {"k": "s79", "img": "signs/s79_t.png", "p": "سن", "m": "سن السهم (النصل)", "c": "T22", "ch": "𓌢", "n": ""}, {"k": "s80", "img": "signs/s80_t.png", "p": "حچ", "m": "مقمعة بيضاء", "c": "T3", "ch": "𓌉", "n": ""}, {"k": "s81", "img": "signs/s81_t.png", "p": "خا", "m": "لوتس", "c": "M9", "ch": "𓆸", "n": ""}, {"k": "s82", "img": "signs/s82_t.png", "p": "ست", "m": "جلد يخترقه سهم", "c": "F29", "ch": "𓄝", "n": ""}, {"k": "s83", "img": "signs/s83_u.png", "p": "سو", "m": "نبات البوص", "c": "M23", "ch": "𓇓", "n": ""}, {"k": "s84", "img": "signs/s84_u.png", "p": "خع", "m": "شمس مشرقة", "c": "N28", "ch": "𓈍", "n": ""}, {"k": "s85", "img": "signs/s85_u.png", "p": "غا", "m": "سمكة القنوم", "c": "K4", "ch": "𓆞", "n": ""}, {"k": "s86", "img": "signs/s86_u.png", "p": "سا", "m": "صندوق بغطاء", "c": "Aa18", "ch": "𓐠", "n": "رُسمت في الدولة القديمة بشكل آخر (مذكور في الكتاب)"}, {"k": "s87", "img": "signs/s87_u.png", "p": "شا", "m": "بركة فوقها لوتس", "c": "M8", "ch": "𓆷", "n": ""}, {"k": "s88", "img": "signs/s88_u.png", "p": "شن", "m": "حبل", "c": "V7", "ch": "𓍲", "n": ""}, {"k": "s89", "img": "signs/s89_u.png", "p": "شس", "m": "حبل", "c": "V6", "ch": "𓍱", "n": ""}, {"k": "s90", "img": "signs/s90_u.png", "p": "شد", "m": "قربة", "c": "F30", "ch": "𓄞", "n": ""}, {"k": "s91", "img": "signs/s91_u.png", "p": "قد", "m": "شاقول أداة البناؤون لضبط الاستقامة", "c": "Aa28", "ch": "𓐪", "n": ""}, {"k": "s92", "img": "signs/s92_u.png", "p": "كا", "m": "ساعدان مرفوعان", "c": "D28", "ch": "𓂓", "n": ""}, {"k": "s93", "img": "signs/s93_u.png", "p": "كم", "m": "جلد تمساح", "c": "I6", "ch": "𓆎", "n": ""}, {"k": "s94", "img": "signs/s94_u.png", "p": "جس", "m": "ضلع غزال أو جزء من شاطئ", "c": "Aa13", "ch": "𓐛", "n": ""}, {"k": "s95", "img": "signs/s95_v.png", "p": "تا", "m": "فرن الفخاري أو بوتقة", "c": "U30", "ch": "𓍔", "n": ""}, {"k": "s96", "img": "signs/s96_v.png", "p": "تى", "m": "مدق أو مطرقة", "c": "U33", "ch": "𓍘", "n": ""}, {"k": "s97", "img": "signs/s97_v.png", "p": "تم", "m": "زحافة", "c": "U15", "ch": "𓍃", "n": ""}, {"k": "s98", "img": "signs/s98_w.png", "p": "چا", "m": "مشعل نار", "c": "U28", "ch": "𓍑", "n": ""}, {"k": "s99", "img": "signs/s99_y.png", "p": "حتپ", "m": "رغيف على حصيرة", "c": "R4", "ch": "𓊵", "n": ""}, {"k": "s100", "img": "signs/s100_y.png", "p": "نثر", "m": "لواء علم", "c": "R8", "ch": "𓊹", "n": ""}, {"k": "s101", "img": "signs/s101_y.png", "p": "نفر", "m": "القلب والرئتان والقصبة الهوائية", "c": "F35", "ch": "𓄤", "n": ""}, {"k": "s102", "img": "signs/s102_y.png", "p": "أخت", "m": "شمس تشرق بين جبلين", "c": "N27", "ch": "𓈌", "n": ""}, {"k": "s103", "img": "signs/s103_y.png", "p": "عنخ", "m": "رباط النعال", "c": "S34", "ch": "𓋹", "n": ""}, {"k": "s104", "img": "signs/s104_y.png", "p": "حقا", "m": "عصا معقوفة", "c": "S38", "ch": "𓋾", "n": ""}, {"k": "s105", "img": "signs/s105_y.png", "p": "خپرى", "m": "جعران", "c": "L1", "ch": "𓆣", "n": ""}, {"k": "s106", "img": "signs/s106_y.png", "p": "خرو", "m": "مجداف", "c": "P8", "ch": "𓊤", "n": ""}, {"k": "s107", "img": "signs/s107_y.png", "p": "سچم", "m": "أذن بقرة", "c": "F21", "ch": "𓄔", "n": ""}, {"k": "s108", "img": "signs/s108_y.png", "p": "سما", "m": "القصبة الهوائية والرئتين", "c": "F36", "ch": "𓄥", "n": ""}, {"k": "s109", "img": "signs/s109_y.png", "p": "سبا", "m": "نجم", "c": "N14", "ch": "𓇼", "n": ""}, {"k": "s110", "img": "signs/s110_y.png", "p": "وعب", "m": "قدم بشرية تحمل قدر ماء", "c": "D60", "ch": "𓃂", "n": ""}, {"k": "s111", "img": "signs/s111_y.png", "p": "حات", "m": "الأجزاء الأمامية للأسد", "c": "F4", "ch": "𓄂", "n": ""}, {"k": "s112", "img": "signs/s112_y.png", "p": "نخت", "m": "يد ممسكا بعصا", "c": "D40", "ch": "𓂡", "n": ""}, {"k": "s113", "img": "signs/s113_y.png", "p": "چبا", "m": "عوامات من نبات الأسل", "c": "T25", "ch": "𓌥", "n": ""}, {"k": "s114", "img": "signs/s114_y.png", "p": "تييو", "m": "نوع من الصقور", "c": "G4", "ch": "𓅂", "n": ""}, {"k": "s115", "img": "signs/s115_y.png", "p": "چبع", "m": "إصبع ـ إبهام مرفوع", "c": "D50", "ch": "𓂭", "n": ""}, {"k": "s116", "img": "signs/s116_y.png", "p": "موت", "m": "أنثى العقاب", "c": "G14", "ch": "𓅐", "n": "أنظر (نر)"}, {"k": "s117", "img": "signs/s117_y.png", "p": "واح", "m": "مكنسة", "c": "V29", "ch": "𓎝", "n": "أنظر (سك)"}, {"k": "s118", "img": "signs/s118_y.png", "p": "إون", "m": "عمود", "c": "O28", "ch": "𓉺", "n": ""}, {"k": "s119", "img": "signs/s119_y.png", "p": "ر (دى)", "m": "رغيف خبز", "c": "X8", "ch": "𓏙", "n": ""}, {"k": "s120", "img": "signs/s120_y.png", "p": "ر (دى)", "m": "ذراع واليد تمسك رغيفًا", "c": "D37", "ch": "𓂞", "n": ""}, {"k": "s121", "img": "signs/s121_y.png", "p": "إمى", "m": "ذراع واليد تمسك رغيفًا", "c": "D38", "ch": "𓂟", "n": ""}, {"k": "s122", "img": "signs/s122_y.png", "p": "نچم", "m": "قرن خروب", "c": "M29", "ch": "𓇛", "n": ""}, {"k": "s123", "img": "signs/s123_y.png", "p": "واس", "m": "صولجان", "c": "S40", "ch": "𓌀", "n": "انظر (چعم)"}, {"k": "s124", "img": "signs/s124_y.png", "p": "عحع", "m": "صاري مركب", "c": "P6", "ch": "𓊢", "n": ""}, {"k": "s125", "img": "signs/s125_y.png", "p": "مچات", "m": "لفة بردي مربوطة ومختومة", "c": "", "ch": "", "n": "دولة قديمة"}, {"k": "s126", "img": "signs/s126_y.png", "p": "مچات", "m": "لفة بردي مربوطة ومختومة", "c": "Y2", "ch": "𓏝", "n": ""}, {"k": "s127", "img": "signs/s127_y.png", "p": "مچات", "m": "لفة بردي مربوطة ومختومة", "c": "Y1", "ch": "𓏛", "n": "جاءت من عهد الدولة الوسطى الأسرة الثانية عشرة"}, {"k": "s128", "img": "signs/s128_y.png", "p": "مچات", "m": "لفة بردي مربوطة ومختومة", "c": "Y1A", "ch": "𓏜", "n": ""}, {"k": "s129", "img": "signs/s129_x.png", "p": "ي", "m": "شرطتان مائلتان", "c": "Z4", "ch": "𓏭", "n": ""}, {"k": "s130", "img": "signs/ph_U36.png", "p": "", "m": "", "c": "U36", "ch": "𓍛", "n": ""}, {"k": "s131", "img": "signs/ph_M15.png", "p": "", "m": "", "c": "M15", "ch": "𓇇", "n": ""}, {"k": "s132", "img": "signs/ph_D43.png", "p": "", "m": "", "c": "D43", "ch": "𓂤", "n": ""}, {"k": "s133", "img": "signs/ph_M6.png", "p": "", "m": "", "c": "M6", "ch": "𓆵", "n": ""}, {"k": "s134", "img": "signs/ph_U25.png", "p": "", "m": "", "c": "U25", "ch": "𓍎", "n": ""}, {"k": "s135", "img": "signs/ph_U26.png", "p": "", "m": "", "c": "U26", "ch": "𓍏", "n": ""}, {"k": "s136", "img": "signs/ph_U22.png", "p": "", "m": "", "c": "U22", "ch": "𓍊", "n": ""}, {"k": "s137", "img": "signs/ph_U24.png", "p": "", "m": "", "c": "U24", "ch": "𓍍", "n": ""}, {"k": "s138", "img": "signs/ph_U34.png", "p": "", "m": "", "c": "U34", "ch": "𓍙", "n": ""}, {"k": "s139", "img": "signs/ph_G30.png", "p": "", "m": "", "c": "G30", "ch": "𓅢", "n": ""}, {"k": "s140", "img": "signs/ph_M7.png", "p": "", "m": "", "c": "M7", "ch": "𓆶", "n": ""}, {"k": "s141", "img": "signs/ph_D44.png", "p": "", "m": "", "c": "D44", "ch": "𓂥", "n": ""}, {"k": "s142", "img": "signs/ph_G31.png", "p": "", "m": "", "c": "G31", "ch": "𓅣", "n": ""}, {"k": "s143", "img": "signs/ph_K2.png", "p": "", "m": "", "c": "K2", "ch": "𓆜", "n": ""}, {"k": "s144", "img": "signs/ph_U37.png", "p": "", "m": "", "c": "U37", "ch": "𓍜", "n": ""}, {"k": "s145", "img": "signs/ph_D47.png", "p": "", "m": "", "c": "D47", "ch": "𓂩", "n": ""}];
  function sgv(o, f) { var e = S.sg[o.k]; return (e && Object.prototype.hasOwnProperty.call(e, f)) ? e[f] : o[f]; }
  function wordsWith(o) {
    if (!o.ch) return [];
    return ALL.filter(function (r) { return r.h && r.h.indexOf(o.ch) !== -1; });
  }
  function renderBookSigns() {
    var box = $('list'), q = query.trim().toLowerCase();
    var list = SIGNS;
    if (q) {
      var byP = SIGNS.filter(function (o) { return sgv(o, 'p').toLowerCase().replace(/[()\s]/g, '').indexOf(q.replace(/[()\s]/g, '')) === 0; });
      if (!byP.length) byP = SIGNS.filter(function (o) { return sgv(o, 'p').toLowerCase().indexOf(q) !== -1; });
      list = byP.length ? byP : SIGNS.filter(function (o) { return [sgv(o, 'm'), o.c, sgv(o, 'n')].join(' ').toLowerCase().indexOf(q) !== -1; });
    }
    $('summary').textContent = list.length ? 'الرموز: ' + list.length.toLocaleString('ar-EG') + ' رمزًا (من جداول الكتاب)' : '';
    if (!list.length) { box.append(h('div', { class: 'empty', text: 'لا توجد رموز مطابقة.' })); $('morewrap').textContent = ''; return; }
    var GROUPS = [[0, 'العلامات ذات الصوت الواحد (الأبجدية)'], [26, 'العلامات ذات الصوتين'], [61, 'العلامات ذات الأصوات الثلاثة'], [125, 'العلامات الرباعية الصوت'], [129, 'علامات إضافية (بانتظار الصور والبيانات)']];
    var grid = h('div', { class: 'sgrid' });
    list.forEach(function (o) {
      var idx = SIGNS.indexOf(o);
      if (!q) GROUPS.forEach(function (g) { if (g[0] === idx) grid.append(h('div', { class: 'sghead', text: g[1] })); });
      var p = sgv(o, 'p'), m = sgv(o, 'm');
      var sv0 = svgFor(o.c, o.ch), im = sv0 ? svgImg(sv0) : h('img', { src: o.img, alt: o.c || '', class: 'sgimg', loading: 'lazy' });
      grid.append(h('button', { class: 'sgcard', onclick: function () { signModal(o); } },
        h('div', { class: 'sgbox' }, im),
        h('div', { class: 'sgp', text: p || '—' }),
        h('div', { class: 'sgm', text: m || 'بانتظار البيانات' }),
        o.c ? h('div', { class: 'sgc', text: o.c }) : null));
    });
    box.append(grid); $('morewrap').textContent = '';
  }

  /* ---------- sign encyclopedia (Gardiner list: 926 signs, code → glyph from the Unicode character names) ---------- */
  var CAT_ORDER_G = ['A','B','C','D','E','F','G','H','I','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y','Z','Aa','NL','NU','misc'];
  var CATN = { A: 'الرجل وحِرَفه', B: 'المرأة وحِرَفها', C: 'آلهة بهيئة بشرية', D: 'أجزاء جسم الإنسان', E: 'الثدييات', F: 'أجزاء الثدييات', G: 'الطيور', H: 'أجزاء الطيور', I: 'البرمائيات والزواحف', K: 'الأسماك وأجزاؤها', L: 'اللافقاريات والحيوانات الصغيرة', M: 'الأشجار والنباتات', N: 'السماء والأرض والماء', O: 'المباني وأجزاؤها', P: 'السفن وأجزاؤها', Q: 'أثاث البيت والجنائز', R: 'أثاث المعابد والرموز المقدسة', S: 'التيجان والملابس والعصي', T: 'الحرب والصيد والذبح', U: 'الزراعة والحرف والمهن', V: 'الحبال والألياف والسلال والأكياس', W: 'الأواني الحجرية والفخارية', X: 'الأرغفة والكعك', Y: 'الكتابة والألعاب والموسيقى', Z: 'الخطوط ورموز مشتقة من الهيراطيقية', Aa: 'غير مصنّف', NL: 'إضافات يونيكود (قائمة Gardiner الموسّعة)', NU: 'إضافات يونيكود (قائمة Gardiner الموسّعة)', misc: 'علامات أخرى ومتغيّرات (JSesh وAbydos)' };
  var NOIMG = {"B1":"𓁐","D48":"𓂪","D54":"𓂻","E4":"𓃕","E28A":"𓃳","M15A":"𓇈","NL1":"𓈠","NL2":"𓈡","NL3":"𓈢","NL4":"𓈣","NL5":"𓈤","NL5A":"𓈥","NL6":"𓈦","NL7":"𓈧","NL8":"𓈨","NL9":"𓈩","NL10":"𓈪","NL11":"𓈫","NL12":"𓈬","NL13":"𓈭","NL14":"𓈮","NL15":"𓈯","NL16":"𓈰","NL17":"𓈱","NL17A":"𓈲","NL18":"𓈳","NL19":"𓈴","NL20":"𓈵","NU1":"𓈶","NU2":"𓈷","NU3":"𓈸","NU4":"𓈹","NU5":"𓈺","NU6":"𓈻","NU7":"𓈼","NU8":"𓈽","NU9":"𓈾","NU10":"𓈿","NU10A":"𓉀","NU11":"𓉁","NU11A":"𓉂","NU12":"𓉃","NU13":"𓉄","NU14":"𓉅","NU15":"𓉆","NU16":"𓉇","NU17":"𓉈","NU18":"𓉉","NU18A":"𓉊","NU19":"𓉋","NU20":"𓉌","NU21":"𓉍","NU22":"𓉎","NU22A":"𓉏","U27":"𓍐","X8A":"𓏚","Z1":"𓏤","Z16H":"𓐌","V11D":"𓐯"};
  var GCMAP = {"M7A":"\u{F0D01}","M43A":"\u{F0D02}","L17":"\u{F0D03}","A1":"𓀀","A10":"𓀌","A11":"𓀍","A12":"𓀎","A13":"𓀏","A14":"𓀐","A14A":"𓀑","A15":"𓀒","A16":"𓀓","A17":"𓀔","A17A":"𓀕","A18":"𓀖","A19":"𓀗","A2":"𓀁","A20":"𓀘","A21":"𓀙","A22":"𓀚","A23":"𓀛","A24":"𓀜","A25":"𓀝","A26":"𓀞","A27":"𓀟","A28":"𓀠","A29":"𓀡","A3":"𓀂","A30":"𓀢","A31":"𓀣","A32":"𓀤","A32A":"𓀥","A33":"𓀦","A34":"𓀧","A35":"𓀨","A36":"𓀩","A37":"𓀪","A38":"𓀫","A39":"𓀬","A4":"𓀃","A40":"𓀭","A40A":"𓀮","A41":"𓀯","A42":"𓀰","A42A":"𓀱","A43":"𓀲","A43A":"𓀳","A44":"𓀴","A45":"𓀵","A45A":"𓀶","A46":"𓀷","A47":"𓀸","A48":"𓀹","A49":"𓀺","A5":"𓀄","A50":"𓀻","A51":"𓀼","A52":"𓀽","A53":"𓀾","A54":"𓀿","A55":"𓁀","A56":"𓁁","A57":"𓁂","A58":"𓁃","A59":"𓁄","A5A":"𓀅","A6":"𓀆","A60":"𓁅","A61":"𓁆","A62":"𓁇","A63":"𓁈","A64":"𓁉","A65":"𓁊","A66":"𓁋","A67":"𓁌","A68":"𓁍","A69":"𓁎","A6A":"𓀇","A6B":"𓀈","A7":"𓀉","A70":"𓁏","A8":"𓀊","A9":"𓀋","Aa10":"𓐘","Aa11":"𓐙","Aa12":"𓐚","Aa13":"𓐛","Aa14":"𓐜","Aa15":"𓐝","Aa16":"𓐞","Aa17":"𓐟","Aa18":"𓐠","Aa19":"𓐡","Aa2":"𓐎","Aa20":"𓐢","Aa21":"𓐣","Aa22":"𓐤","Aa23":"𓐥","Aa24":"𓐦","Aa25":"𓐧","Aa26":"𓐨","Aa27":"𓐩","Aa28":"𓐪","Aa29":"𓐫","Aa3":"𓐏","Aa30":"𓐬","Aa31":"𓐭","Aa32":"𓐮","Aa4":"𓐐","Aa5":"𓐑","Aa6":"𓐒","Aa7":"𓐓","Aa7A":"𓐔","Aa7B":"𓐕","Aa8":"𓐖","Aa9":"𓐗","B2":"𓁑","B3":"𓁒","B4":"𓁓","B5":"𓁔","B5A":"𓁕","B6":"𓁖","B7":"𓁗","B8":"𓁘","B9":"𓁙","C1":"𓁚","C10":"𓁦","C10A":"𓁧","C11":"𓁨","C12":"𓁩","C13":"𓁪","C14":"𓁫","C15":"𓁬","C16":"𓁭","C17":"𓁮","C18":"𓁯","C19":"𓁰","C2":"𓁛","C20":"𓁱","C21":"𓁲","C22":"𓁳","C23":"𓁴","C24":"𓁵","C2A":"𓁜","C2B":"𓁝","C2C":"𓁞","C3":"𓁟","C4":"𓁠","C5":"𓁡","C6":"𓁢","C7":"𓁣","C8":"𓁤","C9":"𓁥","D1":"𓁶","D10":"𓂀","D11":"𓂁","D12":"𓂂","D13":"𓂃","D14":"𓂄","D15":"𓂅","D16":"𓂆","D17":"𓂇","D18":"𓂈","D19":"𓂉","D20":"𓂊","D22":"𓂌","D23":"𓂍","D24":"𓂎","D25":"𓂏","D26":"𓂐","D27":"𓂑","D27A":"𓂒","D29":"𓂔","D3":"𓁸","D30":"𓂕","D31":"𓂖","D31A":"𓂗","D32":"𓂘","D33":"𓂙","D34":"𓂚","D34A":"𓂛","D35":"𓂜","D38":"𓂟","D39":"𓂠","D41":"𓂢","D42":"𓂣","D45":"𓂦","D46A":"𓂨","D48A":"𓂫","D49":"𓂬","D5":"𓁺","D50A":"𓂮","D50B":"𓂯","D50C":"𓂰","D50D":"𓂱","D50E":"𓂲","D50F":"𓂳","D50G":"𓂴","D50H":"𓂵","D50I":"𓂶","D51":"𓂷","D52A":"𓂹","D53":"𓂺","D54A":"𓂼","D55":"𓂽","D56":"𓂾","D57":"𓂿","D59":"𓃁","D6":"𓁻","D61":"𓃃","D62":"𓃄","D63":"𓃅","D64":"𓃆","D65":"𓃇","D66":"𓃈","D67":"𓃉","D67A":"𓃊","D67B":"𓃋","D67C":"𓃌","D67D":"𓃍","D67E":"𓃎","D67F":"𓃏","D67G":"𓃐","D67H":"𓃑","D7":"𓁼","D8":"𓁽","D8A":"𓁾","D9":"𓁿","E1":"𓃒","E10":"𓃝","E11":"𓃞","E12":"𓃟","E13":"𓃠","E14":"𓃡","E15":"𓃢","E16":"𓃣","E16A":"𓃤","E17":"𓃥","E17A":"𓃦","E18":"𓃧","E19":"𓃨","E2":"𓃓","E20":"𓃩","E20A":"𓃪","E21":"𓃫","E22":"𓃬","E24":"𓃮","E25":"𓃯","E26":"𓃰","E27":"𓃱","E28":"𓃲","E29":"𓃴","E3":"𓃔","E30":"𓃵","E31":"𓃶","E32":"𓃷","E33":"𓃸","E34":"𓃹","E34A":"𓃺","E36":"𓃻","E37":"𓃼","E38":"𓃽","E5":"𓃖","E6":"𓃗","E7":"𓃘","E8":"𓃙","E8A":"𓃚","E9A":"𓃜","F1":"𓃾","F10":"𓄈","F11":"𓄉","F12":"𓄊","F13":"𓄋","F13A":"𓄌","F14":"𓄍","F15":"𓄎","F16":"𓄏","F17":"𓄐","F18":"𓄑","F19":"𓄒","F1A":"𓃿","F2":"𓄀","F20":"𓄓","F21A":"𓄕","F23":"𓄗","F24":"𓄘","F25":"𓄙","F26":"𓄚","F27":"𓄛","F28":"𓄜","F3":"𓄁","F31A":"𓄠","F32":"𓄡","F33":"𓄢","F34":"𓄣","F37":"𓄦","F37A":"𓄧","F38":"𓄨","F38A":"𓄩","F39":"𓄪","F40":"𓄫","F41":"𓄬","F42":"𓄭","F43":"𓄮","F44":"𓄯","F45":"𓄰","F45A":"𓄱","F46":"𓄲","F46A":"𓄳","F47":"𓄴","F47A":"𓄵","F48":"𓄶","F49":"𓄷","F5":"𓄃","F50":"𓄸","F51":"𓄹","F51A":"𓄺","F51B":"𓄻","F51C":"𓄼","F52":"𓄽","F53":"𓄾","F6":"𓄄","F7":"𓄅","F8":"𓄆","F9":"𓄇","G10":"𓅋","G11":"𓅌","G11A":"𓅍","G12":"𓅎","G13":"𓅏","G15":"𓅑","G16":"𓅒","G18":"𓅔","G19":"𓅕","G2":"𓅀","G20":"𓅖","G20A":"𓅗","G21":"𓅘","G22":"𓅙","G23":"𓅚","G24":"𓅛","G25":"𓅜","G26":"𓅝","G26A":"𓅞","G27":"𓅟","G28":"𓅠","G29":"𓅡","G3":"𓅁","G32":"𓅤","G33":"𓅥","G34":"𓅦","G35":"𓅧","G36A":"𓅩","G37":"𓅪","G37A":"𓅫","G38":"𓅬","G39":"𓅭","G4":"𓅂","G40":"𓅮","G41":"𓅯","G42":"𓅰","G43A":"𓅲","G44":"𓅳","G45":"𓅴","G45A":"𓅵","G46":"𓅶","G47":"𓅷","G48":"𓅸","G49":"𓅹","G5":"𓅃","G50":"𓅺","G51":"𓅻","G52":"𓅼","G53":"𓅽","G54":"𓅾","G6":"𓅄","G6A":"𓅅","G7":"𓅆","G7A":"𓅇","G7B":"𓅈","G8":"𓅉","G9":"𓅊","H1":"𓅿","H2":"𓆀","H3":"𓆁","H4":"𓆂","H5":"𓆃","H6A":"𓆅","H7":"𓆆","H8":"𓆇","I1":"𓆈","I10A":"𓆔","I11":"𓆕","I11A":"𓆖","I12":"𓆗","I13":"𓆘","I14":"𓆙","I15":"𓆚","I2":"𓆉","I3":"𓆊","I4":"𓆋","I5":"𓆌","I5A":"𓆍","I6":"𓆎","I7":"𓆏","I8":"𓆐","I9A":"𓆒","K1":"𓆛","K3":"𓆝","K4":"𓆞","K5":"𓆟","K6":"𓆠","K7":"𓆡","K8":"𓆢","L2":"𓆤","L2A":"𓆥","L3":"𓆦","L4":"𓆧","L5":"𓆨","L6":"𓆩","L6A":"𓆪","L7":"𓆫","L8":"𓆬","M1":"𓆭","M10":"𓆹","M10A":"𓆺","M11":"𓆻","M12":"𓆼","M12A":"𓆽","M12B":"𓆾","M12C":"𓆿","M12D":"𓇀","M12E":"𓇁","M12F":"𓇂","M12G":"𓇃","M12H":"𓇄","M13":"𓇅","M14":"𓇆","M16":"𓇉","M16A":"𓇊","M17A":"𓇌","M18":"𓇍","M19":"𓇎","M1A":"𓆮","M1B":"𓆯","M2":"𓆰","M20":"𓇏","M21":"𓇐","M22":"𓇑","M22A":"𓇒","M24":"𓇔","M24A":"𓇕","M25":"𓇖","M26":"𓇗","M27":"𓇘","M28":"𓇙","M28A":"𓇚","M30":"𓇜","M31":"𓇝","M31A":"𓇞","M32":"𓇟","M33":"𓇠","M33A":"𓇡","M33B":"𓇢","M34":"𓇣","M35":"𓇤","M36":"𓇥","M37":"𓇦","M38":"𓇧","M39":"𓇨","M3A":"𓆲","M4":"𓆳","M40":"𓇩","M40A":"𓇪","M41":"𓇫","M42":"𓇬","M43":"𓇭","M44":"𓇮","M5":"𓆴","M8":"𓆷","N1":"𓇯","N10":"𓇸","N11":"𓇹","N12":"𓇺","N13":"𓇻","N14":"𓇼","N15":"𓇽","N16":"𓇾","N17":"𓇿","N18":"𓈀","N18A":"𓈁","N18B":"𓈂","N19":"𓈃","N2":"𓇰","N20":"𓈄","N21":"𓈅","N22":"𓈆","N23":"𓈇","N24":"𓈈","N25":"𓈉","N25A":"𓈊","N26":"𓈋","N3":"𓇱","N30":"𓈏","N31":"𓈐","N32":"𓈑","N33":"𓈒","N33A":"𓈓","N34":"𓈔","N34A":"𓈕","N36":"𓈘","N37A":"𓈚","N38":"𓈛","N39":"𓈜","N4":"𓇲","N40":"𓈝","N42":"𓈟","N5":"𓇳","N6":"𓇴","N7":"𓇵","N8":"𓇶","N9":"𓇷","O10":"𓉡","O10A":"𓉢","O10B":"𓉣","O10C":"𓉤","O11":"𓉥","O12":"𓉦","O13":"𓉧","O14":"𓉨","O15":"𓉩","O16":"𓉪","O17":"𓉫","O18":"𓉬","O19":"𓉭","O19A":"𓉮","O1A":"𓉑","O2":"𓉒","O20":"𓉯","O20A":"𓉰","O21":"𓉱","O22":"𓉲","O23":"𓉳","O24":"𓉴","O24A":"𓉵","O25":"𓉶","O25A":"𓉷","O26":"𓉸","O27":"𓉹","O29":"𓉻","O29A":"𓉼","O3":"𓉓","O30":"𓉽","O30A":"𓉾","O31":"𓉿","O32":"𓊀","O33":"𓊁","O33A":"𓊂","O35":"𓊄","O36":"𓊅","O36A":"𓊆","O36B":"𓊇","O36C":"𓊈","O36D":"𓊉","O37":"𓊊","O38":"𓊋","O39":"𓊌","O40":"𓊍","O41":"𓊎","O42":"𓊏","O43":"𓊐","O44":"𓊑","O45":"𓊒","O46":"𓊓","O47":"𓊔","O48":"𓊕","O49":"𓊖","O5":"𓉕","O50":"𓊗","O50A":"𓊘","O50B":"𓊙","O51":"𓊚","O5A":"𓉖","O6":"𓉗","O6A":"𓉘","O6B":"𓉙","O6C":"𓉚","O6D":"𓉛","O6E":"𓉜","O6F":"𓉝","O7":"𓉞","O8":"𓉟","O9":"𓉠","P1":"𓊛","P10":"𓊦","P11":"𓊧","P1A":"𓊜","P2":"𓊝","P3":"𓊞","P3A":"𓊟","P4":"𓊠","P5":"𓊡","P7":"𓊣","P8":"𓊤","P9":"𓊥","Q1":"𓊨","Q2":"𓊩","Q4":"𓊫","Q5":"𓊬","Q6":"𓊭","Q7":"𓊮","R1":"𓊯","R10":"𓊻","R10A":"𓊼","R12":"𓊾","R13":"𓊿","R14":"𓋀","R15":"𓋁","R16":"𓋂","R16A":"𓋃","R17":"𓋄","R18":"𓋅","R19":"𓋆","R2":"𓊰","R20":"𓋇","R21":"𓋈","R22":"𓋉","R23":"𓋊","R24":"𓋋","R25":"𓋌","R26":"𓋍","R27":"𓋎","R28":"𓋏","R29":"𓋐","R2A":"𓊱","R3":"𓊲","R3A":"𓊳","R3B":"𓊴","R5":"𓊶","R6":"𓊷","R7":"𓊸","R9":"𓊺","S1":"𓋑","S10":"𓋜","S11":"𓋝","S12":"𓋞","S13":"𓋟","S14":"𓋠","S14A":"𓋡","S14B":"𓋢","S15":"𓋣","S16":"𓋤","S17":"𓋥","S17A":"𓋦","S18":"𓋧","S19":"𓋨","S2":"𓋒","S20":"𓋩","S21":"𓋪","S22":"𓋫","S23":"𓋬","S24":"𓋭","S25":"𓋮","S26":"𓋯","S26A":"𓋰","S26B":"𓋱","S27":"𓋲","S28":"𓋳","S2A":"𓋓","S3":"𓋔","S30":"𓋵","S31":"𓋶","S32":"𓋷","S33":"𓋸","S35":"𓋺","S35A":"𓋻","S36":"𓋼","S37":"𓋽","S39":"𓋿","S4":"𓋕","S41":"𓌁","S42":"𓌂","S43":"𓌃","S44":"𓌄","S45":"𓌅","S46":"𓌆","S5":"𓋖","S6":"𓋗","S6A":"𓋘","S7":"𓋙","S8":"𓋚","S9":"𓋛","T1":"𓌇","T10":"𓌔","T11":"𓌕","T11A":"𓌖","T12":"𓌗","T13":"𓌘","T14":"𓌙","T15":"𓌚","T16":"𓌛","T16A":"𓌜","T17":"𓌝","T18":"𓌞","T19":"𓌟","T2":"𓌈","T20":"𓌠","T21":"𓌡","T22":"𓌢","T23":"𓌣","T24":"𓌤","T25":"𓌥","T26":"𓌦","T27":"𓌧","T28":"𓌨","T29":"𓌩","T30":"𓌪","T31":"𓌫","T32":"𓌬","T32A":"𓌭","T33":"𓌮","T33A":"𓌯","T34":"𓌰","T35":"𓌱","T36":"𓌲","T3A":"𓌊","T4":"𓌋","T5":"𓌌","T6":"𓌍","T7":"𓌎","T7A":"𓌏","T8":"𓌐","T8A":"𓌑","T9":"𓌒","T9A":"𓌓","U1":"𓌳","U10":"𓌾","U11":"𓌿","U12":"𓍀","U13":"𓍁","U14":"𓍂","U15":"𓍃","U16":"𓍄","U17":"𓍅","U18":"𓍆","U19":"𓍇","U2":"𓌴","U20":"𓍈","U21":"𓍉","U23A":"𓍌","U28":"𓍑","U29":"𓍒","U29A":"𓍓","U3":"𓌵","U30":"𓍔","U31":"𓍕","U32":"𓍖","U32A":"𓍗","U35":"𓍚","U38":"𓍝","U39":"𓍞","U4":"𓌶","U40":"𓍟","U41":"𓍠","U42":"𓍡","U5":"𓌷","U6A":"𓌹","U6B":"𓌺","U7":"𓌻","U8":"𓌼","U9":"𓌽","V1":"𓍢","V10":"𓍷","V11":"𓍸","V11A":"𓍹","V11B":"𓍺","V11C":"𓍻","V12":"𓍼","V12A":"𓍽","V12B":"𓍾","V13":"𓍿","V14":"𓎀","V15":"𓎁","V17":"𓎃","V18":"𓎄","V19":"𓎅","V1A":"𓍣","V1B":"𓍤","V1C":"𓍥","V1D":"𓍦","V1E":"𓍧","V1F":"𓍨","V1G":"𓍩","V1H":"𓍪","V1I":"𓍫","V2":"𓍬","V20":"𓎆","V20A":"𓎇","V20B":"𓎈","V20C":"𓎉","V20D":"𓎊","V20E":"𓎋","V20F":"𓎌","V20G":"𓎍","V20H":"𓎎","V20I":"𓎏","V20J":"𓎐","V20K":"𓎑","V20L":"𓎒","V21":"𓎓","V23":"𓎕","V23A":"𓎖","V24":"𓎗","V25":"𓎘","V26":"𓎙","V27":"𓎚","V28A":"𓎜","V29":"𓎝","V29A":"𓎞","V2A":"𓍭","V3":"𓍮","V30A":"𓎠","V31A":"𓎢","V32":"𓎣","V33":"𓎤","V33A":"𓎥","V34":"𓎦","V35":"𓎧","V36":"𓎨","V37":"𓎩","V37A":"𓎪","V38":"𓎫","V39":"𓎬","V4":"𓍯","V40":"𓎭","V40A":"𓎮","V5":"𓍰","V6":"𓍱","V7":"𓍲","V7A":"𓍳","V7B":"𓍴","V8":"𓍵","V9":"𓍶","W1":"𓎯","W10":"𓎺","W10A":"𓎻","W12":"𓎽","W13":"𓎾","W14A":"𓏀","W15":"𓏁","W16":"𓏂","W17":"𓏃","W17A":"𓏄","W18":"𓏅","W18A":"𓏆","W19":"𓏇","W2":"𓎰","W20":"𓏈","W21":"𓏉","W22":"𓏊","W23":"𓏋","W24A":"𓏍","W25":"𓏎","W3":"𓎱","W3A":"𓎲","W4":"𓎳","W5":"𓎴","W6":"𓎵","W7":"𓎶","W8":"𓎷","W9":"𓎸","W9A":"𓎹","X2":"𓏐","X3":"𓏑","X4":"𓏒","X4A":"𓏓","X4B":"𓏔","X5":"𓏕","X6":"𓏖","X6A":"𓏗","X7":"𓏘","Y1":"𓏛","Y1A":"𓏜","Y2":"𓏝","Y3":"𓏞","Y4":"𓏟","Y5":"𓏠","Y6":"𓏡","Y7":"𓏢","Y8":"𓏣","Z10":"𓏵","Z11":"𓏶","Z12":"𓏷","Z13":"𓏸","Z14":"𓏹","Z15":"𓏺","Z15A":"𓏻","Z15B":"𓏼","Z15C":"𓏽","Z15D":"𓏾","Z15E":"𓏿","Z15F":"𓐀","Z15G":"𓐁","Z15H":"𓐂","Z15I":"𓐃","Z16":"𓐄","Z16A":"𓐅","Z16B":"𓐆","Z16C":"𓐇","Z16D":"𓐈","Z16E":"𓐉","Z16F":"𓐊","Z16G":"𓐋","Z2":"𓏥","Z2A":"𓏦","Z2B":"𓏧","Z2C":"𓏨","Z2D":"𓏩","Z3":"𓏪","Z3A":"𓏫","Z3B":"𓏬","Z4":"𓏭","Z4A":"𓏮","Z5":"𓏯","Z5A":"𓏰","Z6":"𓏱","Z7":"𓏲","Z8":"𓏳","Z9":"𓏴"};
  var SG = { cat: 'book', view: 'grid', pick: false, mean: false, sel: [] }, ENC = null, ENCLOAD = null, BOOKBY = {}, GIDX = null;
  var SGM = null, JSM = null, ABM = null;
  /* Colored vector signs (signs_svg.json, code → [svg data URI, w, h, code]) sent by the user: they take priority over
     the older bitmap replacements in signs_rp.json, which stay untouched (remove a code from signs_svg.json to go back). */
  var SVGS = {}, SVG_ON = true;   // the coloured set is final (the old on/off setting was removed)
  try { localStorage.removeItem('hd_svgsigns'); } catch (e) {}
  // keys are either a Gardiner code (A1) or the Unicode hieroglyph itself (𓀀): the code point identifies the sign exactly
  function applySvgSigns() { if (!SVG_ON) return; Object.keys(SVGS).forEach(function (c) { var ch = GCMAP[c] || (/^[\u{13000}-\u{1342F}]$/u.test(c) ? c : null); if (ch) SPR[ch] = SVGS[c]; }); }
  // coloured signs load first (they gate the first screen, so the old colours never flash); the older bitmap
  // replacements (signs_rp.json) are only used for signs that have no coloured drawing.
  var SVGREADY = fetch('signs_svg.json?v=20261207').then(function (r) { return r && r.ok ? r.json() : {}; }).then(function (m) {
    SVGS = m || {};
    // the file holds the SVG text itself (smaller than base64): turn it into an image address once
    Object.keys(SVGS).forEach(function (k) { var v = SVGS[k]; if (v && typeof v[0] === 'string' && v[0].charAt(0) === '<') v[0] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(v[0]); });
    SVGN = Object.keys(SVGS).length; applySvgSigns();
  }).catch(function () {});
  var RPGO = null, RPGATE = new Promise(function (ok) { RPGO = ok; setTimeout(ok, 20000); });
  var RPL = {}; RPGATE.then(function () { return fetch('signs_rp.json'); }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (m) { RPL = m || {}; return SVGREADY; }).then(function () {
    Object.keys(RPL).forEach(function (c) { var ch = GCMAP[c]; if (ch && !SVGS[ch]) SPR[ch] = [RPL[c][0], RPL[c][1], RPL[c][2], c]; });
    fixPlaceholders();
    if (ALL.length && !$('sheet').classList.contains('open')) { DV++; render(); }
  }).catch(function () {});
  /* Some extended signs in the Hierowords / lexicon layers have no drawing in their source: the source shows a small box
     with the code written in it (120×60, e.g. «N11a»). When the sign collection (signs_rp.json) has a drawing for the very
     same code, show that drawing instead of the box. Codes with no drawing anywhere keep their box. */
  function fixPlaceholders() {
    if (!RPL || !Object.keys(RPL).length) return;
    var low = {}; Object.keys(RPL).forEach(function (k) { low[k.toLowerCase()] = k; });
    Object.keys(SPR).forEach(function (ch) {
      var v = SPR[ch]; if (!v || !/^atlas[34]\.webp$/.test(v[0]) || v[1] !== 120 || v[2] !== 60 || !v[3]) return;
      var k = low[String(v[3]).toLowerCase()]; if (!k) return;
      SPR[ch] = [RPL[k][0], RPL[k][1], RPL[k][2], v[3]]; DV++;
    });
  }
  // the coloured drawing for a sign code / glyph, or null
  function svgFor(c, ch) { var k = ch || GCMAP[c]; var v = k && SVGS[k]; return v || null; }
  function svgImg(v, cls) { return h('img', { src: v[0], alt: v[3] || '', class: cls || 'sgimg', loading: 'lazy', decoding: 'async' }); }
  function mdcTr(s) { var M = { A: 'ꜣ', i: 'ỉ', a: 'ꜥ', H: 'ḥ', x: 'ḫ', X: 'ẖ', S: 'š', T: 'ṯ', D: 'ḏ', q: 'ḳ' }; return String(s).replace(/[AiaHxXSTDq]/g, function (c) { return M[c]; }); }
  function spriteEl(sheet, rect, sw, sh, maxW, maxH, cls, cap) {
    var f = Math.min(maxW / rect[2], maxH / rect[3], cap || 3);
    var d = h('div', { class: cls || 'spr' });
    d.style.cssText = 'width:' + Math.round(rect[2] * f) + 'px;height:' + Math.round(rect[3] * f) + 'px;background:url(' + sheet + ') -' + (rect[0] * f).toFixed(1) + 'px -' + (rect[1] * f).toFixed(1) + 'px/' + Math.round(sw * f) + 'px ' + Math.round(sh * f) + 'px no-repeat';
    return d;
  }
  function signEl(c, ch, fallbackImg, maxW, maxH) {
    var sv = svgFor(c, ch); if (sv) return svgImg(sv);
    if (RPL[c]) return h('img', { src: RPL[c][0], alt: c, class: 'sgimg', loading: 'lazy' });
    if (SGM && SGM.g[c]) return spriteEl('atlas_g.webp', SGM.g[c], SGM.gs[0], SGM.gs[1], maxW, maxH);
    if (SGM && SGM.b[c]) return spriteEl('atlas_b.webp', SGM.b[c], SGM.bs[0], SGM.bs[1], maxW, maxH);
    if (fallbackImg) return h('img', { src: fallbackImg, alt: c, class: 'sgimg', loading: 'lazy' });
    if (ABM && ABM.c[c] && !(JSM && JSM.c[c] && JSM.c[c].r)) return spriteEl('atlas_a.webp', ABM.c[c], ABM.s[0], ABM.s[1], maxW, maxH, 'spr jsg', 2.5);
    if (JSM && JSM.c[c] && JSM.c[c].r) return spriteEl('atlas_j.webp', JSM.c[c].r, JSM.s[0], JSM.s[1], maxW, maxH, 'spr jsg', 2.5);
    return (ch && HIERO_OK) ? hieroEl('sgt', ch, 2.6) : h('span', { class: 'sgch', text: ch || c });
  }
  function descEl(c, maxW) {
    if (!SGM || !SGM.d[c]) return null;
    return spriteEl('atlas_d.webp', SGM.d[c], SGM.ds[0], SGM.ds[1], maxW || 260, 90, 'spr dsc', 1.7);
  }
  function bookNote(c) {
    return (SGM && SGM.p[c]) ? h('div', { class: 'note', text: 'المصدر: الكتاب (قائمة العلامات)، صفحة ' + SGM.p[c] + ' من ملف الـPDF. الوصف أعلاه صورة منقولة كما هي.' }) : null;
  }
  function ensureEnc() {
    if (ENC) return Promise.resolve();
    if (!ENCLOAD) ENCLOAD = Promise.all([ensureSI(), fetch('sg_meta.json').then(function (r) { return r.json(); }).catch(function () { return null; }), fetch('js_signs.json').then(function (r) { return r.json(); }).catch(function () { return null; }), fetch('ab_signs.json').then(function (r) { return r.json(); }).catch(function () { return null; })]).then(function (rs) {
      rs = rs.slice(1);
      var meta = rs[0]; JSM = rs[1] && rs[1].c ? rs[1] : null; ABM = rs[2] && rs[2].c ? rs[2] : null;
      SGM = meta && meta.g ? meta : null;
      var m = GCMAP;
      Object.keys(NOIMG).forEach(function (c) { if (!m[c]) m[c] = NOIMG[c]; });
      ENC = Object.keys(m).map(function (c) { var mm = /^([A-Za-z]+?)(\d+)([A-Za-z]*)$/.exec(c); return { c: c, ch: m[c], cat: mm[1], n: +mm[2], sfx: mm[3] }; });
      var have = {}; ENC.forEach(function (e) { have[e.c] = 1; });
      SIGNS.forEach(function (o) {
        if (!o.c || !o.ch || have[o.c]) return;
        var mm = /^([A-Za-z]+?)(\d+)([A-Za-z]*)$/.exec(o.c); if (!mm) return;
        have[o.c] = 1; ENC.push({ c: o.c, ch: o.ch, cat: mm[1], n: +mm[2], sfx: mm[3], img: o.img });
      });
      if (SGM) Object.keys(SGM.b).forEach(function (c) {
        if (have[c]) return; var mm = /^([A-Za-z]+?)(\d+)([A-Za-z]*)$/.exec(c); if (!mm || CAT_ORDER_G.indexOf(mm[1]) === -1) return;
        have[c] = 1; ENC.push({ c: c, ch: '', cat: mm[1], n: +mm[2], sfx: mm[3], ext: 1 });
      });
      if (JSM) Object.keys(JSM.c).forEach(function (c) {
        if (have[c]) return; have[c] = 1;
        var j = JSM.c[c], mm = /^([A-Za-z]+?)(\d+)([A-Za-z]*)$/.exec(c), cat = mm && CAT_ORDER_G.indexOf(mm[1]) !== -1 ? mm[1] : 'misc';
        ENC.push({ c: c, ch: j.u ? String.fromCodePoint(parseInt(j.u, 16)) : '', cat: cat, n: mm ? +mm[2] : 0, sfx: mm ? mm[3] : c, js: 1 });
      });
      if (ABM) Object.keys(ABM.c).forEach(function (c) {
        if (have[c]) return; have[c] = 1;
        var mm = /^([A-Za-z]+?)(\d+)([A-Za-z]*)$/.exec(c), cat = mm && CAT_ORDER_G.indexOf(mm[1]) !== -1 ? mm[1] : 'misc';
        ENC.push({ c: c, ch: '', cat: cat, n: mm ? +mm[2] : 0, sfx: mm ? mm[3] : c, ab: 1 });
      });
      /* signs the encyclopedia did not list yet (mostly the Unicode 16 extension): catalogue code from Unicode Unikemet,
         drawing from the NewGardiner font (St Andrews, OFL); a sign already listed by code or by its character is skipped */
      if (SI && SI.x) {
        var haveCh = {}; ENC.forEach(function (e) { if (e.ch) haveCh[e.ch] = 1; });
        SI.x.forEach(function (x) {
          var c = x[0], ch = String.fromCodePoint(parseInt(x[1], 16));
          if (have[c] || haveCh[ch]) return;
          var mm = /^([A-Za-z]+?)(\d+)([A-Za-z]*)$/.exec(c); if (!mm) return;
          var cat = CAT_ORDER_G.indexOf(mm[1]) === -1 ? 'misc' : mm[1];
          have[c] = 1; haveCh[ch] = 1; ENC.push({ c: c, ch: ch, cat: cat, n: +mm[2], sfx: mm[3], u16: 1 });
        });
      }
      ENC.sort(function (a, b) { return CAT_ORDER_G.indexOf(a.cat) - CAT_ORDER_G.indexOf(b.cat) || a.n - b.n || (a.sfx < b.sfx ? -1 : a.sfx > b.sfx ? 1 : 0); });
      SIGNS.forEach(function (o) { if (o.c && !BOOKBY[o.c]) BOOKBY[o.c] = o; });
    }).catch(function () { ENCLOAD = null; });
    return ENCLOAD;
  }
  function glyphIdx() {
    if (GIDX) return GIDX;
    GIDX = new Map();
    for (var i = 0; i < ALL.length; i++) {
      var r = ALL[i]; if (!r.h) continue;
      var seen = {};
      Array.from(r.h).forEach(function (c) { if (/[\u{13430}-\u{1343F}]/u.test(c) || seen[c]) return; seen[c] = 1; var a = GIDX.get(c); if (a) a.push(r); else GIDX.set(c, [r]); });
    }
    return GIDX;
  }
  function jsInfo(c) {
    var j = JSM && JSM.c[c]; if (!j) return (ABM && ABM.c[c]) ? [h('div', { class: 'note', text: 'علامة إضافية: الرسم من خط Abydos (George Douros، خط مجاني للاستخدام). لا توجد لها قيمة صوتية ولا وصف في المصدر.' })] : [];
    var out = [], E = window.HieroEngine;
    if (j.t && j.t.length) {
      var TY = { p: 'صوتي', i: 'تعبيري (ideogram)', t: 'نموذجي', a: 'اختصار' };
      out.push(h('div', { class: 'sgrd-h', text: 'قيم النطق المسجّلة لهذه العلامة (JSesh)' }));
      out.push(h('div', { class: 'sgrds' }, j.t.map(function (x) {
        var u = mdcTr(x[0]);
        return h('div', { class: 'sgrd' }, h('span', { class: 'sgrd-l', text: u }), h('span', { class: 'sgrd-a', text: (E && E.readAr) ? E.readAr(u) : '' }), h('span', { class: 'sgrd-t', text: TY[x[1]] || '' }));
      })));
    }
    var kv = KKSV && KKSV[c]; if (kv) out.push(h('div', { class: 'note', style: 'direction:ltr;text-align:left' }, 'Wiktionary: ' + kv.r + (kv.d ? ' — ' + kv.d : '') + ' (CC BY-SA 4.0)'));
    if (j.b) out.push(h('div', { class: 'note' }, 'متغيّر من العلامة ', h('button', { class: 'lnk', text: j.b, onclick: function () { var e = ENC && ENC.filter(function (z) { return z.c === j.b; })[0]; closeModal(); if (e) openSign(e); } })));
    var vs = Object.keys(JSM.c).filter(function (k) { return JSM.c[k].b === c; });
    if (vs.length) out.push(h('div', { class: 'note' }, 'متغيّراتها (' + vs.length + '): ', vs.slice(0, 24).map(function (k) { return h('button', { class: 'lnk', text: k, onclick: function () { var e = ENC && ENC.filter(function (z) { return z.c === k; })[0]; closeModal(); if (e) openSign(e); } }); })));
    if (j.g && j.g.length) {
      var TA = JSM.ta || {};
      out.push(h('div', { class: 'sgrd-h', text: 'الوسوم (ترجمة آلية من الإنجليزية)' }));
      out.push(h('div', { class: 'sgrds' }, j.g.map(function (g) { return h('div', { class: 'sgrd' }, h('span', { class: 'sgrd-a', text: TA[g] || g }), h('span', { class: 'sgrd-t', style: 'direction:ltr', text: g })); })));
    }
    if (j.d) out.push(h('div', { class: 'note', style: 'direction:ltr;text-align:left;white-space:pre-line', text: j.d }));
    out.push(h('div', { class: 'note', text: 'المصدر: بيانات برنامج JSesh 8.0.8 (رخصة CeCILL)، الرسم والقيم والوصف كما وردت دون تعديل.' }));
    return out;
  }

  /* «شرح العلامة»: what the sign shows and how the Egyptians used it, from two academic sources, shown literally:
     - St Andrews sign list (M.-J. Nederhof): description with the publication and page (mostly Gardiner, Egyptian Grammar)
       and every function (logogram, phonogram, determinative …) with its words, meanings and examples
     - Unicode Unikemet 18.0: description, main function and value (also for the rarer signs)
     The English is the source; the Arabic under it is machine translation (blue). Nothing missing is filled in. */
  var SI = null, SILOAD = null, SIV = '20261211n';   // bump SIV whenever signinfo.json changes (the device keeps data files by address)
  function ensureSI() { if (!SILOAD) SILOAD = fetch('signinfo.json?v=' + SIV).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { SI = d; return d; }).catch(function () { SILOAD = null; return null; }); return SILOAD; }
  var SIK = { 'Log.': 'رمز لكلمة كاملة (Logogram)', 'Phon.': 'علامة صوتية (Phonogram)', 'Det.': 'مخصص يحدد معنى الكلمة (Determinative)', 'Log. or det.': 'رمز لكلمة أو مخصص', 'Phon. det.': 'صوتية ومخصص', 'Phon. or phon. det.': 'صوتية، أو صوتية ومخصص', 'Typ.': 'علامة نوعية (Typ.)', 'Num.': 'عدد', 'Rebus': 'بطريقة الجناس (Rebus)', 'Abbrev.': 'اختصار' };
  var SIPRE = { 'group-writing': 'في الكتابة المقطعية (group-writing)' };
  function siAr(en) { var a = SI && SI.ar && SI.ar[en]; return a ? h('div', { class: 'siar mtr', text: a }) : null; }
  function siTr(t) {   // source transliteration (MdC) → Egyptological letters + Arabic reading, as elsewhere in the app
    var u = mdcTr(String(t).replace(/\^/g, '')), E = window.HieroEngine;
    return h('span', { class: 'sitr' }, h('b', { dir: 'ltr', text: u }), (E && E.readAr && /[a-zꜣꜥḥḫẖšṯḏḳỉ]/i.test(u) && !/\./.test(u) && !/\d/.test(u)) ? h('span', { class: 'sitra', text: ' (' + E.readAr(u) + ')' }) : null);
  }
  function siFuncEl(e) {
    var row = h('div', { class: 'sifn' });
    var head = h('div', { class: 'sifh' });
    if (e.pre) head.append(h('span', { class: 'sipre', text: SIPRE[e.pre] || ('(' + e.pre + ')') }));
    if (e.k) head.append(h('span', { class: 'sik', text: SIK[e.k] || e.k }));
    if (e.u) head.append(h('span', { class: 'sik', text: 'تُستعمل مثل العلامة ' + (e.un ? e.un + '× ' : '') + e.u }));
    row.append(head);
    if (e.t) row.append(h('div', { class: 'siw' }, e.t.map(siTr)));
    (e.m || []).forEach(function (m) { row.append(h('div', { class: 'sim' }, h('span', { dir: 'ltr', text: '“' + m + '”' }), siAr(m))); });
    if (e.x) row.append(h('div', { class: 'sim' }, h('span', { dir: 'ltr', text: e.x }), siAr(e.x)));
    if (e.n) row.append(h('div', { class: 'note', dir: 'ltr', text: e.n }));
    var exs = (e.ex || []).filter(function (x) { return x.t; });
    if (exs.length) row.append(h('div', { class: 'siex' }, h('span', { class: 'sixl', text: 'أمثلة: ' }), exs.map(function (x) {
      return h('span', { class: 'sixi' }, siTr(x.t), h('span', { dir: 'ltr', text: ' “' + x.m + '”' }), SI.ar[x.m] ? h('span', { class: 'mtr', text: ' — ' + SI.ar[x.m] }) : null);
    })));
    return row;
  }
  function signInfo(code, ch) {
    var box = h('div', { class: 'siwrap' });
    function fill() {
      box.textContent = '';
      if (!SI) { box.append(h('div', { class: 'note', text: 'تعذّر تحميل شرح العلامات الآن.' })); return; }
      var sa = code && SI.sa[code], cp = ch ? ch.codePointAt(0).toString(16).toUpperCase() : '', uk = (code && SI.ui[code] && SI.uk[SI.ui[code]]) || (cp && SI.uk[cp]) || null;
      box.append(h('div', { class: 'sgrd-h', text: '📜 شرح العلامة' }));
      if (!sa && !uk) { box.append(h('div', { class: 'note', text: 'غير موثق في المصدر: لا يوجد لهذه العلامة شرح في قائمة سانت أندروز ولا في قاعدة Unicode.' })); return; }
      if (sa && sa.d) {
        box.append(h('div', { class: 'sisec' }, h('div', { class: 'sit', text: 'ماذا ترسم' }),
          h('div', { dir: 'ltr', class: 'sien', text: sa.d }), siAr(sa.d),
          sa.r ? h('div', { class: 'note', dir: 'ltr', text: 'Ref.: ' + sa.r + (sa.c ? ' — ' + sa.c : '') }) : null));
      }
      if (sa && sa.f && sa.f.length) {
        box.append(h('div', { class: 'sisec' }, h('div', { class: 'sit', text: 'كيف استخدمها المصري القديم' }), sa.f.map(siFuncEl)));
      }
      if (cp && parseInt(cp, 16) >= 0x13460) box.append(h('div', { class: 'note', text: 'رسم العلامة: خط NewGardiner — جامعة سانت أندروز (رخصة SIL OFL 1.1)، من علامات Unicode 16.' }));
      if (sa) box.append(h('div', { class: 'note', text: 'المصدر: قائمة العلامات — Mark-Jan Nederhof، جامعة سانت أندروز (الوصف ووظائف العلامة ومعانيها). النص الإنجليزي كما ورد؛ العربي بالأزرق ترجمة آلية.' }));
      if (uk) {
        var u = h('div', { class: 'sisec' }, h('div', { class: 'sit', text: 'في قاعدة Unicode' }));
        if (uk.d) u.append(h('div', { dir: 'ltr', class: 'sien', text: uk.d }), siAr(uk.d) || '');
        if (uk.f) u.append(h('div', { class: 'sim' }, h('span', { text: 'الوظيفة: ' }), h('span', { dir: 'ltr', text: uk.f }), uk.v ? h('span', { text: ' — ' }) : null, uk.v ? siTr(uk.v.replace(/ꜣ/g, 'A').replace(/ꜥ/g, 'a').replace(/ḥ/g, 'H').replace(/ḫ/g, 'x').replace(/ẖ/g, 'X').replace(/š/g, 'S').replace(/ṯ/g, 'T').replace(/ḏ/g, 'D')) : null), siAr(uk.f) || '');
        u.append(h('div', { class: 'note', text: 'المصدر: Unicode Unikemet 18.0' + (uk.k ? ' (' + uk.k + ')' : '') + ' — قاعدة بيانات Unicode الرسمية للهيروغليفية.' + (uk.d && !SI.ar[uk.d] ? ' الترجمة العربية لهذا الوصف لم تُضف بعد.' : '') }));
        box.append(u);
      }
    }
    if (SI) fill(); else { box.append(h('div', { class: 'note', text: 'جاري تحميل شرح العلامة…' })); ensureSI().then(fill); }
    return box;
  }
  function catLine(code) { var c = String(code).replace(/\d.*$/, ''); return c + (CATN[c] ? ' — ' + CATN[c] : ''); }
  function openSign(e) {
    var o = BOOKBY[e.c]; if (o) signModal(o); else glyphModal(e.ch, e.c);
  }
  function renderSubbarSigns(b) {
    b.classList.add('scroll');
    function chip(label, on, fn) { b.append(h('button', { class: on ? 'on' : '', text: label, onclick: fn })); }
    chip('📖 من الكتاب', SG.cat === 'book', function () { SG.cat = 'book'; shown = PAGE; render(); });
    chip('الكل', SG.cat === 'all', function () { SG.cat = 'all'; shown = PAGE; render(); });
    CAT_ORDER_G.forEach(function (c) { chip(c === 'misc' ? 'أخرى' : c, SG.cat === c, function () { SG.cat = c; shown = PAGE; render(); window.scrollTo(0, 0); }); });
  }
  function renderSignTools(box) {
    var bar = h('div', { class: 'sgtools' },
      h('button', { class: SG.view === 'grid' ? 'on' : '', text: '▦ شبكة', onclick: function () { SG.view = 'grid'; render(); } }),
      h('button', { class: SG.view === 'list' ? 'on' : '', text: '☰ قائمة', onclick: function () { SG.view = 'list'; render(); } }),
      h('button', { class: SG.mean ? 'on' : '', text: SG.mean ? '✓ بحث بالمعنى/الوصف' : 'بحث بالمعنى/الوصف', onclick: function () { SG.mean = !SG.mean; render(); } }),
      h('button', { class: SG.pick ? 'on' : '', text: SG.pick ? '✓ البحث بالرموز' : 'البحث بالرموز', onclick: function () { SG.pick = !SG.pick; if (!SG.pick) SG.sel = []; render(); } }));
    box.append(bar);
    box.append(h('div', { class: 'note', text: SG.mean ? 'البحث الآن بالمعنى أو الوصف (عربي أو إنجليزي) — وهو بحث مستقل عن النطق.' : 'البحث الآن بالنطق الهيروغليفي أو الكود أو الرمز نفسه فقط.' }));
    if (SG.pick) box.append(h('div', { class: 'note', text: 'اختر رمزًا أو أكثر من الشبكة، ثم اضغط «اعرض الكلمات» لترى الكلمات التي تحتوي كل الرموز المختارة.' }));
  }
  function pickBar() {
    var old = document.getElementById('pickbar'); if (old) old.remove();
    if (!SG.pick || !SG.sel.length || tab !== 'signs') return;
    var pb = h('div', { id: 'pickbar', class: 'pickbar' },
      h('span', { class: 'pbch', text: SG.sel.join(' ') }),
      h('button', { class: 'btn pri', text: 'اعرض الكلمات (' + SG.sel.length + ')', onclick: pickResults }),
      h('button', { class: 'btn', text: 'مسح', onclick: function () { SG.sel = []; render(); } }));
    document.body.append(pb);
  }
  function pickResults() {
    var ix = glyphIdx(), lists = SG.sel.map(function (c) { return ix.get(c) || []; });
    lists.sort(function (a, b) { return a.length - b.length; });
    var res = (lists[0] || []).filter(function (r) { return SG.sel.every(function (c) { return r.h.indexOf(c) !== -1; }); });
    var rows = res.slice(0, 80).map(function (r) {
      return h('button', { class: 'sgword', onclick: function () { closeModal(); openDetail(r.i); } },
        h('span', { class: 'sgwt', text: r._pl || r.t || '' }), h('span', { class: 'sgwa', text: effAr(r) || '' }));
    });
    openModal([h('h2', { text: 'كلمات تحتوي: ' + SG.sel.join(' ') }),
      h('div', { class: 'note', text: res.length.toLocaleString('ar-EG') + ' كلمة' + (res.length > 80 ? ' (أول ٨٠)' : '') }),
      res.length ? h('div', { class: 'sgwords', style: 'max-height:55vh' }, rows) : h('div', { class: 'empty', text: 'لا توجد كلمة تحتوي كل هذه الرموز معًا.' }),
      h('div', { class: 'row' }, h('button', { class: 'btn', text: 'إغلاق', onclick: closeModal }))]);
  }
  function renderSigns() {
    var q = query.trim(), ql = q.toLowerCase();
    var codeQ = /^[a-z]{1,2}\d{1,3}[a-z]?$/i.test(q), hq = Array.from(q).filter(function (c) { return /[\u{13000}-\u{1342F}\u{13460}-\u{143FF}]/u.test(c); });
    var box = $('list');
    if (SG.cat === 'book' && !q) { box.textContent = ''; renderSignTools(box); renderBookSigns(); pickBarSafe(); return; }
    if (!ENC) { box.textContent = ''; $('summary').textContent = ''; box.append(h('div', { class: 'empty', text: 'جارٍ تحميل قائمة العلامات…' })); ensureEnc().then(function () { if (tab === 'signs') render(); }); return; }
    var list = ENC;
    if (codeQ) list = ENC.filter(function (e) { return e.c.toLowerCase().indexOf(ql) === 0; });
    else if (hq.length) list = ENC.filter(function (e) { return hq.indexOf(e.ch) !== -1; });
    else if (q) {
      var qs = ql.replace(/[()\s]/g, '');
      var qm = mdcTr(q.replace(/\s/g, '')).toLowerCase();
      list = ENC.filter(function (e) {
        var o = BOOKBY[e.c];
        if (SG.mean) {
          if (o && ([sgv(o, 'm'), sgv(o, 'n')].join(' ').toLowerCase().replace(/[()\s]/g, '').indexOf(qs) !== -1)) return true;
          var jm = JSM && JSM.c[e.c];
          return !!(jm && jm.g && q.length >= 2 && jm.g.some(function (g) { var ar = (JSM.ta && JSM.ta[g]) || ''; return g.toLowerCase().indexOf(ql) !== -1 || ar.indexOf(q) !== -1; }));
        }
        if (o && sgv(o, 'p') && String(sgv(o, 'p')).toLowerCase().replace(/[()\s]/g, '').indexOf(qs) !== -1) return true;
        var j = JSM && JSM.c[e.c]; if (!j) return false;
        var E = window.HieroEngine;
        if (!j.t) return false;
        return j.t.some(function (x) { var u = mdcTr(x[0]); return u.toLowerCase() === qm || u === q || (E && E.readAr && E.readAr(u).replace(/[\u064B-\u0652-]/g, '') === q.replace(/[\u064B-\u0652\s]/g, '')); });
      });
    } else if (SG.cat !== 'all') list = ENC.filter(function (e) { return e.cat === SG.cat; });
    current = list;
    box.textContent = ''; renderSignTools(box);
    var head = (!q && SG.cat !== 'all' && SG.cat !== 'book') ? (SG.cat === 'misc' ? '' : SG.cat + ' — ') + CATN[SG.cat] + ' · ' : '';
    $('summary').textContent = list.length ? head + list.length.toLocaleString('ar-EG') + ' علامة' : '';
    if (!list.length) { box.append(h('div', { class: 'empty', text: 'لا توجد علامات مطابقة. جرّب كودًا مثل G43 أو انسخ العلامة نفسها.' })); $('morewrap').textContent = ''; pickBarSafe(); return; }
    var wrap = h('div', { class: SG.view === 'grid' ? 'egrid' : 'elist' }), lastCat = '';
    list.slice(0, shown * 2).forEach(function (e) {
      if ((SG.cat === 'all' || q) && e.cat !== lastCat) { lastCat = e.cat; wrap.append(h('div', { class: 'sghead', text: (e.cat === 'misc' ? '' : e.cat + ' — ') + CATN[e.cat] })); }
      var o = BOOKBY[e.c], on = SG.sel.indexOf(e.ch) !== -1;
      var im = signEl(e.c, e.ch, e.img && !(SGM && (SGM.g[e.c] || SGM.b[e.c])) ? e.img : null, SG.view === 'grid' ? 78 : 58, SG.view === 'grid' ? 56 : 54);
      var btn = h('button', { class: 'ecard' + (on ? ' sel' : ''), onclick: function () {
        if (SG.pick) { if (!e.ch) { toast('هذه العلامة بلا رمز يونيكود، فلا تدخل في البحث بالرموز'); return; } var k = SG.sel.indexOf(e.ch); if (k === -1) SG.sel.push(e.ch); else SG.sel.splice(k, 1); btn.classList.toggle('sel', k === -1); pickBar(); }
        else openSign(e);
      } }, h('div', { class: 'ebox' }, im), h('div', { class: 'ec', text: e.c }),
        (o && sgv(o, 'p')) ? h('div', { class: 'ep', text: sgv(o, 'p') }) : null,
        SG.view === 'list' ? h('div', { class: 'em' }, (o && sgv(o, 'm')) ? h('div', { text: sgv(o, 'm') }) : null, descEl(e.c, 190)) : null);
      wrap.append(btn);
    });
    box.append(wrap);
    var mw = $('morewrap'); mw.textContent = '';
    if (list.length > shown * 2) mw.append(autoMore(h('button', { class: 'more', text: 'عرض المزيد (' + (list.length - shown * 2).toLocaleString('ar-EG') + ' متبقية)', onclick: function () { shown += PAGE; render(); } })));
    pickBarSafe();
  }
  function pickBarSafe() { pickBar(); }
  /* page for a sign that has no entry in the book's sign tables: only what is certain (the character, its code point,
     the Gardiner code attached to this word, and the words that contain it). Nothing is guessed. */
  function glyphModal(ch, code) {
    var ws = ch ? ALL.filter(function (r) { return r.h && r.h.indexOf(ch) !== -1; }) : [];
    var rows = ws.slice(0, 40).map(function (r) {
      return h('button', { class: 'sgword', onclick: function () { closeModal(); openDetail(r.i); } },
        h('span', { class: 'sgwt', text: r._pl || r.t || '' }), h('span', { class: 'sgwa', text: effAr(r) || '' }));
    });
    openModal([
      h('div', { class: 'sgbig' }, code ? signEl(code, ch, null, 240, 200) : HIERO_OK ? hieroEl('bighi', ch, 7) : h('div', { class: 'bighi', text: ch })),
      signInfo(code, ch),
      code ? descEl(code, 300) : null,
      code ? bookNote(code) : null,
      code ? h('div', { class: 'note', text: 'التصنيف: ' + catLine(code) }) : null,
      h('div', { class: 'note', style: 'direction:ltr;text-align:left', text: (ch ? 'Unicode U+' + ch.codePointAt(0).toString(16).toUpperCase() + ' · ' : 'غير موجود في يونيكود · ') + (code ? 'Gardiner ' + code : '') }),
      JSM && JSM.c[code] ? null : h('div', { class: 'note', text: 'لا توجد صفحة تفصيلية لهذه العلامة في جداول الكتاب، فلا أعرض قيمة صوتية غير موثّقة.' }),
      code ? colorDoc(code) : null,
      h('div', { class: 'jsinfo' }, code ? jsInfo(code) : null),
      h('div', { class: 'row' }, h('button', { class: 'btn', text: 'إغلاق', onclick: closeModal })),
      notesBlock('s', ch || code, null, function () { glyphModal(ch, code); }),
      ws.length ? h('div', { class: 'note', text: 'كلمات فيها هذا الرمز: ' + ws.length.toLocaleString('ar-EG') + (ws.length > 40 ? ' (أول ٤٠)' : '') }) : null,
      ws.length ? h('div', { class: 'sgwords' }, rows) : null
    ]);
  }

  /* ---------- archaeological colors (OIP 107, sample set) ---------- */
  var COLDB = {};
  fetch('colors_oip107.json').then(function (r) { return r.ok ? r.json() : {}; }).then(function (m) { COLDB = m || {}; }).catch(function () {});
  var CNAME = { red: 'أحمر', yellow: 'أصفر', blue: 'أزرق', green: 'أخضر', orange: 'برتقالي', white: 'أبيض', black: 'أسود' };
  var CHEX = { red: '#B7342A', yellow: '#D9A92E', blue: '#2C5FA8', green: '#3E8E5A', orange: '#D9782E' };
  function colorDoc(code) {
    var d = COLDB[code];
    if (!code) return null;
    if (!d) return null;
    var cards = d.entries.map(function (e, i) {
      var parts = e.parts.map(function (p) {
        return h('div', { class: 'cpart' }, [
          h('span', { class: 'cdots' }, p.colors.map(function (c) { return h('i', { class: 'cdot', style: 'background:' + (CHEX[c] || '#999'), title: c }); })),
          h('span', { class: 'cpn', text: p.part }),
          h('span', { class: 'cpc', text: p.colors.map(function (c) { return CNAME[c] || c; }).join(' + ') })
        ]);
      });
      var locs = e.locations.map(function (l) { return 'لوحة ' + l.plate + (l.column ? ':' + l.column : '') + (l.munsell_read ? ' *' : ''); }).join(' · ');
      return h('div', { class: 'cent' }, [
        d.entries.length > 1 ? h('div', { class: 'cno', text: 'تلوين ' + (i + 1) + ' من ' + d.entries.length }) : null,
        h('div', { class: 'cver', dir: 'ltr', text: e.description }),
        h('div', { class: 'cparts' }, parts),
        h('div', { class: 'cloc', text: 'مواضع الشواهد: ' + locs }),
        e.notes && e.notes.length ? h('div', { class: 'cloc', text: 'ملاحظة: ' + e.notes.join('؛ ') }) : null,
        h('div', { class: 'cloc', text: 'المصدر: OIP 107، ص ' + e.page + ' — الأدلة: مطابقة مباشرة من الكتاب' })
      ]);
    });
    return h('div', { class: 'cdoc' }, [
      h('div', { class: 'ctitle', text: 'الألوان الأثرية الموثقة' }),
      RPL[code] ? h('div', { class: 'cimg' }, [h('img', { src: RPL[code][0], alt: code }), h('div', { class: 'note', text: 'صورة ملونة من عندك' })]) : null
    ].concat(cards).concat([
      h('div', { class: 'note', text: 'العصر: أوائل الأسرة ١٩ (حرب سيتي الأول، الكرنك). النقاط الملونة تقريب للعرض فقط وليست قياسًا أثريًا. * = قراءة Munsell متوفرة.' })
    ]));
  }
  function signModal(o) {
    var ws = wordsWith(o);
    var p = sgv(o, 'p'), m = sgv(o, 'm'), n = sgv(o, 'n');
    var rows = ws.slice(0, 40).map(function (r) {
      return h('button', { class: 'sgword', onclick: function () { closeModal(); openDetail(r.i); } },
        h('span', { class: 'sgwt', text: r._pl || r.t || '' }), h('span', { class: 'sgwa', text: effAr(r) || '' }));
    });
    openModal([
      h('div', { class: 'sgbig' }, svgFor(o.c, o.ch) ? svgImg(svgFor(o.c, o.ch), '') : h('img', { src: o.img, alt: '' })),
      h('div', { class: 'sgp big', text: p || '—' }),
      h('div', { class: 'sgm big', text: m || 'بانتظار البيانات' }),
      n ? h('div', { class: 'note', text: n }) : null,
      signInfo(o.c, o.ch),
      o.c ? h('div', { class: 'note', style: 'direction:ltr;text-align:left', text: 'Gardiner ' + o.c }) : null,
      o.c ? h('div', { class: 'note', text: 'التصنيف: ' + catLine(o.c) }) : null,
      o.c ? descEl(o.c, 300) : null,
      o.c ? bookNote(o.c) : null,
      o.c ? colorDoc(o.c) : null,
      h('div', { class: 'jsinfo' }, o.c ? jsInfo(o.c) : null),
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', text: 'تعديل', onclick: function () { signEdit(o); } }),
        h('button', { class: 'btn', text: 'إغلاق', onclick: closeModal })),
      notesBlock('s', o.ch || o.c, null, function () { signModal(o); }),
      ws.length ? h('div', { class: 'note', text: 'كلمات فيها هذا الرمز: ' + ws.length.toLocaleString('ar-EG') + (ws.length > 40 ? ' (أول ٤٠)' : '') }) : null,
      ws.length ? h('div', { class: 'sgwords' }, rows) : null
    ]);
  }
  function signEdit(o) {
    var fp = h('input', { type: 'text', 'aria-label': 'النطق' }), fm = h('input', { type: 'text', 'aria-label': 'ما يمثله' }), fn = h('textarea', { 'aria-label': 'ملاحظات' });
    fp.value = sgv(o, 'p') || ''; fm.value = sgv(o, 'm') || ''; fn.value = sgv(o, 'n') || '';
    openModal([
      h('h2', { text: 'تعديل بيانات الرمز' }),
      h('label', { text: 'النطق (بالأحمر في الكتاب)' }), fp,
      h('label', { text: 'ما يمثله (بالأسود في الكتاب)' }), fm,
      h('label', { text: 'ملاحظات' }), fn,
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', text: 'حفظ', onclick: function () {
          S.sg[o.k] = { p: fp.value.trim(), m: fm.value.trim(), n: fn.value.trim() };
          scheduleSave(); closeModal(); renderSigns(); toast('تم الحفظ');
        } }),
        h('button', { class: 'btn', text: 'إلغاء', onclick: function () { signModal(o); } }))
    ]);
  }
  /* Endless list: the next page is added on its own when the «عرض المزيد» button comes near the screen
     (the button stays as a fallback where IntersectionObserver is missing). */
  var MOREOBS = null;
  function autoMore(btn) {
    if (typeof IntersectionObserver === 'undefined') return btn;
    if (MOREOBS) MOREOBS.disconnect();
    MOREOBS = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting && btn.isConnected) { MOREOBS.disconnect(); btn.click(); } });
    }, { rootMargin: '1200px 0px' });
    setTimeout(function () { if (btn.isConnected) MOREOBS.observe(btn); }, 60);
    return btn;
  }
  function renderMore() {
    var w = $('morewrap'); w.textContent = '';
    if (current.length > shown) {
      w.append(autoMore(h('button', {
        class: 'more', text: 'عرض المزيد (' + (current.length - shown).toLocaleString('ar-EG') + ' متبقية)',
        onclick: function () { shown += PAGE; render(); }
      })));
    }
  }

  /* ---------- detail ---------- */
  function isFav(id) { return S.fav.indexOf(id) !== -1; }
  /* List position memory: when a word is opened from the list, remember where the list was (window scroll + the
     tapped card's offset on screen + how many results were shown). Closing the word puts the list back exactly there,
     with no new search. Opening further words from inside the word page keeps the first saved position. */
  var LISTPOS = null;
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
  function cardEl(id) {
    var cs = $('list').querySelectorAll('.card[data-id]');
    for (var i = 0; i < cs.length; i++) if (cs[i].getAttribute('data-id') === String(id)) return cs[i];
    return null;
  }
  function saveListPos(id) {
    if ($('sheet').classList.contains('open')) return;           // already inside a word: keep the first position
    var c = cardEl(id);
    LISTPOS = { y: window.scrollY || window.pageYOffset || 0, id: c ? String(id) : null, top: c ? c.getBoundingClientRect().top : 0,
      tab: tab, query: query, shown: shown };
  }
  function restoreListPos() {
    var P = LISTPOS; LISTPOS = null;
    if (!P || P.tab !== tab || P.query !== query) return;
    if (shown < P.shown) { shown = P.shown; render(); }
    function go() {
      var c = P.id ? cardEl(P.id) : null;
      if (c) window.scrollTo(0, (window.scrollY || window.pageYOffset || 0) + c.getBoundingClientRect().top - P.top);
      else window.scrollTo(0, P.y);
    }
    go(); requestAnimationFrame(go); setTimeout(go, 80);
  }
  window.__listPos = function () { return LISTPOS; };
  function openDetail(id) { saveListPos(id); NAV = 0; location.hash = 'w-' + id; }
  function closeDetail() {
    if (location.hash) {
      // location.hash = '' would jump the page to the top; drop the hash without scrolling
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    }
    hideSheet();
  }
  function hideSheet() {
    var was = $('sheet').classList.contains('open');
    if ($('sheet').classList.contains('study')) { $('sheet').classList.remove('study'); studyBack(); }
    $('sheet').classList.remove('open'); $('sheet').textContent = ''; document.body.style.overflow = '';
    if (was) restoreListPos();
  }

  /* ---------- lexical relations (rel.json: only relations stored in the source, both ends present) ----------
     root [rootEntry, word]: the root entry lists the word as derived from it (rootOf, stored on the root).
     see  [from, to]: `from` referencing `to` (the source's referencedBy is the same edge, read backwards).
     part [whole, part]: `whole` contains `part` (partOf is the same edge, read backwards). */
  var REL = null, NAV = 0;
  var REL_CAP = 30;
  function addTo(m, k, v) { var a = m.get(k); if (!a) { a = []; m.set(k, a); } if (a.indexOf(v) === -1) a.push(v); }
  async function loadRel() {
    try {
      var res = await fetch('rel.json');
      if (!res.ok) return;
      var d = await res.json();
      var R = { rootsOf: new Map(), kids: new Map(), seeOut: new Map(), seeIn: new Map(), partUp: new Map(), partDown: new Map() };
      function ok(a, b) { return BYID.has(a) && BYID.has(b) && a !== b; }
      (d.root || []).forEach(function (e) { if (ok(e[0], e[1])) { addTo(R.rootsOf, e[1], e[0]); addTo(R.kids, e[0], e[1]); } });
      (d.see || []).forEach(function (e) { if (ok(e[0], e[1])) { addTo(R.seeOut, e[0], e[1]); addTo(R.seeIn, e[1], e[0]); } });
      (d.part || []).forEach(function (e) { if (ok(e[0], e[1])) { addTo(R.partDown, e[0], e[1]); addTo(R.partUp, e[1], e[0]); } });
      REL = R;
      var m = location.hash;
      if ($('sheet').classList.contains('open') && m.indexOf('#w-') === 0) showDetail(decodeURIComponent(m.slice(3)));
    } catch (e) { /* relations are optional */ }
  }
  function openRel(id) { NAV++; location.hash = 'w-' + id; }
  function backDetail() { if (NAV > 0) { NAV--; history.back(); } else closeDetail(); }
  function relLink(id) {
    var r = BYID.get(id); if (!r) return null;
    var gloss = effAr(r) || r.e || r.d || '';
    return h('button', { class: 'sgword', 'data-id': id, onclick: function () { openRel(id); } },
      h('span', { class: 'sgwt', text: (r._pl || r.t || '') + (r.o ? ' (قديم)' : '') }), h('span', { class: 'sgwa', text: gloss }));
  }
  function relList(ids) {
    var sorted = ids.slice().sort(function (a, b) { return (+a - +b) || (a < b ? -1 : 1); });
    var box = h('div', { class: 'rellist' });
    function fill(all) {
      box.textContent = '';
      sorted.slice(0, all ? sorted.length : REL_CAP).forEach(function (id) { var l = relLink(id); if (l) box.append(l); });
      if (!all && sorted.length > REL_CAP) box.append(h('button', { class: 'btn', text: 'عرض الكل (' + sorted.length.toLocaleString('ar-EG') + ')', onclick: function () { fill(true); } }));
    }
    fill(false);
    return box;
  }
  function relPanels(r) {
    if (!REL) return [];
    var out = [];
    function panel(title, parts) {
      parts = parts.filter(function (p) { return p[1] && p[1].length; });
      if (!parts.length) return;
      var kids = [h('div', { class: 'lab', text: title })];
      parts.forEach(function (p) { if (p[0]) kids.push(h('div', { class: 'relsub', text: p[0] + ' (' + p[1].length.toLocaleString('ar-EG') + ')' })); kids.push(relList(p[1])); });
      out.push(h('div', { class: 'panel' }, kids));
    }
    panel('الجذر', [['', REL.rootsOf.get(r.i)]]);
    panel('الكلمات المرتبطة بالجذر', [['', REL.kids.get(r.i)]]);
    panel('انظر أيضًا', [['يُحيل إلى', REL.seeOut.get(r.i)], ['يُحال إليه من', REL.seeIn.get(r.i)]]);
    panel('جزء من / يحتوي على', [['جزء من', REL.partUp.get(r.i)], ['يحتوي على', REL.partDown.get(r.i)]]);
    return out;
  }
  function showDetail(id) {
    if ($('sheet').classList.contains('study')) { $('sheet').classList.remove('study'); studyBack(); }
    var r = BYID.get(id);
    if (!r) { hideSheet(); return; }
    var i = S.hist.indexOf(id);
    if (i !== 0) { if (i > 0) S.hist.splice(i, 1); S.hist.unshift(id); S.hist = S.hist.slice(0, 40); scheduleSave(); }
    var ar = effAr(r), n = glyphLen(disp(r));
    var sheet = $('sheet'); sheet.textContent = '';
    var favBtn = h('button', { class: 'iconbtn', 'aria-label': 'مفضلة', text: isFav(id) ? '★' : '☆' });
    favBtn.addEventListener('click', function () {
      var k = S.fav.indexOf(id);
      if (k === -1) S.fav.unshift(id); else S.fav.splice(k, 1);
      favBtn.textContent = isFav(id) ? '★' : '☆'; scheduleSave();
      if (tab === 'fav') render();
    });
    var head = h('div', { class: 'sheethead' },
      h('button', { class: 'back', text: 'رجوع ›', onclick: backDetail }),
      h('div', { class: 'acts' }, favBtn));

    var big = r.im ? bkImg(r, 'bighi') : (disp(r) && HIERO_OK)
      ? hieroEl('bighi', disp(r), (n <= 3 ? 7 : n <= 6 ? 5.4 : n <= 10 ? 4.2 : n <= 16 ? 3.2 : 2.5), Math.min(window.innerWidth, 520) - 90, r.h ? r.mdc : (r.hs && r.hs.src === 'kk' ? r.mdcx : null))
      : (!disp(r) && r.t && !r.im && !r.ar) ? noGlyphEl('bighi none tl', r) : h('div', { class: 'bighi none', text: disp(r) ? 'خط الهيروغليف غير متوفر على هذا الجهاز، فتظهر رموز غاردنر بدلًا منه' : ('لا يتوفر رمز يونيكود لهذه الكتابة' + (r.g ? '' : ' (الكلمة بدون كتابة هيروغليفية في المصدر)')) });
    var chars = Array.from(r.h || ''), gcodes = (r.g || '').split('-');
    var CTRL = /[\u{13430}-\u{1343F}]/u;
    var items = (r.g && chars.length === gcodes.length) ? gcodes.map(function (c, ix) { return { c: c, ch: chars[ix] }; })
      : chars.filter(function (c) { return !CTRL.test(c); }).map(function (c) { return { c: '', ch: c }; });
    if (!items.length && r.g) items = gcodes.filter(Boolean).map(function (c) { return { c: c, ch: '' }; });
    var codes = items.length ? h('div', { class: 'sgstrip' }, items.map(function (it) {
      var chx = it.ch, c = it.c;
      var so = chx ? SIGNS.filter(function (o) { return o.ch === chx; })[0] : null;
      var tile = h('div', { class: 'sgtile', role: 'button', tabindex: '0' });
      if (chx && HIERO_OK) tile.append(hieroEl('sgt', chx, 2.1));
      tile.append(h('div', { class: 'sgtc', text: c || (so && so.c) || (chx ? 'U+' + chx.codePointAt(0).toString(16).toUpperCase() : '؟') }));
      if (so && sgv(so, 'p')) tile.append(h('div', { class: 'sgtp', text: sgv(so, 'p') }));
      tile.onclick = function () { if (so) signModal(so); else if (chx) glyphModal(chx, c); else { closeDetail(); searchFor(c); } };
      return tile;
    })) : null;
    var tags = [];
    if (r.yt) tags.push(h('span', { class: 'tag', text: r.yt })); else if (r.y && TYPES[r.y]) tags.push(h('span', { class: 'tag', text: TYPES[r.y] }));
    if (subLabel(r)) tags.push(h('span', { class: 'tag', text: subLabel(r), title: r.s }), h('span', { class: 'tag old', text: 'المصدر: ' + r.s }));
    if (!r.h && r.hx) tags.push(h('span', { class: 'tag', text: (r.hs && r.hs.src === 'aed') ? 'كتابة AED' : (r.hs && r.hs.src === 'x') ? 'كتابة من مدخل مطابق' : (r.hs && r.hs.src === 'lx') ? 'كتابة قائمة TLA (v19)' : (r.hs && r.hs.src === 'kk') ? 'كتابة ويكيقاموس' : (r.hs && r.hs.src === 'lem') ? 'كتابة قائمة TLA 2024' : 'كتابة مشهودة (v18/v19)', title: hxLabel(r) }));
    else if (!r.h && !r.im) tags.push(h('span', { class: 'tag old', text: 'بدون رمز في المصدر' }));
    if (effAr(r) && prov(r).st !== 'unreviewed') tags.push(h('span', { class: 'tag mine', text: (prov(r).st === 'confirmed' ? '✓ ' : '') + STATUS[prov(r).st] }));
    if (r.u) tags.push(h('span', { class: 'tag mine', text: 'كلمتي' }));
    if (r.o) tags.push(h('span', { class: 'tag old', text: 'نسخة قديمة في المصدر' }));
    if (Object.prototype.hasOwnProperty.call(S.edits, r.i)) tags.push(h('span', { class: 'tag mine', text: 'ترجمة معدّلة' }));

    var hasAr = ar && String(ar).trim();
    var panels = [
      h('div', { class: 'panel' },
        h('div', { class: 'lab', text: r.im ? 'المعنى العربي — منقول من الكتاب كما هو' : (r.as && r.sx === 't') ? 'الترجمة العربية — من المصدر الأكاديمي (TLA)' : 'الترجمة العربية (مضافة إلى القاموس، ليست من المصدر الأكاديمي)' }),
        h('div', { class: 'arbig' + (hasAr ? '' : ' miss') + (isMT(r) ? ' mtr' : ''), text: hasAr ? ar : 'لم تُضف ترجمة عربية لهذه الكلمة بعد. يمكنك كتابتها بزر «تعديل الترجمة».' }),
        hasAr ? provLine(r) : null)
    ];
    var dv = variantsOf(r);
    if (r.e) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'English — المعنى الأصلي في المصدر الأكاديمي' }), h('div', { class: 'latin', text: r.e })));
    if (r.d) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'Deutsch — المعنى الأصلي في المصدر الأكاديمي' }), h('div', { class: 'latin', text: r.d })));
    if (r.w) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'المرجع' }), h('div', { class: 'latin', text: r.w })));
    if (r.pn && PNSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — اسم شخص من قاعدة PNM (طبقة مستقلة، الترجمة العربية آلية)' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + PNSRC.name + ' — ' + (PNSRC.version || '') + ' — رقم الاسم في PNM: ' + r.pn + ' (' + (PNSRC.url || '') + r.pn + ') — رموز Gardiner: ' + r.g + (r.mdc ? ' — الترتيب: ' + r.mdc : '') + '. الرخصة: ' + (PNSRC.license || '') + '. ' + (PNSRC.citation || '') })));
    else if (r.dk && DKSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — من قاموس Paul Dickson 2006 (طبقة مستقلة' + (r.a ? '، الترجمة العربية آلية' : '') + ')' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + DKSRC.name + ' — صفحة ' + r.pg + ' — النقل في المصدر (MdC): ' + r.tl + ' — الرموز كما في المصدر: ' + (r.gs || r.g) + ' — ترتيب العلامات: ' + (r.mdc || r.g) + (r.yt ? ' — النوع: ' + r.yt : '') + '. ' + DKSRC.citation })));
    else if (r.vg && VGSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — من قاموس Mark Vygus 2018 (طبقة مستقلة' + (r.a ? '، الترجمة العربية آلية' : '، بانتظار الترجمة العربية') + ')' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + VGSRC.name + ' — صفحة ' + r.pg + ' — النقل في المصدر (MdC): ' + r.tl + ' — الرموز كما في المصدر: ' + (r.gs || r.g) + (r.yt ? ' — النوع: ' + r.yt : '') + (r.nt ? ' — ملاحظة المصدر: ' + r.nt : '') + '. ' + VGSRC.citation })));
    else if (r.n === 4 && BKSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — من الكتاب (صورة الكلمة الأصلية)' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + BKSRC.name + ' — ' + (r.w || '') + '. ' + BKSRC.citation })));
    else if (r.n === 6 && r.ml && MLSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — من المجموعة المعجمية (طبقة مستقلة' + (r.a ? '' : '، بانتظار الترجمة العربية') + ')' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + ({ vygus_2018: 'Vygus 2018', dickson_2006: 'Dickson 2006', ancient_egypt_co_uk: 'ancient-egypt.co.uk' }[r.ml] || r.ml) + ' (' + r.mid + ') — رموز Gardiner: ' + (r.g || 'بلا رموز') + '. ' + MLSRC.citation })));
    else if (r.n === 6 && r.hf && HRWSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: r.vy === 1 ? 'مدخل جديد — من ملف Mark Vygus (إصدار 2008، طبقة مستقلة' + (r.a ? '' : '، بانتظار النطق والترجمة') + ')' : 'مدخل جديد — من ملفات Hierowords (طبقة مستقلة' + (r.a ? '' : '، بانتظار النطق والترجمة') + ')' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ملف «' + r.hf + '» — رموز Gardiner: ' + r.g + (r.tl ? ' — النقل في المصدر (ترميز Hierowords الأصلي): ' + r.tl + (r._tlx ? '؛ النطق المعروض أعلاه محوَّل آليًا من هذا الترميز (A=ꜣ، a=ꜥ، H=ḥ، x=ḫ، X=ẖ، S=š، T=ṯ، D=ḏ) ولم يُعدَّل الأصل' : '') : '') + (r.fm ? ' — المعنى في المصدر (فرنسي): ' + r.fm : '') + (r.rn ? ' — ملاحظة المصدر: ' + r.rn : '') + (r.hr ? ' — سطر إحالة (R) في المصدر' : '') + (r.hp ? ' — مواضع الرموز في المصدر: ' + r.hp : '') + '. ' + HRWSRC.citation })));
    else if (r.n === 6 && APPSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: r.vy === 2 ? 'مدخل جديد — من قوائم كلمات Hierowords (طبقة مستقلة' + (r.a ? '' : '، بانتظار الترجمة العربية') + ')' : r.vy ? 'مدخل جديد — من قاموس Mark Vygus (طبقة مستقلة' + (r.a ? '' : '، بانتظار الترجمة العربية') + ')' : r.lm ? 'مدخل جديد — كتابة أخرى مربوطة بمدخل TLA (طبقة مستقلة)' : r.a ? 'مدخل جديد — من تطبيق الأندرويد (الرسم والنطق والمعنى كما زوّد بها المستخدم)' : 'مدخل جديد — رسم فقط (بانتظار النطق والمعنى)' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + APPSRC.name + ' — رموز Gardiner: ' + r.g + (r.mdc ? ' — الترميز الأصلي في المصدر: ' + r.mdc : '') + '. ' + APPSRC.citation + (r.lm ? ' — ربط الكتابة بالمدخل: ذكرت قائمة كتابات AED (Ancient Egyptian Dictionary، TLA، CC BY-SA 4.0) هذه الكتابة ضمن كتابات المدخل رقم TLA ' + r.lm + '، ومنه نُقلت النقحرة والمعنى والنوع (كما في المدخل الأصلي).' : '') + (r.vy === 2 ? ' — الرموز والنقحرة والمعنى الإنجليزي من قائمة كلمات في صيغة Hierowords (اسم الملف في الملاحظة)؛ للدراسة الشخصية فقط. النقحرة محوَّلة من ترميز MdC.' : r.vy ? ' — الرموز والنقحرة والمعنى الإنجليزي والنوع من قاموس Mark Vygus (ملف Hierowords، يُستخدم للدراسة الشخصية غير التجارية فقط؛ لا تشارك هذه الصفحة علناً). النقحرة محوَّلة من ترميز MdC.' : '') + (r.nt ? ' ملاحظة: ' + r.nt : '') })));
    else if (r.n === 5 && r.sx === 't' && TNSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — كلمة من قائمة TLA الحالية (طبقة مستقلة' + (r.as ? '، الترجمة العربية من TLA' : '، الترجمة العربية آلية') + ')' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + TNSRC.name + ' — رقم الكلمة في TLA: ' + r.lm + (r.k ? ' — عدد مرات ورود هذه الكتابة: ' + r.k : ' — الكتابة: الشكل المعجمي للكلمة في القائمة') + ' — رموز Gardiner: ' + r.g + '. ' + TNSRC.citation })));
    else if (r.n === 5 && r.sx === 'q' && WDSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — كتابة الكلمة كما في قائمة كلمات TLA الحالية (طبقة مستقلة)' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + WDSRC.name + ' — ' + WDSRC.license + ' — رقم الكلمة في TLA: ' + r.lm + ' — رموز Gardiner: ' + r.g + '. ' + WDSRC.citation })));
    else if (r.n === 5 && r.sx === 'a' && AEDSPSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — كتابة أخرى للكلمة وردت في النصوص (AED)' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + AEDSPSRC.name + ' — ' + AEDSPSRC.license + ' — رقم الكلمة: ' + r.lm + ' — عدد مرات ورود هذه الكتابة: ' + (r.k || 1) + ' — رموز Gardiner: ' + r.g + '. ' + AEDSPSRC.citation })));
    else if (r.n === 5 && r.sx === 'o' && ORSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — كتابة أخرى للكلمة وردت في النصوص (طبقة مستقلة)' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + ORSRC.name + ' — ' + ORSRC.license + ' — رقم الكلمة في TLA: ' + r.lm + (r.k ? ' — عدد مرات ورود هذه الكتابة: ' + r.k : ' — الكتابة: الشكل المعجمي للكلمة في القائمة') + ' — رموز Gardiner: ' + r.g + '. ' + ORSRC.citation })));
    else if (r.n === 5 && LEMSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — كتابة أخرى لنفس المدخل (طبقة مستقلة)' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + LEMSRC.name + ' — ' + LEMSRC.license + ' — رقم TLA: ' + r.lm + ' — هذه كتابة مختلفة لنفس المدخل وردت في هذا المصدر، فأُضيفت مدخلاً منفصلاً ولم يُغيَّر المدخل الأصلي (رموز: ' + r.g + '). ' + LEMSRC.citation })));
    else if (r.n === 3 && USRSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — أضافه المستخدم' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + USRSRC.name + (r.lm ? ' — رقم المدخل في مصدره: ' + r.lm : '') + (r.mdc ? ' — MdC: ' + r.mdc : '') + ' — رموز Gardiner: ' + r.g + '. ' + USRSRC.citation + (r.nt ? ' ملاحظة: ' + r.nt : '') })));
    else if (r.n === 2 && EXTSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — طبقة مستقلة (قواميس مجمَّعة)' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + (r.sx || []).join('، ') + ' — ' + EXTSRC.name + ' — ' + EXTSRC.license + ' — العلامات محوَّلة من رموز Gardiner في المصدر (' + r.g + '). ' + EXTSRC.citation })));
    else if (r.n === 7 && AAEWSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — الكتابة الكاملة لمكوّنات المدخل (طبقة مستقلة)' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + AAEWSRC.name + ' — رقم المدخل: ' + r.lm + ' — رموز Gardiner: ' + r.g + '. ' + AAEWSRC.citation })));
    else if (r.n && TLASRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — طبقة مستقلة' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + TLASRC.name + ' — ' + TLASRC.version + ' — ' + TLASRC.license + ' — معرّف TLA: ' + r.i + (r.tl ? ' — النقل الأصلي في المصدر: ' + r.tl : '') + (r.hr ? ' — الكتابة في المصدر (بعلامات إضافية): ' + r.hr : '') + '. ' + TLASRC.citation })));
    if (r.wm && WMSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'النطق والمعنى منقولان بالمطابقة الحرفية للكتابة' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'هذا المدخل (من قاموس الأندرويد) ' + (r.wm.o ? 'علاماته الهيروغليفية هي نفسها في مدخل آخر لكن بترتيب مختلف' : 'كتابته الهيروغليفية مطابقة تمامًا لكتابة مدخل آخر') + (r.wm.c ? ' (تسلسل الأكواد نفسه) في مدخل أو أكثر تعود للكلمة نفسها بنطق أو معنى متقارب (' + r.wm.t + ')، فنُقل نطق أرجحها' + (r.wm.k > 1 ? ' وجُمعت معانيها المتميزة (' + r.wm.k + ') وبينها «|»' : ' ومعناها') : r.wm.k > 1 ? ' بنفس النطق (' + r.wm.t + ') وله في القاموس ' + r.wm.k + ' معانٍ مختلفة، فجُمعت هنا وبينها «|»، ويبقى لك اختيار الأنسب' : ' (' + r.wm.t + '، رقم ' + r.wm.s + ')، فنُقل منه النطق والمعنى والترجمة كما هي') + '. حالة الترجمة تبقى كما في المدخل المصدر، ولم تُغيَّر أي بيانات أصلية.' })));
    if (r.n === 8 && KKSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مدخل جديد — من ويكيقاموس المصري القديم (طبقة مستقلة، المعنى بالإنجليزية بلا ترجمة عربية)' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'المصدر: ' + KKSRC.name + ' — ' + KKSRC.license + '. ' + KKSRC.citation })));
    if (!r.h && r.hx && r.hs && r.hs.src === 'aed') panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مصدر الكتابة الهيروغليفية' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'سجل هذا المدخل لا يتضمن كتابة هيروغليفية. الكتابة المعروضة هي أكثر كتابة وردت لنفس الكلمة (رقم ' + r.i + ') في ' + (XF2SRC ? XF2SRC.aed : 'AED') + ' — عدد مرات ورودها: ' + (r.hs.n || 1) + '. ترتيب العلامات خطي (بدون تنسيق المجموعات). لم تُغيَّر أي بيانات أصلية.' })));
    if (!r.h && r.hx && r.hs && r.hs.src === 'x') panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مصدر الكتابة الهيروغليفية' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'سجل هذا المدخل لا يتضمن كتابة هيروغليفية. الكتابة المعروضة منقولة من مدخل آخر في القاموس (رقم ' + r.hs.f + ') له النطق نفسه ومعنى متطابق. لم تُغيَّر أي بيانات أصلية.' })));
    if (!r.h && r.hx && r.hs && r.hs.src === 'lx') panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مصدر الكتابة الهيروغليفية' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'سجل هذا المدخل لا يتضمن كتابة هيروغليفية. الكتابة المعروضة هي الشكل المعجمي للكلمة نفسها (رقم TLA ' + r.i + ') في ' + (LXSRC ? LXSRC.name : 'قائمة كلمات TLA') + '. لم تُغيَّر أي بيانات أصلية.' })));
    if (!r.h && r.hx && r.hs && r.hs.src === 'kk') panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مصدر الكتابة الهيروغليفية' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'سجل هذا المدخل لا يتضمن كتابة هيروغليفية. الكتابة المعروضة من مدخل «' + r.hs.k + '» في ويكيقاموس المصري القديم (CC BY-SA 4.0)، طابقتها بالنطق' + (r.hs.c ? ' ومعها تطابق المعنى الإنجليزي لأن النطق يتكرر في المعجم' : ' وهو نطق فريد في المعجم') + '. لم تُغيَّر أي بيانات أصلية.' })));
    else if (!r.h && r.hx && r.hs && r.hs.src === 'lem') panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مصدر الكتابة الهيروغليفية' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'سجل هذا المدخل في المعجم الأصلي بلا كتابة هيروغليفية. الكتابة المعروضة وردت لنفس رقم TLA (' + r.i + ') في قائمة TLA Lemmata in Wikidata 2024 (CC BY-SA 4.0)، ولم تُغيَّر أي بيانات أصلية.' })));
    else if (!r.h && r.hx && r.hs && r.hs.src === 'wd' && WDSRC) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مصدر الكتابة الهيروغليفية' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'سجل هذا المدخل لا يتضمن كتابة هيروغليفية. الكتابة المعروضة هي كتابة الكلمة نفسها (رقم TLA ' + r.i + ') في قائمة كلمات TLA الحالية: ' + WDSRC.name + ' — ' + WDSRC.license + '. لم تُغيَّر أي بيانات أصلية.' })));
    else if (!r.h && r.hx) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'مصدر الكتابة الهيروغليفية' }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: 'لا يتضمن سجل هذا المدخل في المعجم كتابة هيروغليفية. المعروض هو أكثر كتابة تكراراً لنفس رقم TLA (' + r.i + ') في نصوص TLA v18/v19 (' + r.hs.n + ' شاهدًا، ' + r.hs.k + ' كتابة مختلفة). هي كتابة مشهودة في النصوص وليست كتابة المعجم، ولم تُغيّر أي بيانات أصلية.' })));
    relPanels(r).forEach(function (p) { panels.push(p); });
    var rb = relatedBySigns(r);
    if (rb.length) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'كلمات تشاركها العلامات (تشابه في الرسم فقط، وليس علاقة اشتقاقية)' }),
      h('div', { class: 'sgwords', style: 'max-height:none' }, rb.map(function (x) {
        return h('button', { class: 'sgword', onclick: function () { openDetail(x.i); } }, h('span', { class: 'sgwt', text: x._pl || x.t || '' }), h('span', { class: 'sgwa', text: effAr(x) || x.e || '' }));
      }))));
    panels.push(notesBlock('w', r.i, r));

    var actions = h('div', { class: 'row' },
      r.n === 6 ? h('button', { class: 'btn pri', text: 'النطق والترجمة', onclick: function () { editDraw(r); } }) : null,
      r.n === 6 ? null : h('button', { class: 'btn pri', text: 'تعديل الترجمة', onclick: function () { editArabic(r); } }),
      hasAr ? h('button', { class: 'btn', text: 'توثيق الترجمة', onclick: function () { docModal(r); } }) : null,
      h('button', { class: 'btn', text: 'نسخ', onclick: function () { copyWord(r); } }),
      h('button', { class: 'btn', text: 'مشاركة', onclick: function () { shareWord(r); } }),
      r.u ? h('button', { class: 'btn danger', text: 'حذف كلمتي', onclick: function () { deleteUserWord(r); } }) : null);

    var typeTxt = r.yt || (r.y && TYPES[r.y]) || '';
    function entryBlock(pl, pa, arT, en, typ, col, mtf, onclick) {
      var bl = h('div', { class: 'eb', style: col ? 'border-color:' + col : '' },
        h('div', { class: 'ebl', text: 'النطق' }),
        h('div', { class: 'ebp', style: col ? 'color:' + col : '' }, h('span', { class: 'ebpl', text: pl || '—' }), pa ? h('span', { class: 'ebpa', text: pa }) : null),
        arT ? h('div', { class: 'ebl', text: 'الترجمة' }) : null,
        arT ? h('div', { class: 'ebt' + (mtf === 'ba' ? ' bar' : mtf ? ' mtr' : ''), style: (col && !mtf) ? 'color:' + col : '', text: arT }) : null,
        arT && mtf && mtf !== 'ba' ? h('div', { class: 'ebm', text: 'ترجمة آلية' }) : null,
        arT && mtf === 'ba' ? h('div', { class: 'ebm2', text: 'ترجمة مكتبة الإسكندرية' }) : null,
        en ? h('div', { class: 'ebe', text: en }) : null,
        typ ? h('div', { class: 'ebk', text: typ }) : null);
      if (onclick) { bl.style.cursor = 'pointer'; bl.addEventListener('click', onclick); }
      return bl;
    }
    var useBa = !!(r.ba && (!hasAr || isMT(r)));
    var mainAr = useBa ? r.ba : hasAr ? ar : '';
    var blocks = [entryBlock(r._pl, r._pa, mainAr || (r.e ? '' : ''), mainAr ? (r.e ? E.cleanE(r) : '') : (r.e ? E.cleanE(r) : ''), typeTxt, null, useBa ? 'ba' : (hasAr && isMT(r)))];
    if (r.ba) panels.unshift(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'ترجمة مكتبة الإسكندرية' + (useBa && hasAr ? ' (معروضة بدل الترجمة الآلية)' : '') }), h('div', { class: 'bar', style: 'font-size:1.05rem', text: r.ba }), h('div', { class: 'latin', style: 'direction:rtl;text-align:right', text: BASRC ? BASRC.citation + ' ' + (BASRC.url || '') : '' }),
      useBa && hasAr ? h('div', { class: 'lab', style: 'margin-top:8px', text: 'الترجمة الآلية السابقة' }) : null, useBa && hasAr ? h('div', { class: 'mtr', text: ar }) : null));
    dv.forEach(function (v) {
      var mem = BYID.get(v.id);
      blocks.push(entryBlock(v.kind === 'p' ? v.p : (r._pl || ''), v.kind === 'p' ? v.pa : (r._pa || ''), v.m, '', mem && (mem.yt || (mem.y && TYPES[mem.y])) || '', v.col, v.mt, function () { openRel(v.id); }));
    });
    var gline = r.g ? h('div', { class: 'gline' }, h('span', { class: 'ebl', text: 'رموز Gardiner' }), h('span', { class: 'gcodes', text: r.g.replace(/-/g, ' - ') })) : null;
    if (r._also && r._also.length && DUP.on) panels.push(h('div', { class: 'panel' },
      h('div', { class: 'lab', text: 'نسخ مطابقة ١٠٠٪ من مصادر أخرى (' + r._also.length.toLocaleString('ar-EG') + ') — نفس العلامات والنطق والمعنى، أُزيلت من القائمة' }),
      h('div', { class: 'rellist' }, r._also.map(relLink).filter(Boolean))));
    if (r._dupOf && DUP.on) panels.push(h('div', { class: 'panel' }, h('div', { class: 'lab', text: 'هذه نسخة مطابقة ١٠٠٪ أُزيلت من القائمة؛ الكلمة الباقية:' }), h('div', { class: 'rellist' }, [relLink(r._dupOf)].filter(Boolean))));
    var more = h('details', { class: 'moredet' }, h('summary', { text: 'المصدر والتوثيق والتفاصيل' }),
      codes, tags.length ? h('div', { class: 'dtags' }, tags) : null, panels);
    var menu = h('div', { class: 'dmenu' }, actions); menu.style.display = 'none';
    var menuBtn = h('button', { class: 'iconbtn', 'aria-label': 'المزيد', text: '⋯' });
    menuBtn.addEventListener('click', function (ev) { ev.stopPropagation(); menu.style.display = menu.style.display === 'none' ? 'block' : 'none'; });
    head.querySelector('.acts').append(menuBtn);
    sheet.append(head, menu, h('div', { class: 'detail fadein' }, big, gline, blocks, anBtn(r), attBlock(r), more));
    sheet.classList.add('open'); sheet.scrollTop = 0; document.body.style.overflow = 'hidden';
  }

  /* Attestations: every sentence from the TLA corpus (AED-TEI, CC BY-SA 4.0) that contains this word.
     att/lemmas.json = which words occur; att/i/NN.json = sentence list per word; att/t/NNN.json = the sentences (800 each); all loaded on demand. */
  var ATTF = {}, ATTN = null, ATTX = null;
  function attGet(f) { if (!ATTF[f]) ATTF[f] = fetch(f).then(function (x) { if (!x.ok) throw 0; return x.json(); }).catch(function () { delete ATTF[f]; return null; }); return ATTF[f]; }
  function attNt(t) {
    t = String(t || '').normalize('NFC').toLowerCase();
    [['ỉ', 'j'], ['ꞽ', 'j'], ['i̯', 'j'], ['ı͗', 'j'], ['i', 'j'], ['ḳ', 'q'], ['č', 'ṯ'], ['ʾ', '']].forEach(function (p) { t = t.split(p[0]).join(p[1]); });
    t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, function (c) { return '\u0331\u0323\u032e\u0302\u030c\u0306'.indexOf(c) >= 0 ? c : ''; }).normalize('NFC');
    return t.replace(/[\s.\-=,;:()\[\]〈〉⸢⸣\/?'"_\d]/g, '');
  }
  var ATSTOP = ' the a an of to in on for be by with and or as is his her its from one who which at kind type sort particle noun verb gen ';
  function attTok(s) { var o = {}; (String(s || '').toLowerCase().match(/[a-z]+/g) || []).forEach(function (w) { if (w.length > 2 && ATSTOP.indexOf(' ' + w + ' ') < 0) o[w] = 1; }); return o; }
  function attLemma(r) {
    if (!ATTN) return null;
    var c = String((r.n === 5 && r.lm) ? r.lm : (r.wm && r.wm.s) ? r.wm.s : (r.lm || r.i) || '');
    if (ATTN[c]) return { lm: c };
    if (r._also) for (var q = 0; q < r._also.length; q++) { var aid = String(r._also[q] && r._also[q].i || r._also[q]); if (ATTN[aid]) return { lm: aid }; }
    if (!r.t || !r.n || r.n === 5) return null;   /* a TLA/AAEW word with no sentences of its own never borrows another word's */
    if (!ATTX) { ATTX = new Map(); ALL.forEach(function (x) { if (!x.n && x.t && ATTN[x.i]) { var k = attNt(x.t), a = ATTX.get(k); if (a) a.push(x); else ATTX.set(k, [x]); } }); }
    var cand = ATTX.get(attNt(r.t)) || [], et = attTok((r.e || '') + ' ' + (r.d || ''));
    var ne = Object.keys(et).length;
    var ok = ne ? cand.filter(function (x) { var xt = attTok((x.e || '') + ' ' + (x.d || '')), nx = Object.keys(xt).length, ov = 0; for (var w in et) if (xt[w]) ov++; var mn = Math.min(ne, nx); return mn > 0 && ov / mn >= 0.5 && (ov >= 2 || mn === 1); }) : [];
    if (ok.length === 1) return { lm: String(ok[0].i), via: ok[0] };
    return null;
  }
  window.__HDATT = { lemma: function (r) { return attLemma(r); }, set: function (n) { ATTN = n; } };
  /* محلل اللفظ (analyzer.js): يُحمَّل عند أول فتح فقط */
  var ANLOAD = null;
  function anBtn(r) {
    if (!String(r.t || '').trim() || r.im || r.ar) return null;
    var bt = h('button', { class: 'attbtn anbtn', text: '🔬 تحليل اللفظ: معناه المشترك واختيار علاماته ›', onclick: function () {
      if (!ANLOAD) ANLOAD = new Promise(function (ok, no) { var sc = document.createElement('script'); sc.src = 'analyzer.js?v=' + (window.__BUILD || '1'); sc.onload = ok; sc.onerror = function () { ANLOAD = null; no(); }; document.body.appendChild(sc); });
      ANLOAD.then(function () { window.__HDAN && window.__HDAN.open(r.i); }, function () { toast('تعذّر تحميل المحلل الآن'); });
    } });
    attGet('deep.json').then(function (d) { var u = d && d.map && d.map[r.i]; if (u && d.units[u]) { bt.textContent = (d.units[u].pre ? '📄 سجل أولي (لم يُحلَّل): ' : '📜 التحليل المتعمق: ') + d.units[u].t + (d.units[u].mean ? ' «' + d.units[u].mean + '»' : '') + ' ›'; bt.classList.add('andeepbtn'); } });
    return bt;
  }
  function attBlock(r) {
    var box = h('div', { class: 'attbox' });
    attGet('att/lemmas.json').then(function (n) {
      ATTN = n; var L = n && attLemma(r); if (!L) { box.remove(); return; }
      var lm = L.lm, total = n[lm], shown = 0, list = null, texts = null, PAGE = 20;
      var btn = h('button', { class: 'attbtn', text: 'جمل من النصوص فيها هذه الكلمة (' + total.toLocaleString('ar-EG') + ') ›' });
      box.append(btn);
      var more = h('button', { class: 'attbtn attmore', text: '' }); more.style.display = 'none';
      function page() {
        more.disabled = true;
        var part = list.slice(shown, shown + PAGE), need = {};
        part.forEach(function (x) { var f = 'att/t/' + ('00' + Math.floor(x[0] / 800)).slice(-3) + '.json'; need[f] = 1; });
        Promise.all(Object.keys(need).map(attGet)).then(function () {
          return Promise.all(part.map(function (x) { return attGet('att/t/' + ('00' + Math.floor(x[0] / 800)).slice(-3) + '.json').then(function (sh) { return [sh && sh[x[0] % 800], x[1]]; }); }));
        }).then(function (rows) {
          rows.forEach(function (rr) {
            var x = rr[0], p = rr[1]; if (!x) return;
            var hw = x[0].split(' '), tw = x[1].split(' '), T = (texts && texts[x[3]]) || ['', ''];
            var hl = h('div', { class: 'atthi' });
            hw.forEach(function (w, ix) { var el = (w && w !== '…' && HIERO_OK) ? hieroEl('attw', w, 1.55) : h('span', { class: 'attw miss', text: '…' }); if (ix === p) el.classList.add('atton'); hl.append(el); });
            var tl = h('div', { class: 'atttl latin' });
            tw.forEach(function (w, ix) { tl.append(h('span', { class: ix === p ? 'atton' : '', text: w }), document.createTextNode(' ')); });
            box.insertBefore(h('div', { class: 'attcard' }, hl, tl, x[5] ? h('div', { class: 'attar' }, h('span', { class: x[6] ? 'attmt atthd' : 'attmt', text: x[6] ? 'ترجمة دقيقة' : 'ترجمة آلية' }), document.createTextNode(' ' + x[5])) : null, x[2] ? h('div', { class: x[5] ? 'atttr attde' : 'atttr', text: x[2] }) : null,
              h('div', { class: 'attsrc', text: (T[0] || '') + (x[4] ? ' — سطر ' + x[4] : '') + (T[1] ? ' — ' + T[1] : '') })), more);
          });
          shown += part.length; more.disabled = false;
          if (shown < list.length) { more.style.display = ''; more.textContent = 'عرض المزيد (' + (list.length - shown).toLocaleString('ar-EG') + ' باقية) ›'; } else more.style.display = 'none';
        });
      }
      btn.onclick = function () {
        btn.disabled = true;
        Promise.all([attGet('att/i/' + ('0' + (parseInt(lm, 10) % 64)).slice(-2) + '.json'), attGet('att/texts.json')]).then(function (v) {
          list = (v[0] && v[0][lm]) || []; texts = v[1]; btn.remove();
          box.append(h('div', { class: 'attnote', text: 'كل الجمل التي وردت فيها الكلمة في نصوص TLA: ' + list.length.toLocaleString('ar-EG') + ' جملة، مرتبة من الأوضح والأكمل. الكلمة مظللة في كل جملة.' + (L.via ? ' (هذا المدخل من قاموس آخر؛ الجمل للكلمة المطابقة له نطقًا ومعنى: ' + L.via.t + ' — ' + (L.via.e || '') + ')' : '') }));
          box.append(more);
          box.append(h('div', { class: 'attnote', text: 'المصدر: نصوص Thesaurus Linguae Aegyptiae (BBAW/SAW) كما نشرها Simon D. Schweitzer في AED-TEI (CC BY-SA 4.0). الترجمة الألمانية من المصدر كما هي. «ترجمة دقيقة» = ترجمها Claude جملةً جملة من الألمانية. «ترجمة آلية» = نموذج OPUS-MT (جامعة هلسنكي) وقد تخطئ. الألمانية هي الأصل. «…» = كلمة بلا علامات مسجلة في المصدر أو بلا مقابل في Unicode. العلامات بترتيبها في المصدر (بدون تنسيق المربعات).' }));
          page();
        });
      };
      more.onclick = page;
    });
    return box;
  }

  function relatedBySigns(r) {
    if (!r.h) return [];
    var chars = []; Array.from(r.h).forEach(function (c) { if (!/[\u{13430}-\u{1343F}]/u.test(c) && chars.indexOf(c) === -1) chars.push(c); });
    if (chars.length < 2) return [];
    var ix = glyphIdx(), cnt = new Map();
    chars.forEach(function (c) {
      var a = ix.get(c) || []; if (a.length > 6000 && chars.length > 2) return;
      for (var i = 0; i < a.length; i++) { var x = a[i]; if (x === r) continue; cnt.set(x, (cnt.get(x) || 0) + 1); }
    });
    var need = Math.max(2, Math.ceil(chars.length * 0.6)), out = [];
    cnt.forEach(function (n, x) {
      if (n < need || !(effAr(x) || x.e)) return;
      var xs = new Set(Array.from(x.h)), union = chars.length + xs.size - n;
      out.push({ r: x, s: n / union });
    });
    out.sort(function (a, b) { return b.s - a.s || (a.r.h.length - b.r.h.length); });
    return out.slice(0, 8).map(function (o) { return o.r; });
  }
  function shareWord(r) {
    var ar = effAr(r), txt = [disp(r), r.t, ar || r.e].filter(Boolean).join('\n');
    if (navigator.share) navigator.share({ text: txt }).catch(function () {}); else copyWord(r);
  }
  async function copyWord(r) {
    var ar = effAr(r);
    var txt = [disp(r), r.t, ar || r.e, ar && r.e ? '(' + r.e + ')' : ''].filter(Boolean).join('  ');
    try { await navigator.clipboard.writeText(txt); toast('تم النسخ'); }
    catch (e) { toast('تعذّر النسخ من هذه الصفحة'); }
  }
  function route() {
    var m = location.hash;
    if (m.indexOf('#w-') === 0) showDetail(decodeURIComponent(m.slice(3)));
    else { NAV = 0; hideSheet(); }
  }

  /* ---------- modals ---------- */
  function openModal(nodes) {
    var m = $('modal'); m.textContent = '';
    nodes.forEach(function (n) { if (n) m.append(n); });
    $('modalwrap').classList.add('open');
  }
  function closeModal() { $('modalwrap').classList.remove('open'); $('modal').textContent = ''; }

  function provLine(r) {
    var p = prov(r), box = h('div', { class: 'prov' });
    box.append(h('span', { class: 'badge m-' + p.m, text: provLabel(p) }), h('span', { class: 'badge st-' + p.st, text: STATUS[p.st] }));
    if (p.date) box.append(h('span', { class: 'pdate', text: p.dateLabel + ': ' + p.date }));
    box.append(h('button', { class: 'plink', text: 'تفاصيل التوثيق', onclick: function () { docModal(r); } }));
    return box;
  }
  function docModal(r) {
    var p = prov(r), a = arxOf(r.i);
    function sel(map, cur) {
      var s0 = h('select', null, Object.keys(map).map(function (k) { return h('option', { value: k, text: map[k], selected: k === cur ? 'selected' : null }); }));
      s0.value = cur; return s0;
    }
    var mSel = sel(METHODS, p.m), stSel = sel(STATUS, p.st);
    var srcIn = h('input', { dir: 'rtl', placeholder: 'مصدر الترجمة' }); srcIn.value = p.src;
    var refIn = h('input', { dir: 'rtl', placeholder: 'المرجع (كتاب، صفحة، رابط) — مطلوب للتأكيد بمصدر' }); refIn.value = p.ref;
    var noteIn = h('textarea', { placeholder: 'ملاحظات المراجع' }); noteIn.value = p.note;
    var src = [r.e ? 'English: ' + r.e : '', r.d ? 'Deutsch: ' + r.d : ''].filter(Boolean).join('\n');
    openModal([
      h('h2', { text: 'توثيق الترجمة العربية' }),
      h('label', { text: 'النص العربي' }), h('div', { class: 'note', text: effAr(r) || '' }),
      src ? h('label', { text: 'المعنى الأصلي في المصدر الأكاديمي (ليس ترجمة عربية)' }) : null,
      src ? h('div', { class: 'note ltr', style: 'direction:ltr;text-align:left;white-space:pre-wrap', text: src }) : null,
      h('label', { text: 'طريقة إعداد الترجمة' }), mSel,
      h('label', { text: 'المصدر' }), srcIn,
      h('label', { text: 'حالة المراجعة' }), stSel,
      h('label', { text: 'المرجع' }), refIn,
      h('label', { text: 'ملاحظات المراجع' }), noteIn,
      p.date ? h('div', { class: 'note', text: p.dateLabel + ': ' + p.date }) : h('div', { class: 'note', text: 'التاريخ: غير متوفر' }),
      h('div', { class: 'note', text: 'المراجعة ليست دليلًا على صحة الترجمة. «مؤكدة بمصدر» تتطلب مرجعًا يمكن الرجوع إليه، و«من مصدر أكاديمي» تتطلب ذكر المصدر.' }),
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', text: 'حفظ', onclick: function () {
          var st = stSel.value, m = mSel.value, sv = srcIn.value.trim(), rv = refIn.value.trim();
          if (st === 'confirmed' && !rv) { toast('«مؤكدة بمصدر» تتطلب كتابة المرجع'); return; }
          if (m === 'academic' && !sv) { toast('اكتب المصدر الأكاديمي'); return; }
          var x = S.arx[r.i] = S.arx[r.i] || {};
          if (m !== p.m) x.m = m; if (sv !== p.src) x.src = sv;
          if (st === 'unreviewed' && !isOk(r.i)) delete x.st; else x.st = st;
          if (rv) x.ref = rv; else delete x.ref;
          if (noteIn.value.trim()) x.note = noteIn.value.trim(); else delete x.note;
          x.ts = todayStr(); syncOk(r.i, st);
          scheduleSave(); closeModal(); showDetail(r.i); render(); toast('تم حفظ التوثيق');
        } }),
        h('button', { class: 'btn', text: 'إلغاء', onclick: closeModal }),
        Object.keys(a).some(function (k) { return k !== 'prev'; })
          ? h('button', { class: 'btn danger', text: 'مسح توثيقي', onclick: function () {
              var x = S.arx[r.i]; var keep = x && x.prev ? { prev: x.prev } : null;
              if (a.st) syncOk(r.i, 'unreviewed');
              if (keep) S.arx[r.i] = keep; else delete S.arx[r.i];
              scheduleSave(); closeModal(); showDetail(r.i); render(); toast('مُسح التوثيق، والنص كما هو');
            } }) : null)
    ]);
  }
  /* Change the Arabic text of r. The previous effective text is kept (S.arx[id].prev, last 5) and the documentation of the
     old text (method, source, status, reference) is cleared, because it described the old wording; notes are kept. */
  function applyText(r, v, noPrev) {
    var cur = effAr(r) || '';
    if (v === cur) return false;
    if (!noPrev) pushPrev(r.i, cur);
    if (r.u) { var w = S.words.find(function (x) { return x.i === r.i; }); if (w) w.a = v; r.a = v; delete S.edits[r.i]; }
    else if (v === (r.a || '')) delete S.edits[r.i];
    else S.edits[r.i] = v;
    var x = S.arx[r.i] = S.arx[r.i] || {};
    var hadStatus = (x.st && x.st !== 'unreviewed') || isOk(r.i);
    delete x.m; delete x.src; delete x.ref;
    if (hadStatus) { x.st = 'unreviewed'; syncOk(r.i, 'unreviewed'); } else delete x.st;
    x.ts = todayStr();
    reindex(r);
    return hadStatus;
  }
  function editArabic(r) {
    var ta = h('textarea', { 'aria-label': 'الترجمة العربية' }); ta.value = effAr(r) || '';
    var prev = arxOf(r.i).prev || [];
    function done(msg) { scheduleSave(); closeModal(); showDetail(r.i); render(); toast(msg); }
    openModal([
      h('h2', { text: 'تعديل الترجمة العربية' }),
      h('div', { class: 'note ltr', style: 'direction:ltr;text-align:left', text: (r.t || '') + (r.e ? ' — ' + r.e : '') }),
      h('label', { text: 'الترجمة' }), ta,
      h('div', { class: 'note', text: 'التعديل يُحفظ في بياناتك فقط ولا يمسّ المصدر الأصلي. النص السابق يُحفظ لتسترجعه، وتوثيق النص القديم (الحالة والمرجع) يُمسح لأنه لا ينطبق على النص الجديد.' }),
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', text: 'حفظ', onclick: function () {
          var lost = applyText(r, ta.value.trim());
          done(lost ? 'تم الحفظ، وعادت حالة المراجعة إلى «غير مراجعة»' : 'تم الحفظ');
        } }),
        h('button', { class: 'btn', text: 'إلغاء', onclick: closeModal }),
        prev.length
          ? h('button', { class: 'btn', text: 'رجوع للنسخة السابقة', onclick: function () {
              var last = S.arx[r.i].prev.pop(); applyText(r, last.t, true); done('عادت النسخة السابقة');
            } }) : null,
        (!r.u && Object.prototype.hasOwnProperty.call(S.edits, r.i))
          ? h('button', { class: 'btn danger', text: 'استرجاع الأصل', onclick: function () { applyText(r, r.a || ''); done('رجع النص الأصلي'); } })
          : null)
    ]);
    setTimeout(function () { ta.focus(); }, 50);
  }

  function addWordModal() {
    var t = h('input', { class: 'ltr', dir: 'ltr', placeholder: 'مثال: ḥtp', autocapitalize: 'off' });
    var hi = h('input', { class: 'ltr', dir: 'ltr', placeholder: 'الصق الرموز الهيروغليفية (اختياري)' });
    var a = h('textarea', { placeholder: 'المعنى بالعربي' });
    var e = h('input', { class: 'ltr', dir: 'ltr', placeholder: 'English (optional)' });
    var y = h('select', null, h('option', { value: '', text: 'النوع (اختياري)' }),
      Object.keys(TYPES).filter(function (k) { return k !== 'undefined'; }).map(function (k) { return h('option', { value: k, text: TYPES[k] }); }));
    openModal([
      h('h2', { text: 'إضافة كلمة' }),
      h('label', { text: 'النطق بالحروف اللاتينية *' }), t,
      h('label', { text: 'الكتابة الهيروغليفية' }), hi,
      h('label', { text: 'الترجمة العربية *' }), a,
      h('label', { text: 'الترجمة الإنجليزية' }), e,
      h('label', { text: 'نوع الكلمة' }), y,
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', text: 'حفظ الكلمة', onclick: function () {
          var tv = t.value.trim(), av = a.value.trim();
          if (!tv || !av) { toast('اكتب النطق والترجمة العربية'); return; }
          var w = { i: 'u' + Date.now().toString(36), t: tv, h: hi.value.trim(), a: av, e: e.value.trim(), y: y.value };
          S.words.push(w); addUserRecord(w); scheduleSave();
          closeModal(); setTab('mine'); toast('تمت إضافة الكلمة');
        } }),
        h('button', { class: 'btn', text: 'إلغاء', onclick: closeModal }))
    ]);
  }
  function deleteUserWord(r) {
    S.words = S.words.filter(function (w) { return w.i !== r.i; });
    S.fav = S.fav.filter(function (x) { return x !== r.i; });
    S.hist = S.hist.filter(function (x) { return x !== r.i; });
    delete S.edits[r.i]; delete S.arx[r.i];
    BYID.delete(r.i); ALL = ALL.filter(function (x) { return x.i !== r.i; });
    scheduleSave(); closeDetail(); render(); toast('تم الحذف');
  }

  function importText(txt) {
    var added = 0, edited = 0;
    function addW(o) {
      if (!o || !o.t || !o.a) return;
      var w = { i: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t: String(o.t), h: String(o.h || ''), a: String(o.a), e: String(o.e || ''), y: String(o.y || '') };
      S.words.push(w); addUserRecord(w); added++;
    }
    var data = null;
    try { data = JSON.parse(txt); } catch (e) { data = null; }
    if (data && !Array.isArray(data) && typeof data === 'object') {
      (data.words || []).forEach(function (w) {
        if (w && w.i && !BYID.has(w.i)) { S.words.push(w); addUserRecord(w); added++; }
      });
      Object.keys(data.edits || {}).forEach(function (id) { S.edits[id] = String(data.edits[id]); edited++; });
      if (data.arx && typeof data.arx === 'object') S.arx = Object.assign({}, S.arx, data.arx);
      if (data.nb || data.nl) { var nb0 = S.nb.length; mergeNotebook(data); added += S.nb.length - nb0; scheduleSave(); }
    } else if (Array.isArray(data)) {
      data.forEach(addW);
    } else {
      txt.split(/\r?\n/).forEach(function (line) {
        if (!line.trim()) return;
        var p = line.indexOf('\t') !== -1 ? line.split('\t') : line.split(/\s*[|,؛]\s*/);
        addW({ t: p[0] && p[0].trim(), h: p[1] && p[1].trim(), a: p[2] && p[2].trim(), e: p[3] && p[3].trim() });
      });
    }
    rebuildUser(); scheduleSave(); render();
    return { added: added, edited: edited };
  }


  /* ---------- personal research notebook ---------- */
  var NBK = { n: 'ملاحظة', h: 'فرضية' };
  function nbNew() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function nbGroups() { return uniq(S.nb.map(function (n) { return n.g; }).filter(Boolean)); }
  function nbDate(ts) { try { return new Date(ts).toLocaleDateString('ar-EG'); } catch (e) { return ''; } }
  function noteTargets(n) {
    var out = [];
    (n.w || []).forEach(function (id) { var r = BYID.get(id); if (r) out.push(h('button', { class: 'nbref', text: '𓂀 ' + (r._pl || r.t || id), onclick: function () { closeModal(); openDetail(id); } })); });
    (n.s || []).forEach(function (c) { out.push(h('span', { class: 'nbref sg', text: 'علامة ' + c })); });
    return out;
  }
  function noteCard(n, again) {
    var c = h('div', { class: 'nbcard ' + n.k },
      h('div', { class: 'nbhead' }, h('span', { class: 'nbbadge ' + n.k, text: NBK[n.k] || 'ملاحظة' }), n.g ? h('span', { class: 'nbgrp', text: n.g }) : null, n.p ? h('span', { class: 'nbgrp', dir: 'auto', text: 'اللفظ: ' + n.p }) : null, h('span', { class: 'nbdate', text: nbDate(n.u || n.c) })),
      h('div', { class: 'nbtext', text: n.t }),
      noteTargets(n).length ? h('div', { class: 'nbrefs' }, noteTargets(n)) : null);
    c.addEventListener('click', function (ev) { if (ev.target.closest && ev.target.closest('.nbref')) return; noteEditor(n, null, again); });
    return c;
  }
  function noteEditor(n, preset, again) {
    var isNew = !n; n = n || { id: nbNew(), k: (preset && preset.k) || 'n', t: '', g: '', w: (preset && preset.w) || [], s: (preset && preset.s) || [], c: Date.now() };
    var kind = n.k;
    var seg = h('div', { class: 'seg' });
    function drawSeg() { seg.textContent = ''; ['n', 'h'].forEach(function (k) { seg.append(h('button', { class: kind === k ? 'on' : '', text: NBK[k], onclick: function () { kind = k; drawSeg(); } })); }); }
    drawSeg();
    var ta = h('textarea', { dir: 'rtl', style: 'min-height:140px', placeholder: 'اكتب هنا. هذا نصك الشخصي ولا يُعرض كمعلومة من المصادر.' }); ta.value = n.t;
    var gi = h('input', { dir: 'rtl', list: 'nbgl', placeholder: 'المجموعة (اختياري)، مثل: أفعال الحركة' }); gi.value = n.g || '';
    var dl = h('datalist', { id: 'nbgl' }, nbGroups().map(function (g) { return h('option', { value: g }); }));
    var done = function () { if (again) again(); else closeModal(); };
    openModal([
      h('h2', { text: isNew ? 'إضافة إلى دفتري' : 'تعديل' }),
      h('div', { class: 'note', text: 'ملاحظاتك وفرضياتك محفوظة عندك فقط ومفصولة عن بيانات المصادر.' }),
      seg, ta, gi, dl,
      noteTargets(n).length ? h('div', { class: 'nbrefs' }, noteTargets(n)) : null,
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', text: 'حفظ', onclick: function () {
          var t = ta.value.trim(); if (!t) { toast('النص فارغ'); return; }
          n.t = t; n.k = kind; n.g = gi.value.trim(); n.u = Date.now();
          S.nb = S.nb.filter(function (x) { return x.id !== n.id; }); S.nb.unshift(n); scheduleSave(); done();
        } }),
        isNew ? null : h('button', { class: 'btn danger', text: 'حذف', onclick: function () {
          if (!confirm('حذف هذه الملاحظة؟')) return;
          S.nb = S.nb.filter(function (x) { return x.id !== n.id; }); S.nd = uniq(S.nd.concat([n.id])); scheduleSave(); done();
        } }),
        h('button', { class: 'btn', text: 'إلغاء', onclick: done }))
    ]);
    setTimeout(function () { try { ta.focus(); } catch (e) { } }, 60);
  }
  function linkEditor(r, again) {
    var done = function () { if (again) again(); else closeModal(); };
    var si = h('input', { class: 'ltr', dir: 'ltr', placeholder: 'ابحث بالنطق عن الكلمة المراد ربطها', autocapitalize: 'off' });
    var li = h('input', { dir: 'rtl', placeholder: 'نوع العلاقة، مثل: من نفس الجذر / مرادف / ضد' });
    var res = h('div', { class: 'sgwords' });
    si.addEventListener('input', function () {
      res.textContent = ''; var q = si.value.trim(); if (!q) return;
      E.search(ALL, q, 'exact').filter(function (x) { return x.i !== r.i; }).slice(0, 12).forEach(function (x) {
        res.append(h('button', { class: 'sgword', onclick: function () {
          S.nl.push({ a: r.i, b: x.i, l: li.value.trim(), c: Date.now() }); scheduleSave(); toast('تم الربط'); done();
        } }, h('span', { class: 'sgwt', text: x._pl || x.t || '' }), h('span', { class: 'sgwa', text: effAr(x) || x.e || '' })));
      });
    });
    openModal([h('h2', { text: 'ربط بكلمة أخرى' }), h('div', { class: 'note', text: 'العلاقة شخصية، لا تغيّر بيانات المصادر.' }), li, si, res, h('div', { class: 'row' }, h('button', { class: 'btn', text: 'إلغاء', onclick: done }))]);
  }
  /* notes + (for words) personal links, shown in the word page and in the sign pages */
  function notesBlock(kind, key, r, again) {
    var box = h('div', { class: 'panel mynote' });
    function draw() {
      box.textContent = '';
      box.append(h('div', { class: 'lab', text: 'دفتري — ملاحظات وفرضيات شخصية (ليست من المصادر الأكاديمية)' }));
      var list = S.nb.filter(function (n) { return (kind === 'w' ? n.w : n.s).indexOf(key) !== -1; });
      var refresh = again || function () { closeModal(); draw(); };
      list.forEach(function (n) { box.append(noteCard(n, refresh)); });
      if (kind === 'w') {
        S.nl.filter(function (l) { return l.a === key || l.b === key; }).forEach(function (l) {
          var oid = l.a === key ? l.b : l.a, o = BYID.get(oid); if (!o) return;
          box.append(h('div', { class: 'nblink' }, h('span', { class: 'nbbadge l', text: 'علاقة' }), h('span', { text: l.l || 'مرتبطة' }),
            h('button', { class: 'nbref', text: '𓂀 ' + (o._pl || o.t || oid), onclick: function () { openRel(oid); } }),
            h('button', { class: 'nbx', 'aria-label': 'حذف العلاقة', text: '×', onclick: function () { S.nl = S.nl.filter(function (x) { return x !== l; }); scheduleSave(); draw(); } })));
        });
      }
      var preset = kind === 'w' ? { w: [key] } : { s: [key] };
      box.append(h('div', { class: 'row' },
        h('button', { class: 'btn', text: '＋ ملاحظة', onclick: function () { noteEditor(null, Object.assign({ k: 'n' }, preset), refresh); } }),
        h('button', { class: 'btn', text: '＋ فرضية', onclick: function () { noteEditor(null, Object.assign({ k: 'h' }, preset), refresh); } }),
        kind === 'w' && r ? h('button', { class: 'btn', text: '⇄ ربط بكلمة', onclick: function () { linkEditor(r, function () { closeModal(); draw(); }); } }) : null));
    }
    draw(); return box;
  }
  function notebookModal() {
    var q = '', grp = '', kindF = '';
    var qi = h('input', { dir: 'rtl', placeholder: 'ابحث داخل دفتري' });
    var chips = h('div', { class: 'schips' }), list = h('div', { class: 'nbscroll' });
    function draw() {
      chips.textContent = '';
      [['', 'الكل'], ['n', 'ملاحظات'], ['h', 'فرضيات']].forEach(function (x) { chips.append(h('button', { class: kindF === x[0] ? 'on' : '', text: x[1], onclick: function () { kindF = x[0]; draw(); } })); });
      nbGroups().forEach(function (g) { chips.append(h('button', { class: grp === g ? 'on' : '', text: g, onclick: function () { grp = grp === g ? '' : g; draw(); } })); });
      list.textContent = '';
      var items = S.nb.filter(function (n) {
        if (kindF && n.k !== kindF) return false; if (grp && n.g !== grp) return false;
        if (!q) return true; var hay = (n.t + ' ' + (n.g || '') + ' ' + (n.w || []).map(function (id) { var r = BYID.get(id); return r ? (r._pl || '') + ' ' + (effAr(r) || '') : ''; }).join(' ')).toLowerCase();
        return hay.indexOf(q) !== -1;
      }).sort(function (a, b) { return (b.u || b.c || 0) - (a.u || a.c || 0); });
      if (!items.length) list.append(h('div', { class: 'empty', text: S.nb.length ? 'لا نتائج.' : 'دفترك فارغ. افتح أي كلمة أو علامة واضغط «＋ ملاحظة».' }));
      items.forEach(function (n) { list.append(noteCard(n, notebookModal)); });
    }
    qi.addEventListener('input', function () { q = qi.value.trim().toLowerCase(); draw(); });
    openModal([h('h2', { text: 'دفتري (' + S.nb.length.toLocaleString('ar-EG') + ')' }), qi, chips, list, h('div', { class: 'row' }, h('button', { class: 'btn', text: 'إغلاق', onclick: closeModal }))]);
    draw();
  }

  function saveBlob(blob, name, okMsg) {
    // inside Claude the page must hand files to the platform (browser downloads are blocked in the frame)
    var dlNs = (typeof claude !== 'undefined' && claude && claude.use) ? claude.use('downloads') : Promise.resolve(null);
    Promise.resolve(dlNs).then(function (ns) {
      if (!ns) { plain(); return; }
      ns.save({ filename: name, data: blob }).then(function (r) { if (r && r.status === 'saved') toast(okMsg); }, function (e) {
        var c = e && e.code;
        if (c === 'declined') return;
        if (c === 'host_unavailable') { toast('التطبيق لا يسمح بحفظ الملفات هنا؛ افتح القاموس من المتصفح'); return; }
        if (c === 'rate_limited') { toast('انتظر قليلًا ثم حاول مرة أخرى'); return; }
        plain();
      });
    }, plain);
    function plain() { saveBlobPlain(blob, name, okMsg); }
  }
  function saveBlobPlain(blob, name, okMsg) {
    try {
      var file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        navigator.share({ files: [file], title: name }).then(function () { toast(okMsg); }, function (e) { if (!e || e.name !== 'AbortError') dl(); });
        return;
      }
    } catch (e) { /* fall back to a download */ }
    dl();
    function dl() {
      try {
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        toast(okMsg);
      } catch (e) { toast('تعذّر التنزيل'); }
    }
  }
  function exportSvgSigns() {
    toast('جارٍ تجهيز الملف…');
    fetch('signs_svg.json?v=20261207').then(function (r) { if (!r || !r.ok) throw 0; return r.arrayBuffer(); })
      .then(function (b) { saveBlob(new Blob([b], { type: 'application/json' }), 'signs_svg.json', 'تم حفظ ملف الرموز الملونة'); })
      .catch(function () { toast('تعذّر تجهيز الملف'); });
  }
  /* ---------- full personal backup / restore (additive, never deletes) ---------- */
  function backupDownload() {
    var d = JSON.parse(snapshotState());
    var out = JSON.stringify({ app: 'hdict', kind: 'backup', v: 1, at: new Date().toISOString(),
      count: { fav: d.fav.length, words: d.words.length, edits: Object.keys(d.edits || {}).length, notes: (d.nb || []).length }, data: d });
    var name = 'hieroglyph-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    saveBlob(new Blob([out], { type: 'application/json' }), name, 'تم حفظ النسخة الاحتياطية');
  }
  function backupRestorePick() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      f.text().then(function (t) { backupRestore(t); }, function () { toast('تعذّرت قراءة الملف'); });
    };
    inp.click();
  }
  function backupRestore(text) {
    var j; try { j = JSON.parse(text); } catch (e) { toast('الملف ليس نسخة احتياطية صالحة'); return null; }
    var d = j && j.kind === 'backup' && j.data ? j.data : j;
    if (!d || typeof d !== 'object' || !(d.fav || d.words || d.edits || d.hist || d.nb)) { toast('الملف ليس نسخة احتياطية صالحة'); return null; }
    var cur = JSON.parse(snapshotState());
    var before = { fav: S.fav.length, words: S.words.length, edits: Object.keys(S.edits).length, nb: S.nb.length };
    mergeInto(d, false);
    // current values win on conflict: restoring never overwrites what is on this device now
    S.edits = Object.assign(S.edits, cur.edits || {});
    S.arx = Object.assign(S.arx, cur.arx || {});
    S.theme = cur.theme; S.fs = cur.fs;
    rebuildUser(); render(); scheduleSave();
    var r = { fav: S.fav.length - before.fav, words: S.words.length - before.words, edits: Object.keys(S.edits).length - before.edits, nb: S.nb.length - before.nb };
    toast('استُعيد: ' + r.fav + ' مفضلة، ' + r.words + ' كلمة، ' + r.edits + ' تعديل، ' + r.nb + ' ملاحظة');
    return r;
  }
  window.__hdBackup = { restore: backupRestore, snap: snapshotState };

  function settingsModal() {
    var fsBtns = FS.map(function (v, i) {
      return h('button', { class: i === S.fs ? 'on' : '', text: ['صغير', 'عادي', 'كبير', 'كبير جدًا'][i], onclick: function () {
        S.fs = i; applyFs(); scheduleSave(); settingsModal();
      } });
    });
    var box = h('textarea', { class: 'ltr', dir: 'ltr', style: 'min-height:110px', placeholder: 'للاستيراد: الصق هنا JSON أو أسطر بهذا الشكل:\nḥtp | 𓊵𓏏𓊪 | يكون راضيًا | to be content' });
    openModal([
      h('h2', { text: 'الإعدادات' }),
      h('label', { text: 'حجم الخط' }), h('div', { class: 'seg' }, fsBtns),
      h('label', { text: 'المظهر (ألوان التطبيق الأصلي)' }), h('div', { class: 'seg' }, Object.keys(THEMES).map(function (k) {
        return h('button', { class: S.theme === k ? 'on' : '', text: THEMES[k], onclick: function () { S.theme = k; applyTheme(); scheduleSave(); settingsModal(); } });
      })),
      h('div', { class: 'hr' }),
      h('button', { class: 'btn pri', style: 'width:100%', text: '＋ إضافة كلمة', onclick: addWordModal }),
      h('div', { class: 'hr' }),
      h('label', { text: 'نسخة احتياطية كاملة (المفضلة، السجل، كلماتي، التعديلات، الملاحظات، الدراسة)' }),
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', text: '⬇︎ حفظ نسخة احتياطية', onclick: backupDownload }),
        h('button', { class: 'btn', text: '⬆︎ استعادة من ملف', onclick: backupRestorePick })),
      h('button', { class: 'btn', style: 'width:100%;margin-top:6px', text: '🎨 حفظ ملف الرموز الملونة (للنسخة المستقلة)', onclick: exportSvgSigns }),
      h('div', { class: 'note', text: 'الاستعادة تضيف ما في الملف إلى بياناتك الحالية ولا تحذف شيئًا؛ وعند التعارض يبقى تعديلك الحالي.' }),
      h('div', { class: 'note', text: (window.caches ? 'بدون إنترنت: بعد أول فتح تُحفظ الكلمات على هذا الجهاز ويفتح القاموس أسرع.' : 'التخزين على الجهاز غير متاح في هذا المتصفح.') }),
      h('div', { class: 'hr' }),
      h('label', { text: 'نسخ احتياطي / نقل كلماتي وتعديلاتي' }),
      box,
      h('div', { class: 'row' },
        h('button', { class: 'btn', text: 'تصدير (تعبئة المربع)', onclick: function () {
          box.value = JSON.stringify({ words: S.words, edits: S.edits, arx: S.arx, nb: S.nb, nl: S.nl, nd: S.nd }); box.select();
        } }),
        h('button', { class: 'btn', text: 'نسخ المربع', onclick: async function () {
          try { await navigator.clipboard.writeText(box.value); toast('تم النسخ'); } catch (e) { toast('تعذّر النسخ، حدّد النص وانسخه يدويًا'); }
        } }),
        h('button', { class: 'btn pri', text: 'استيراد', onclick: function () {
          if (!box.value.trim()) { toast('المربع فارغ'); return; }
          var r = importText(box.value); toast('أُضيف ' + r.added + ' وعُدّل ' + r.edited);
        } })),
      h('div', { class: 'note', text: storeKind === 'db'
        ? 'الحفظ: مفضلتك وكلماتك محفوظة في حسابك وتظهر على أجهزتك.'
        : 'الحفظ: على هذا الجهاز فقط. صدّر نسخة احتياطية من حين لآخر.' }),
      h('div', { class: 'hr' }),
      h('div', { class: 'note', text: 'مصدر الكلمات: قاعدة بيانات المعجم المصري القديم (AAEW) التابعة لأكاديمية برلين-براندنبورغ للعلوم، نسخة يناير 2018. الترجمة العربية مبنية على الترجمة الإنجليزية وتحتاج إلى مراجعة، ويمكنك تعديل أي ترجمة بنفسك. رخصة هذه البيانات لم يُتحقق منها بعد، فالاستخدام للدراسة الشخصية.' }),
      h('div', { class: 'row' }, h('button', { class: 'btn', text: 'إغلاق', onclick: closeModal }))
    ]);
  }

  /* ---------- wiring ---------- */

  /* ---------- study (flashcards + quiz, spaced repetition) ---------- */
  var STUDY_SRC = 'auto', STUDY_MODE = 'cards';
  var STUDY_MODES = [['cards', 'بطاقات'], ['qm', 'اختر المعنى'], ['qp', 'اختر النطق'], ['qr', 'اختر الرمز'], ['qj', 'صح أم خطأ'], ['qt', 'اكتب النطق'], ['qx', 'مطابقة']];
  function distract(poolList, r, fn, k) {
    var out = [], good = fn(r), tries = 0, src = poolList.length > 12 ? poolList : BROWSE;
    while (out.length < k && tries++ < 200) {
      var c = src[Math.floor(Math.random() * src.length)];
      if (!c || c.i === r.i) continue;
      var v = fn(c); if (!v || v === good || out.some(function (o) { return o.v === v; })) continue;
      out.push({ v: v, r: c });
    }
    return out;
  }
  function normTr(x) { return E.foldLat(String(x || '')).replace(/[\s.\-=]+/g, ''); }
  // «اكتب النطق»: the answer is right when it is the same pronunciation in any of the ways the app writes it —
  // the reading shown (hetep / حَتَپ), the transliteration as in the source (ḥtp) or its plain letters (htp).
  // Arabic: diacritics, hyphens and spaces ignored; پ/ب, چ/ج, گ/ج count as the same letter (not every keyboard has them).
  function arN(x) { return E.foldAr(String(x || '').replace(/پ/g, 'ب').replace(/[چگ]/g, 'ج')).replace(/[\s\-]+/g, ''); }
  function typedOk(v, r) {
    if (/[\u0600-\u06FF]/.test(v)) { var a = arN(v); return !!a && (a === arN(r._pa) || a === arN(r._xa)); }
    var n = normTr(v); if (!n) return false;
    return [r._pl, r.t, r._xs, r._ft].some(function (f) { return f && normTr(f) === n; });
  }
  var DAY = 86400000, STEPS = [0, 1, 3, 7, 14, 30];
  function srsMark(id, good) {
    var e = S.srs[id] || { b: 0, d: 0 };
    e.b = good ? Math.min(e.b + 1, STEPS.length - 1) : 0;
    e.d = Date.now() + STEPS[e.b] * DAY; S.srs[id] = e;
    if (good && e.b >= 3 && S.known.indexOf(id) === -1) S.known.push(id);
    if (!good) S.known = S.known.filter(function (x) { return x !== id; });
    scheduleSave();
  }
  function studyPool() {
    var needP = STUDY_MODE === 'qp' || STUDY_MODE === 'qt';
    var okAll = function (r) { return r && disp(r) && effAr(r) && String(effAr(r)).trim() && !(r._pf && r._pf !== 'ph') && (!needP || r._pl); };
    var src = STUDY_SRC;
    if (src === 'auto') src = S.ok.length >= 10 ? 'ok' : (S.fav.length >= 5 ? 'fav' : 'trusted');
    var list = src === 'ok' ? S.ok.map(function (id) { return BYID.get(id); })
      : src === 'fav' ? S.fav.map(function (id) { return BYID.get(id); })
      : src === 'trusted' ? BROWSE.filter(function (r) { return !TRG[r.i]; })
      : BROWSE;
    return { src: src, list: list.filter(okAll) };
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function shortAr(r) { var t = String(effAr(r) || '').replace(/\s+/g, ' ').trim(); return t.length > 46 ? t.slice(0, 44) + '…' : t; }
  function openStudy() {
    var sheet = $('sheet'), pool = studyPool(), now = Date.now();
    var dueL = [], newL = [];
    pool.list.forEach(function (r) { var e = S.srs[r.i]; if (!e) newL.push(r); else if (e.d <= now) dueL.push(r); });
    var deck = shuffle(dueL).concat(shuffle(newL)).slice(0, 100);
    var idx = 0, flipped = false, total = deck.length, score = 0, picked = null, opts = null;
    var learned = Object.keys(S.srs).filter(function (k) { return S.srs[k].b >= 3; }).length;
    var Q = {};
    function nextQ() { idx++; Q = {}; draw(); }
    function answered(good, r) { if (good) score++; srsMark(r.i, good); Q.done = true; Q.good = good; draw(); }
    function optBtn(label, isRight, isPicked, onPick, extra) {
      var cls = 'qopt' + (Q.done ? (isRight ? ' qok' : (isPicked ? ' qbad' : '')) : '');
      var b = h('button', { class: cls, onclick: function () { if (!Q.done) onPick(); } });
      if (extra) b.append(extra); else b.append(document.createTextNode(label));
      return b;
    }
    function nextBtn() { return h('div', { class: 'row' }, h('button', { class: 'btn pri', text: 'التالي', onclick: nextQ })); }
    function drawQuiz(body, r, hi, head) {
      var m = STUDY_MODE, pl = pool.list;
      var sh = h('div', { class: 'sheethead' }, h('button', { class: 'back', text: 'رجوع ›', onclick: function () { hideSheet(); } }), h('div', { class: 'acts' }));
      var done = function () { sheet.append(head, body); reveal(); };
      // inside Claude the screen is shorter, and the answers could sit under the bottom bar, where a tap lands on the bar:
      // bring the answers (or «التالي» after answering) fully into view above it
      function reveal() {
        setTimeout(function () {
          var t = sheet.querySelector(Q.done ? '.btn.pri' : '.qopts, .qxcols, input.ltr'); if (!t) return;
          var nav = document.getElementById('nav'), navTop = nav ? nav.getBoundingClientRect().top : window.innerHeight;
          var r = t.getBoundingClientRect();
          if (r.bottom > navTop - 8) sheet.scrollTop += Math.min(r.bottom - navTop + 16, Math.max(0, r.top - 70));
        }, 30);
      }
      if (m === 'qm' || m === 'qp') {
        var fn = m === 'qm' ? shortAr : function (x) { return x._pl || ''; };
        if (!Q.opts) { Q.opts = shuffle(distract(pl, r, fn, 3).map(function (d) { return d.v; }).concat([fn(r)])); }
        var q = h('div', { class: 'scard', style: 'cursor:default' }, hi,
          m === 'qm' ? h('div', { class: 'dtr', text: r._pl || '—' }) : h('div', { class: 'shint', text: 'ما نطق هذه الكلمة؟' }),
          m === 'qm' && r._pa ? h('div', { class: 'dtrar', text: r._pa }) : null);
        body.append(q);
        var ob = h('div', { class: 'qopts' });
        Q.opts.forEach(function (o) { ob.append(optBtn(o, o === fn(r), o === Q.pick, function () { Q.pick = o; answered(o === fn(r), r); })); });
        body.append(ob);
        if (Q.done) body.append(nextBtn());
        return done();
      }
      if (m === 'qr') {
        if (!Q.opts) { Q.opts = shuffle(distract(pl, r, function (x) { return disp(x); }, 3).map(function (d) { return d.v; }).concat([disp(r)])); }
        body.append(h('div', { class: 'scard', style: 'cursor:default' }, h('div', { class: 'arbig', text: shortAr(r) }), h('div', { class: 'shint', text: 'أي كتابة هيروغليفية تطابق هذا المعنى؟' })));
        var og = h('div', { class: 'qopts qgrid' });
        Q.opts.forEach(function (o) { og.append(optBtn('', o === disp(r), o === Q.pick, function () { Q.pick = o; answered(o === disp(r), r); }, HIERO_OK ? hieroEl('hi', o, 2.4, 140) : document.createTextNode(o))); });
        body.append(og);
        if (Q.done) body.append(nextBtn());
        return done();
      }
      if (m === 'qj') {
        if (Q.truth === undefined) { Q.truth = Math.random() < 0.5; var d = distract(pl, r, shortAr, 1)[0]; Q.shown = Q.truth || !d ? shortAr(r) : d.v; if (!d) Q.truth = true; }
        body.append(h('div', { class: 'scard', style: 'cursor:default' }, hi, h('div', { class: 'dtr', text: r._pl || '—' }), h('div', { class: 'arbig', text: Q.shown }), h('div', { class: 'shint', text: 'هل هذا المعنى صحيح لهذه الكلمة؟' })));
        var jr = h('div', { class: 'qopts qgrid' });
        [['صح ✓', true], ['خطأ ✗', false]].forEach(function (x) { jr.append(optBtn(x[0], x[1] === Q.truth, Q.pick === x[1], function () { Q.pick = x[1]; answered(x[1] === Q.truth, r); })); });
        body.append(jr);
        if (Q.done) { body.append(h('div', { class: 'note', text: 'المعنى الصحيح: ' + shortAr(r) })); body.append(nextBtn()); }
        return done();
      }
      if (m === 'qt') {
        body.append(h('div', { class: 'scard', style: 'cursor:default' }, hi, h('div', { class: 'arbig', text: shortAr(r) }), h('div', { class: 'shint', text: 'اكتب النطق بالحروف اللاتينية أو العربية' })));
        var inp = h('input', { class: 'ltr', dir: 'ltr', type: 'text', placeholder: 'مثال: hetep أو htp أو حتپ', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false' });
        if (Q.val) inp.value = Q.val;
        var check = function () {
          if (Q.done) return; var v = inp.value.trim(); if (!v) return; Q.val = v;
          var good = typedOk(v, r);
          answered(!!good, r);
        };
        inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') check(); });
        if (Q.done) inp.disabled = true;
        body.append(inp);
        if (!Q.done) body.append(h('div', { class: 'row' },
          h('button', { class: 'btn pri', text: 'تحقّق', onclick: check }),
          h('button', { class: 'btn', text: 'لا أعرف', onclick: function () { Q.val = Q.val || '—'; answered(false, r); } })));
        else { body.append(h('div', { class: Q.good ? 'qres qok' : 'qres qbad', text: (Q.good ? 'صحيح ✓ ' : 'الصواب: ') + (r._pl || '') + (r._pa ? ' — ' + r._pa : '') })); body.append(nextBtn()); }
        sheet.append(head, body); reveal();
        if (!Q.done) setTimeout(function () { try { inp.focus(); } catch (e) { } }, 50);
        return;
      }
      if (m === 'qx') {
        var grp = deck.slice(idx, idx + 4);
        if (!Q.grp) { Q.grp = grp; Q.right = shuffle(grp); Q.sel = null; Q.matched = {}; Q.rm = {}; Q.wrong = {}; Q.firstTry = {}; }
        var rest = Object.keys(Q.matched).length;
        body.append(h('div', { class: 'shint', style: 'text-align:center;margin-bottom:8px', text: 'اضغط الكلمة ثم معناها' }));
        var cols = h('div', { class: 'qxcols' }), L = h('div', { class: 'qxcol' }), R = h('div', { class: 'qxcol' });
        Q.grp.forEach(function (x) {
          L.append(h('button', { class: 'qxb' + (Q.sel === x.i ? ' sel' : '') + (Q.matched[x.i] ? ' qok' : '') + (Q.wrong[x.i] ? ' qbad' : ''), onclick: function () { if (Q.matched[x.i]) return; Q.sel = x.i; Q.wrong = {}; draw(); } },
            HIERO_OK ? hieroEl('hi', disp(x), 3.2, 120) : document.createTextNode(x.g || ''), h('div', { class: 'qxt', text: Q.matched[x.i] ? (x._pl || '') : '' })));
        });
        Q.right.forEach(function (x) {
          R.append(h('button', { class: 'qxb' + (Q.rm[x.i] ? ' qok' : ''), text: shortAr(x), onclick: function () {
            if (Q.rm[x.i] || Q.sel === null) return;
            var selR = BYID.get(Q.sel);
            // same meaning text = same answer, even if it belongs to the other word with that meaning
            if (Q.sel === x.i || (selR && shortAr(selR) === shortAr(x))) { var sid = Q.sel; Q.matched[sid] = 1; Q.rm[x.i] = 1; if (!Q.firstTry['x' + sid]) { score++; srsMark(sid, true); } Q.sel = null; Q.wrong = {}; }
            else { Q.firstTry['x' + Q.sel] = 1; srsMark(Q.sel, false); Q.wrong = {}; Q.wrong[Q.sel] = 1; }
            draw();
          } }));
        });
        cols.append(L, R); body.append(cols);
        if (Object.keys(Q.matched).length === Q.grp.length) body.append(h('div', { class: 'row' }, h('button', { class: 'btn pri', text: 'التالي', onclick: function () { idx += 4; Q = {}; draw(); } })));
        return done();
      }
    }
    function draw() {
      sheet.textContent = '';
      var head = h('div', { class: 'sheethead' },
        h('button', { class: 'back', text: 'رجوع ›', onclick: function () { hideSheet(); } }),
        h('div', { class: 'acts' }));
      var chips = h('div', { class: 'schips' }, [['auto', 'تلقائي'], ['trusted', 'موثوقة'], ['all', 'الكل'], ['fav', '★ المفضلة'], ['ok', '✓ المراجَعة']].map(function (x) {
        return h('button', { class: STUDY_SRC === x[0] ? 'on' : '', text: x[1], onclick: function () { STUDY_SRC = x[0]; openStudy(); } });
      }));
      var modes = h('div', { class: 'schips' }, STUDY_MODES.map(function (x) {
        return h('button', { class: STUDY_MODE === x[0] ? 'on' : '', text: x[1], onclick: function () { STUDY_MODE = x[0]; openStudy(); } });
      }));
      var body = h('div', { class: 'detail' }, chips, modes);
      if (!deck.length || idx >= deck.length) {
        body.append(h('div', { class: 'empty', text: !deck.length ? 'لا توجد بطاقات مستحقة الآن في هذا المصدر 🎉 — جرّب مصدرًا آخر أو عُد لاحقًا للمراجعة.' : 'أنهيت الجلسة 🎉 (' + total + ')' + (STUDY_MODE !== 'cards' ? ' — النتيجة ' + score + '/' + total : '') }));
        body.append(h('div', { class: 'row' },
          h('button', { class: 'btn pri', text: 'جلسة جديدة', onclick: openStudy }),
          h('button', { class: 'btn', text: 'مسح تقدّم المذاكرة', onclick: function () { if (confirm('مسح تقدّم المذاكرة كله؟')) { S.known = []; S.srs = {}; scheduleSave(); openStudy(); } } })));
        sheet.append(head, body); return;
      }
      var r = deck[idx], n = glyphLen(disp(r));
      body.append(h('div', { class: 'sprog', text: (idx + 1) + ' / ' + total + '  ·  مستحقة ' + dueL.length + '  ·  متقَنة ' + learned + (STUDY_MODE !== 'cards' ? '  ·  صحيح ' + score : '') }));
      var hi = HIERO_OK ? hieroEl('bighi', disp(r), (n <= 3 ? 7 : n <= 6 ? 5.4 : n <= 10 ? 4.2 : 3.2)) : h('div', { class: 'bighi', text: r.g || '' });
      if (STUDY_MODE !== 'cards') { drawQuiz(body, r, hi, head); return; }
      var card2 = h('div', { class: 'scard', onclick: function () { flipped = !flipped; draw(); } });
      if (!flipped) {
        card2.append(hi, h('div', { class: 'shint', text: 'اضغط لإظهار النطق والمعنى' }));
      } else {
        card2.append((HIERO_OK ? hieroEl('bighi', disp(r), 3.6) : h('div', { class: 'bighi', text: r.g || '' })),
          h('div', { class: 'dtr', text: r._pl || '—' }), r._pa ? h('div', { class: 'dtrar', text: r._pa }) : null,
          h('div', { class: 'arbig' + (isMT(r) ? ' mtr' : ''), text: effAr(r) }),
          r.e ? h('div', { class: 'latin', style: 'text-align:center;margin-top:6px', text: r.e }) : null,
          TRG[r.i] ? h('div', { class: 'shint', text: 'ترجمة آلية — غير مراجعة' }) : null);
      }
      body.append(card2);
      if (flipped) body.append(h('div', { class: 'row' },
        h('button', { class: 'btn', text: 'لم أعرفها', onclick: function () { srsMark(r.i, false); var c = deck.splice(idx, 1)[0]; deck.push(c); flipped = false; draw(); } }),
        h('button', { class: 'btn pri', text: 'عرفتها ✓', onclick: function () { srsMark(r.i, true); idx++; flipped = false; draw(); } })));
      sheet.append(head, body);
    }
    if (!sheet.classList.contains('study')) STUDY_PREV = sect;
    draw(); sheet.classList.add('open', 'study'); sheet.scrollTop = 0; document.body.style.overflow = 'hidden';
    setNav('study');
  }
  var STUDY_PREV = 'search';
  function studyBack() { setNav(STUDY_PREV || 'search'); if (STUDY_PREV === 'lab' && window.HDLab) window.HDLab.open(); if (STUDY_PREV === 'roots' && window.HDRoots) window.HDRoots.open(); }
  // self-check used by the tests: one word answered in each written form
  window.__typedTest = function () {
    var r = BROWSE.find(function (x) { return x.t === 'ḥtp' && x._pl; }) || BROWSE.find(function (x) { return x._pl && x._pa && /[ḥḫšḏṯ]/.test(x.t || ''); });
    if (!r) return null;
    var out = { word: r.t }; out[r._pl] = typedOk(r._pl, r); out[r.t] = typedOk(r.t, r); out[r._xs] = typedOk(r._xs, r); out[r._pa] = typedOk(r._pa, r);
    out[String(r._xa || '').replace(/پ/g, 'ب')] = typedOk(String(r._xa || '').replace(/پ/g, 'ب'), r); out.wrong_is_rejected = !typedOk('zzzq', r);
    delete out.word; out = Object.assign({ }, out); return out;
  };
  function searchFor(text) {
    LISTPOS = null; tab = 'search'; setNav('search');
    $('q').value = text; query = text; shown = PAGE; $('btnClear').style.display = 'block'; render(); window.scrollTo(0, 0);
  }
  function setTab(t) {
    var LAB = window.HDLab, RT = window.HDRoots;
    if (RT && RT.isOpen() && t !== 'roots') RT.close();
    if (t === 'roots') {
      if (!RT) return;
      if (LAB && LAB.isOpen()) LAB.close();
      if ($('sheet').classList.contains('study')) { $('sheet').classList.remove('study'); }
      if ($('sheet').classList.contains('open')) { LISTPOS = null; closeDetail(); }
      sect = 'roots'; setNav('roots'); RT.open(); return;
    }
    if (t === 'lab') {
      if (!LAB) return;
      if ($('sheet').classList.contains('study')) { $('sheet').classList.remove('study'); }
      if ($('sheet').classList.contains('open')) { LISTPOS = null; closeDetail(); }
      sect = 'lab'; setNav('lab'); LAB.open(); return;
    }
    if (LAB && LAB.isOpen()) LAB.close();
    if (t === 'study') { if (!$('sheet').classList.contains('study')) { LISTPOS = null; if (location.hash) closeDetail(); openStudy(); } return; }
    if ($('sheet').classList.contains('open')) { LISTPOS = null; closeDetail(); }
    LISTPOS = null; tab = t === 'lib' ? libSub : t; shown = PAGE;
    setNav(t);
    if (location.hash) location.hash = '';
    render(); window.scrollTo(0, 0);
  }
  var qTimer;
  function onQuery() {
    query = $('q').value; shown = PAGE;
    if (tab === 'home' && query.trim()) { setTab('search'); }
    $('btnClear').style.display = query ? 'block' : 'none';
    clearTimeout(qTimer); qTimer = setTimeout(render, 120);
  }
  function wire() {
    $('q').addEventListener('input', onQuery);
    $('q').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ev.target.blur(); });
    $('btnClear').addEventListener('click', function () { $('q').value = ''; onQuery(); $('q').focus(); });
    $('btnSettings').addEventListener('click', settingsModal);
    $('modalwrap').addEventListener('click', function (ev) { if (ev.target === $('modalwrap')) closeModal(); });
    Array.prototype.forEach.call($('nav').children, function (b) { b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); }); });
    var keys = $('keys');
    function typeKey(c) {
      var q = $('q'), s = q.selectionStart == null ? q.value.length : q.selectionStart, e = q.selectionEnd == null ? s : q.selectionEnd;
      if (c === '\b') { if (s === e && s > 0) s--; q.value = q.value.slice(0, s) + q.value.slice(e); e = s; }
      else { q.value = q.value.slice(0, s) + c + q.value.slice(e); s += c.length; }
      q.focus(); q.setSelectionRange(s, s); onQuery();
    }
    keys.append(h('button', { class: 'drawkey', text: 'بالرسم', 'aria-label': 'البحث بالرسم', onclick: function () { DR.open = !DR.open; if (!DR.open) DR.seq = []; shown = PAGE; DV++; drawPanel(); render(); } }));
    'أ إ ا ى ب پ ت ث ج چ ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك گ ل م ن ه و ي'.split(' ').forEach(function (c) {
      keys.append(h('button', { text: c, 'aria-label': 'حرف ' + c, onclick: function () { typeKey(c); } }));
    });
    keys.append(h('button', { text: '⌫', 'aria-label': 'حذف', onclick: function () { typeKey('\b'); } }));
    renderFilters(); renderCats();
    window.addEventListener('hashchange', route);
  }

  /* ---------- collapsing header ----------
     Driven by the real scroll offset: collapse = min(scrollY, range). The sticky wrapper keeps the full height in the
     page, so the list never moves; only the visible panel shrinks (title slides up, secondary rows fade, search stays).
     Scrolling back up expands it step by step and it is full again at the top. Focusing the search opens it fully
     (letter keys and filters are needed for typing). One rAF per frame, transform/height/opacity only. */
  var COLLAPSE = true;
  function initCollapse() {
    var wrap = $('hwrap'), top = $('htop'), hin = $('hin'), sb = hin && hin.querySelector('.searchbox');
    if (!wrap || !top || !hin || !sb) return;
    var M = { full: 0, range: 0, slide: 0 }, focus = false, raf = 0, lastC = -1;
    function measure() {
      var cs = getComputedStyle(top), pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
      M.pt = cs.paddingTop; M.pb = cs.paddingBottom;
      M.full = Math.round(pt + hin.offsetHeight + pb);
      // distance of the search box from the top of the panel; measured on screen because Safari makes the
      // panel itself the offsetParent (offsetTop minus the status-bar padding went to 0 on the home-screen app)
      M.slide = Math.max(0, Math.round(sb.getBoundingClientRect().top - hin.getBoundingClientRect().top));
      M.range = Math.max(0, M.full - Math.round(pt + sb.offsetHeight + pb));
      wrap.style.height = M.full + 'px';
      lastC = -1; apply();
    }
    function apply() {
      raf = 0;
      // iPhone home-screen app: the status-bar (safe-area) padding can arrive after the first measure;
      // a stale measure clips the rows at the bottom and, when collapsed, the search box itself
      var cs = getComputedStyle(top);
      if (cs.paddingTop !== M.pt || cs.paddingBottom !== M.pb) { measure(); return; }
      var y = window.scrollY || window.pageYOffset || 0;
      // while searching by drawing the header is already a slim bar: it stays whole instead of folding
      var c = (focus || !COLLAPSE || document.body.classList.contains('drawing')) ? 0 : Math.max(0, Math.min(M.range, y));
      if (c === lastC) return; lastC = c;
      var k = M.range ? c / M.range : 0;
      top.style.height = (M.full - c) + 'px';
      hin.style.transform = k ? 'translate3d(0,' + (-M.slide * k).toFixed(1) + 'px,0)' : '';
      wrap.style.setProperty('--hc', k.toFixed(3));
      wrap.classList.toggle('mini', k > 0.995);
    }
    var fy = 0;
    function onScroll() {
      // after opening for typing, a real scroll through the results lets it collapse again
      if (focus && Math.abs((window.scrollY || 0) - fy) > 40) focus = false;
      apply();   // scroll events already come once per frame (iOS Safari too); applying at once avoids a frame of lag
    }
    function animate() { wrap.classList.add('anim'); lastC = -1; apply(); clearTimeout(animate.t); animate.t = setTimeout(function () { wrap.classList.remove('anim'); }, 260); }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure);
    $('q').addEventListener('focus', function () { focus = true; fy = window.scrollY || 0; animate(); });
    $('q').addEventListener('blur', function () { focus = false; animate(); });
    if (window.ResizeObserver) new ResizeObserver(function () { measure(); }).observe(hin);
    window.addEventListener('orientationchange', function () { setTimeout(measure, 300); });
    window.addEventListener('pageshow', function () { measure(); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { lastC = -1; apply(); });
    [300, 1000, 2500].forEach(function (t) { setTimeout(function () { lastC = -1; apply(); }, t); });
    measure(); wrap.classList.add('ready');
    window.__hdrRefresh = function () { lastC = -1; measure(); };
    window.__hdr = function () { return { full: M.full, range: M.range, height: top.offsetHeight, k: +wrap.style.getPropertyValue('--hc') || 0 }; };
  }

  /* short name of the source layer an entry comes from (same rules as the source panel of the word page) */
  function srcName(r) {
    function nm(x, d) { return (x && x.name) || d; }
    if (r.u) return 'كلمة أضفتها أنت';
    if (r.pn) return nm(PNSRC, 'PNM — Persons and Names of the Middle Kingdom');
    if (r.vga) return nm(VEGASRC, 'VÉgA — Vocabulaire de l\'Égyptien Ancien');
    if (r.dk) return nm(DKSRC, 'Paul Dickson, Dictionary of Middle Egyptian (2006)');
    if (r.vg) return nm(VGSRC, 'Mark Vygus, Middle Egyptian Dictionary (2018)');
    if (r.n === 4) return 'كتاب القاموس الملوّن (PDF)';
    if (r.n === 6 && r.ml) return nm(MLSRC, 'المجموعة المعجمية Vygus/Dickson');
    if (r.n === 6 && r.hf) return nm(HRWSRC, 'ملفات Hierowords');
    if (r.n === 6) return nm(APPSRC, 'تطبيق English Hieroglyph Dictionary 2.0.4');
    if (r.n === 5 && r.sx === 't') return nm(TNSRC, 'قائمة TLA الحالية');
    if (r.n === 5 && r.sx === 'q') return nm(WDSRC, 'TLA Lemmata 2024 — كتابة الكلمة');
    if (r.n === 5 && r.sx === 'o') return nm(ORSRC, 'ORAEC — كتابات TLA');
    if (r.n === 5 && r.sx === 'a') return nm(AEDSPSRC, 'AED — كتابات الكلمات');
    if (r.n === 5) return nm(LEMSRC, 'TLA Lemmata 2024');
    if (r.n === 3) return nm(USRSRC, 'مدخلات المستخدم');
    if (r.n === 2) return nm(EXTSRC, 'قواميس مجمّعة');
    if (r.n === 7) return nm(AAEWSRC, 'AAEW');
    if (r.n === 8) return nm(KKSRC, 'ويكيقاموس المصري القديم');
    if (r.n) return nm(TLASRC, 'طبقة مستقلة');
    return 'TLA / BBAW — قائمة الكلمات الأساسية';
  }
  /* small read-only bridge for lab.js (records are shared, never copied) */
  window.__HD = {
    all: function () { return ALL; }, byId: function (id) { return BYID.get(id); }, h: h, disp: disp, effAr: effAr, isMT: isMT,
    hieroEl: hieroEl, hiero: function () { return HIERO_OK; }, openDetail: openDetail,
    ensureEnc: ensureEnc, jsm: function () { return JSM; },
    srcName: srcName, layoutKey: layoutKey, splitLayouts: splitLayouts, rel: function () { return REL; }, state: function () { return S; }, save: function () { scheduleSave(); }, toast: toast, meanOf: meanOf,
    signEl: function (c, ch, w, hh) { return signEl(c, ch || GCMAP[c] || '', null, w || 60, hh || 48); },
    attGet: attGet, attCounts: function () { return ATTN; }, setAttCounts: function (n) { ATTN = n; }, openRel: openRel,
    ensureSI: ensureSI, si: function () { return SI; },
    E: E, bookSigns: function () { return SIGNS.map(function (o) { return { c: sgv(o, 'c'), p: sgv(o, 'p') }; }); }, glyphOf: function (c) { return GCMAP[c] || NOIMG[c] || ''; },
    ready: function () { return LOADED && !INDEXING; },
    version: function () { return ALL.length + ':' + S.words.length + ':' + Object.keys(S.edits).length + ':' + Object.keys(S.dr || {}).length; }
  };
  loadLocal(); applyFs(); applyTheme(); wire(); initCollapse();
  var fontReady = (document.fonts && document.fonts.load)
    ? Promise.race([document.fonts.load('32px "Noto Sans Egyptian Hieroglyphs"', '\u{13080}'), new Promise(function (ok) { setTimeout(ok, 3500); })]).catch(function () {})
    : Promise.resolve();
  var fontGate = Promise.race([fontReady, new Promise(function (ok) { setTimeout(ok, 700); })]);
  fontReady.then(function () { var ok = detectHiero(); if (ok !== HIERO_OK && !INDEXING) { HIERO_OK = ok; render(); } else if (ok !== HIERO_OK) HIERO_OK = ok; }).catch(function () {});
  Promise.all([loadData(), fontGate, Promise.race([SVGREADY, new Promise(function (ok) { setTimeout(ok, 2500); })])]).then(function () {
    HIERO_OK = detectHiero();
    BROWSE.slice(0, PAGE + 20).forEach(function (r) { if (!r._ix) reindex(r); });
    render(); initCloud();
    return finishIndex().then(function () { route(); return loadLayers(); }).then(function () { if (RPGO) RPGO(); render(); if (location.hash.indexOf('#w-') === 0) route(); });
  }).catch(function (err) {
    $('list').textContent = '';
    $('list').append(h('div', { class: 'empty', text: 'تعذّر تحميل القاموس (' + (err && err.message ? err.message : 'خطأ') + '). تحقق من الاتصال ثم أعد فتح الصفحة.' }));
    $('count').textContent = '';
  });
})();
