/* محلل اللفظ — يدرس النواة الدلالية للّفظ ثم يختبر علاقة العلامات المختارة بها.
   يعمل على بيانات القاموس الموجودة فقط (قائمة TLA/AED الأساسية، روابط الجذور، جمل النصوص، شرح العلامات)،
   ويُحمَّل عند فتحه فقط فلا يبطئ فتح القاموس. لا يغيّر أي بيانات.
   درجات الدليل: موثّق = ينص عليه المصدر؛ مقاس = عدد من البيانات؛ مؤشر = عدد قليل؛ مستنتج/ضعيف = تفسير. */
(function () {
  'use strict';
  var HD = window.__HD; if (!HD) return;
  var h = HD.h, E = HD.E;
  var nf = function (n) { return Number(n).toLocaleString('ar-EG'); };

  /* ---------- النص الصوتي ---------- */
  var CONS = 'ꜣjꜥwbpfmnrhḥḫẖzsšqkgtṯdḏy';
  function norm(t) { return String(t || '').normalize('NFC').toLowerCase().replace(/i̯/g, 'j').replace(/ı̯/g, 'j').replace(/ı/g, 'j').replace(/ꞽ/g, 'j').replace(/ỉ/g, 'j').replace(/i/g, 'j'); }
  function skel(t) { var s = norm(t), o = ''; for (var i = 0; i < s.length; i++) if (CONS.indexOf(s.charAt(i)) >= 0) o += s.charAt(i); return o; }
  /* عناصر الكلمة المركبة: «ḫrp-zẖꜣ.ww» → [ḫrp, zẖꜣ]؛ اللواحق بعد النقطة (.t .w .wt) ليست من اللفظ */
  function elems(t) {
    return String(t || '').replace(/\(.*?\)|\[.*?\]|⸢|⸣|〈|〉/g, ' ').split(/[\s\-=]+/).filter(Boolean)
      .map(function (e) { return skel(e.split('.')[0]); }).filter(Boolean);
  }
  function baseOf(r) { var e = elems(r.t); return e.length ? e[0] : ''; }
  function simpleForm(r, b) { var e = elems(r.t); return e.length === 1 && e[0] === b; }

  /* ---------- كلمات المعاني (ألماني/إنجليزي) ---------- */
  var STOP = (' the a an of to in on for be by with and or as is are was his her its from one who which at into out up kind type sort particle noun verb ' +
    'gen etc lit sth someone something not no it this that these those some any all other also very much more most made make ' +
    'der die das den dem des ein eine einer eines einem einen und oder zu zum zur im in am an auf aus bei mit von vom für über unter ' +
    'nach vor um als wie ist sind war sein seine seiner seinem seinen ihre ihr ihren ihrem ihm ihn sie er es wir ich du man sich nicht ' +
    'auch noch nur so dass daß wenn wird werden wurde haben hat hatte jmdn jmdm etw bez allg o ä u a usw s sp bzw ggf vgl ' +
    'mich mir dich dir uns euch dieser diese dieses jener jede jeder jedes alle alles was wer wo da dann denn doch ja nein ' +
    'he she they we you him them our your their my me us any each been being have had has do does did will would shall should can could may might ' +
    'mein meine meinen meinem meiner dein deine deinen deinem deiner unser unsere unseren euer eure ihrer seines ihres dessen deren denen welche welcher welches ' +
    'jetzt dort hier wieder schon sehr ganz soll sollen will wollen kann können muss müssen darf gibt gab wurden worden wäre hätte etwas jemand jemanden jemandem tun machen thing things one ').split(' ');
  var STOPS = {}; STOP.forEach(function (w) { if (w) STOPS[w] = 1; });
  var PREF = ['herbei', 'heraus', 'herein', 'voran', 'hinab', 'hinauf', 'empor', 'zurück', 'dar', 'be', 'ver', 'er', 'ent', 'zer', 'ge', 'an', 'auf', 'aus', 'ein', 'vor', 'ab', 'zu', 'mit', 'über', 'unter', 'nach', 'um'];
  var SUF = ['ungen', 'ung', 'lichkeit', 'lich', 'keit', 'heit', 'isch', 'ig', 'enden', 'ende', 'end', 'ern', 'en', 'er', 'es', 'em', 'et', 'st', 'e', 'n', 's', 'ings', 'ing', 'ed', 'ly', 'ies', 'ers'];
  function stem(w) {
    w = w.toLowerCase(); if (w.length < 4) return w;
    for (var i = 0; i < SUF.length; i++) { var s = SUF[i]; if (w.length - s.length >= 4 && w.slice(-s.length) === s) { w = w.slice(0, -s.length); break; } }
    return w;
  }
  function core(st) { for (var i = 0; i < PREF.length; i++) { var p = PREF[i]; if (st.length - p.length >= 4 && st.indexOf(p) === 0) return st.slice(p.length); } return st; }
  function words(s) { return (String(s || '').toLowerCase().replace(/ß/g, 'ss').match(/[a-zäöüé]+/g) || []).filter(function (w) { return w.length > 2 && !STOPS[w]; }); }
  var STEMW = {};   // جذع → كلمة أصلية لعرضها (الجذوع نفسها للحساب فقط)
  function stems(s) { var o = {}; words(s).forEach(function (w) { var st = stem(w); o[st] = 1; if (!STEMW[st]) STEMW[st] = w; var c = core(st); if (c !== st) { o[c] = 1; if (!STEMW[c]) STEMW[c] = w; } }); return o; }
  function showW(st) { return STEMW[st] || st; }
  function gloss(r) { return [r.e, r.d].filter(Boolean).join('; '); }
  function arOf(r) { return (HD.effAr(r) || r.a || '').trim(); }
  function hasAny(textStems, set) { for (var k in set) if (textStems[k]) return true; return false; }
  function sentHas(sentWords, st) {   // الكلمة الألمانية المركبة تحتوي الجذع (herbeibringen ⊃ bring)
    for (var i = 0; i < sentWords.length; i++) { var w = sentWords[i]; if (w === st || (st.length >= 4 && w.indexOf(st) >= 0)) return true; }
    return false;
  }
  var LOAN = /loan|lehnwort|fremdwort/i;

  /* ---------- بناء الواجهة ---------- */
  var CSS = '#anwrap{position:fixed;inset:0;z-index:45;background:var(--sand);overflow-y:auto;-webkit-overflow-scrolling:touch;display:none}' +
    '#anwrap.open{display:block}#anwrap .anbody{max-width:760px;margin:0 auto;padding:8px 14px calc(60px + env(safe-area-inset-bottom))}' +
    '.anstep{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:14px 16px;margin-top:12px}' +
    '.anst{display:flex;gap:8px;align-items:baseline;font-weight:700;margin-bottom:6px}.ann{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;border-radius:13px;background:var(--ochre);color:#fff;font-size:.85rem}' +
    '.anq{color:var(--ink-2);font-size:.82rem;margin:-2px 0 8px}' +
    '.angrade{display:inline-block;flex:none;align-self:center;line-height:1.5;font-size:.72rem;font-weight:700;border-radius:8px;padding:1px 7px;margin-inline-start:6px;vertical-align:middle;border:1px solid}' +
    '.g-doc{color:#2e6b2e;border-color:#2e6b2e}.g-meas{color:#1d4f91;border-color:#1d4f91}.g-ind{color:#9a6a00;border-color:#9a6a00}.g-weak{color:#9c3c2c;border-color:#9c3c2c}' +
    '.anrow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 0;border-bottom:1px dashed var(--line)}.anrow:last-child{border-bottom:0}' +
    '.anbar{height:7px;border-radius:4px;background:var(--ochre);opacity:.75;margin-top:3px}' +
    '.ancand{border:1.5px solid var(--line);border-radius:14px;padding:10px 12px;margin:8px 0}.ancand.top{border-color:var(--ochre);background:rgba(228,176,74,.10)}' +
    '.anlbl{font-weight:700;font-size:1.05rem}.anmeta{color:var(--ink-2);font-size:.82rem}' +
    '.anchips{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.anchip{border:1px solid var(--line);border-radius:10px;padding:2px 8px;font-size:.82rem;direction:ltr}' +
    '.ansign{display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-bottom:1px dashed var(--line)}.ansign:last-child{border-bottom:0}' +
    '.ansg{width:62px;flex:none;text-align:center}.ansg img,.ansg svg,.ansg canvas,.ansg span{max-width:56px!important;max-height:56px!important}.ansg>*:first-child{display:flex;justify-content:center;align-items:center;height:58px;overflow:hidden}.ansg .code{font-size:.75rem;color:var(--ink-2);direction:ltr}' +
    '.anverd{font-weight:700;margin-top:4px;font-size:.95rem;line-height:1.55}.anv-ph{color:#1d4f91}.anv-sem{color:#2e6b2e}.anv-det{color:#7b5ea7}.anv-un{color:var(--ink-2)}' +
    '.anlist{display:grid;gap:6px;margin-top:6px}.anmore{margin-top:6px}' +
    '.ansent{border-inline-start:3px solid var(--ochre);padding:4px 10px;margin:8px 0}.ansent .de{direction:ltr;text-align:left;color:var(--ink-2);font-size:.85rem}' +
    '.andeep{border:1.5px solid #2e6b2e;border-radius:18px;padding:12px 14px;margin-top:12px;background:rgba(46,107,46,.05)}.andeep>.dh{font-weight:700;font-size:1.05rem;margin-bottom:4px}.andeep .dm{font-size:.8rem;opacity:.7;margin-bottom:6px}' +
    '.andeep details{border-top:1px solid var(--line);padding:6px 0}.andeep summary{cursor:pointer;font-weight:700;padding:4px 0;list-style:none}.andeep summary::-webkit-details-marker{display:none}.andeep summary:before{content:"▸ ";opacity:.6}.andeep details[open]>summary:before{content:"▾ "}' +
    '.andeep .rd .rh{font-weight:700;font-size:1rem;margin:14px 0 4px;color:#1f4d1f}.andeep .rd .rh:first-child{margin-top:6px}.andeep .rd p{font-size:1rem;line-height:1.9;margin:4px 0}.andeep .rd li{font-size:.97rem;line-height:1.9;margin:6px 0}.andeep .dg{display:inline-block;font-size:.72rem;padding:0 7px;border-radius:9px;background:#e3eedf;color:#2e5e2e;margin-inline-start:4px;vertical-align:middle;white-space:nowrap}' +
    '.andeep .net,.andeep .anpm{margin-top:10px}.andeep .rh2{font-weight:700;color:#1f4d1f;margin:10px 0 2px;font-size:.95rem}.anws{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 2px}.anw{border:1px solid #2e6b2e55;background:#fff;color:#1f4d1f;border-radius:10px;padding:3px 9px;font:600 .82rem var(--ui);cursor:pointer}.anw.dp{background:#e7f1e4;border-color:#2e6b2e}.anw0{font-size:.82rem;opacity:.7;padding:3px 4px}.anwc{font-size:.78rem;color:#8a4b12;align-self:center}.anmap{display:block;width:100%;margin:10px 0 2px;padding:9px 12px;border-radius:12px;border:1px solid #2e6b2e;background:#f3f8f1;color:#1f4d1f;font:700 .9rem var(--ui);cursor:pointer}.anpm{border-top:2px solid #2e6b2e;padding-top:8px}' +
    '.ansib{display:block;width:100%;text-align:right;margin:6px 0 4px;padding:9px 12px;border-radius:12px;border:1px dashed #2e6b2e;background:#f3f8f1;color:#1f4d1f;font:600 .9rem var(--ui);cursor:pointer}' +
    '.anil{display:inline-flex!important;align-items:flex-end;vertical-align:middle;direction:ltr;margin:0 2px}.anil .spr{display:inline-block}' +
    '.andeep details.full{margin-top:10px}.andeep details.full>summary{color:#5b3a12}.anauto{margin-top:12px;border:1px solid var(--line);border-radius:16px;padding:8px 12px}.anauto>summary{cursor:pointer;font-weight:700;padding:4px 0;color:#7a6a55}' +
    '.andeep h3{font-size:.98rem;margin:10px 0 4px}.andeep h4{font-size:.92rem;margin:8px 0 4px}.andeep p,.andeep li{line-height:1.75;font-size:.93rem}.andeep ul,.andeep ol{margin:4px 0;padding-inline-start:20px}.andeep blockquote{margin:6px 0;padding:6px 10px;border-inline-start:3px solid var(--ochre);background:rgba(228,176,74,.08);border-radius:8px}' +
    '.andeep .tw{overflow-x:auto;margin:6px 0}.andeep table{border-collapse:collapse;font-size:.84rem;min-width:100%}.andeep td,.andeep th{border:1px solid var(--line);padding:4px 6px;vertical-align:top}.andeep th{background:rgba(0,0,0,.04)}.andeep code{font-family:inherit;background:rgba(0,0,0,.05);padding:0 3px;border-radius:4px}' +
    '.ancur{border:1.5px solid #2e6b2e;background:rgba(46,107,46,.06)}.ancur h3{margin:0 0 6px;font-size:1rem}.ancur p{margin:6px 0}' +
    '.anwarn{color:#9c3c2c;font-size:.85rem}.anhead{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;background:var(--tab);color:var(--tabfg)}' +
    '.anhead .back{background:var(--chip);border:1px solid var(--chipb);color:var(--tabfg);height:42px;padding:0 16px;border-radius:12px;font-weight:700}' +
    '.anhead .ttl{font-weight:700;font-size:1.05rem;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.anhead .back{white-space:nowrap;flex:none}.anhead .anto{padding:0 12px;font-size:.9rem}.andeep>.dh{cursor:pointer}.anhi{display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-end;gap:.1em}.anhi .spr{display:inline-block}.anhiw{direction:ltr;text-align:center;background:var(--sand);border-radius:12px;padding:10px 8px;margin-top:8px;font-family:var(--hiero)}.anlat{direction:ltr;unicode-bidi:isolate}';
  var wrap = null, body = null, title = null, gob = null;
  function ensureUI() {
    if (wrap) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    wrap = h('div', { id: 'anwrap' });
    var back = h('button', { class: 'back', text: 'رجوع ›', onclick: function () { if (history.state && history.state.an) history.back(); else close(); } });
    title = h('div', { class: 'ttl' });
    gob = h('button', { class: 'back anto', text: 'صفحة الكلمة ›', onclick: function () { if (CURID) openWord(CURID); } });
    body = h('div', { class: 'anbody' });
    wrap.append(h('div', { class: 'anhead' }, back, title, gob), body);
    document.body.appendChild(wrap);
    window.addEventListener('popstate', function (e) { var st = e.state; if (st && st.an && st.id) { stash(); show(st.id, st.k); } else if (wrap.classList.contains('open')) close(); });
  }
  /* التنقل: كل تحليل خطوة في سجل المتصفح {an,id,k}. الصفحة التي نغادرها تُحفظ كما هي (المكان والأقسام المفتوحة) فيعيدها «رجوع» خطوة واحدة */
  var STASH = {}, STK = [], CURID = null, CURK = null;
  function stash() {
    if (!CURK) return;
    var f = document.createDocumentFragment(), top = wrap.scrollTop; while (body.firstChild) f.appendChild(body.firstChild);
    STASH[CURK] = { f: f, top: top, title: title.textContent }; STK.push(CURK); if (STK.length > 25) { var o = STK.shift(); if (STK.indexOf(o) < 0) delete STASH[o]; }
    CURK = CURID = null;
  }
  function close() { stash(); wrap.classList.remove('open'); body.textContent = ''; }
  /* فتح صفحة الكلمة نفسها فوق التحليل؛ و«رجوع» منها يعيد إلى التحليل */
  function openWord(id) {
    var same = location.hash === '#w-' + id;
    if (same) { try { history.pushState(null, '', location.href); } catch (e) {} }
    close(); HD.openRel(id);
  }
  function grade(k) { var t = { doc: 'موثّق', meas: 'مقاس', ind: 'مؤشر', weak: 'ضعيف/تفسير' }[k]; return h('span', { class: 'angrade g-' + k, text: t }); }
  var STEPP = null;
  function step(n, ttl, q) { var s = h('div', { class: 'anstep' }, h('div', { class: 'anst' }, h('span', { class: 'ann', text: nf(n) }), h('span', { text: ttl }))); if (q) s.append(h('div', { class: 'anq', text: q })); (STEPP || body).append(s); return s; }
  function wordBtn(r, extra) {
    return h('button', { class: 'sgword', onclick: function () { openWord(r.i); } },
      h('span', { class: 'sgwt anlat', text: r.t + (extra ? '  ' + extra : '') }), h('span', { class: 'sgwa', text: arOf(r) || r.e || r.d || '' }));
  }
  function wordList(arr, cap, extraFn) {
    var box = h('div', { class: 'anlist' }); cap = cap || 12;
    function fill(all) { box.textContent = ''; arr.slice(0, all ? arr.length : cap).forEach(function (r) { box.append(wordBtn(r, extraFn ? extraFn(r) : '')); });
      if (!all && arr.length > cap) box.append(h('button', { class: 'btn anmore', text: 'عرض الكل (' + nf(arr.length) + ')', onclick: function () { fill(true); } })); }
    fill(false); return box;
  }

  /* ---------- التحليل ---------- */
  function analyze(r0) {
    var ALL = HD.all(), REL = HD.rel(), ATTN = HD.attCounts() || {};
    var b = baseOf(r0);
    var pool = ALL.filter(function (r) { return !r.n && r.t; });          // قائمة TLA/AED الأساسية: أنظف نطق ومعانٍ
    var vars = ALL.filter(function (r) { return r.n === 5 && r.lm && r.g; }); // كتابات أخرى للكلمات من النصوص (مع عدد ورودها)
    var A = { r0: r0, base: b, pool: pool };

    /* ٢. العائلة: جذر TLA (موثّق) + نفس اللفظ مفردًا */
    var roots = new Set(), fam = new Map(), viaRoot = new Set();
    if (REL) {
      (REL.rootsOf.get(r0.i) || []).forEach(function (x) { roots.add(x); });
      if ((REL.kids.get(r0.i) || []).length) roots.add(r0.i);
      if (!roots.size) pool.forEach(function (r) { if (r.y === 'root' && simpleForm(r, b)) roots.add(r.i); });
      roots.forEach(function (rt) { (REL.kids.get(rt) || []).forEach(function (id) { viaRoot.add(id); }); viaRoot.add(rt); });
    }
    viaRoot.forEach(function (id) { var r = HD.byId(id); if (r && !r.n) fam.set(id, r); });
    var same = pool.filter(function (r) { return simpleForm(r, b); });
    var homo = [], semAdd = new Set();
    var st0 = {}; fam.forEach(function (r) { if (!LOAN.test(gloss(r))) { var x = stems(gloss(r)); for (var k in x) st0[k] = 1; } });
    same.forEach(function (r) {
      if (fam.has(r.i)) return;
      if (LOAN.test(gloss(r))) { homo.push({ r: r, why: 'دخيلة حسب المصدر' }); return; }
      if (!viaRoot.size) { fam.set(r.i, r); return; }
      /* ليست في جذر TLA: إن شاركت العائلة كلمات معناها فهي قريبة بالمعنى (تُضم مع تنبيه)، وإلا فمتشابهة صوتيًا */
      if (hasAny(stems(gloss(r)), st0)) { fam.set(r.i, r); semAdd.add(r.i); } else homo.push({ r: r, why: 'ليست في جذر TLA ولا تشارك العائلة معناها' });
    });
    fam.forEach(function (r, id) { if (LOAN.test(gloss(r))) { fam.delete(id); homo.push({ r: r, why: 'دخيلة حسب المصدر' }); } });
    A.roots = Array.from(roots).map(function (id) { return HD.byId(id); }).filter(Boolean);
    A.fam = Array.from(fam.values()).filter(function (r) { return r.y !== 'root' || !(r.e || r.d || '').match(/^\s*\[?\s*$/); });
    A.homo = homo; A.rootDoc = viaRoot.size > 0; A.semAdd = semAdd;

    /* ٣. مجموعات المعنى: معانٍ تتشارك كلمات (ألماني/إنجليزي) تُجمع معًا */
    var items = A.fam.filter(function (r) { return gloss(r).replace(/[\[\]()?\s]/g, '').length > 1; }).map(function (r) { return { r: r, st: stems(gloss(r)), att: ATTN[r.i] || 0 }; });
    var par = items.map(function (_, i) { return i; });
    function find(i) { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }
    for (var i = 0; i < items.length; i++) for (var j = i + 1; j < items.length; j++) { if (hasAny(items[i].st, items[j].st)) par[find(i)] = find(j); }
    var cm = new Map();
    items.forEach(function (it, i) { var k = find(i); if (!cm.has(k)) cm.set(k, []); cm.get(k).push(it); });
    A.clusters = Array.from(cm.values()).map(function (its) {
      var st = {}; its.forEach(function (it) { for (var k in it.st) st[k] = (st[k] || 0) + 1; });
      its.sort(function (x, y) { return (y.att - x.att) || ((x.r.y === 'verb' ? 0 : 1) - (y.r.y === 'verb' ? 0 : 1)); });
      var lab = its.map(function (it) { return arOf(it.r); }).filter(Boolean)[0] || its[0].r.e || its[0].r.d;
      var labs = []; its.forEach(function (it) { var a = String(arOf(it.r) || it.r.e || it.r.d || '').split(/[؛;]/)[0].trim(); if (a && labs.indexOf(a) < 0 && labs.length < 3) labs.push(a); });
      return { items: its, stems: st, label: labs.join(' / ') || String(lab).split(/[؛;]/)[0].trim(), verb: its.some(function (it) { return it.r.y === 'verb'; }), att: its.reduce(function (s, it) { return s + it.att; }, 0), ctx: 0 };
    });

    /* ٤. اللفظ داخل الكلمات الأخرى (بحدود العناصر فقط) */
    var pos = { start: [], mid: [], end: [], pref: [], cross: [] };
    if (b.length >= 2) pool.forEach(function (r) {
      if (simpleForm(r, b)) return;
      var e = elems(r.t); if (!e.length) return;
      var k = -1; for (var q = 0; q < e.length; q++) if (e[q] === b) { k = q; break; }
      if (k === 0) pos.start.push(r); else if (k > 0 && k === e.length - 1) pos.end.push(r); else if (k > 0) pos.mid.push(r);
      else if (b.length >= 3 && e.some(function (x) { return x === 's' + b || x === 'm' + b || x === 'n' + b; })) pos.pref.push(r);
      else if (b.length >= 3 && skel(r.t).indexOf(b) >= 0) pos.cross.push(r);
    });
    var famSt = {}; A.clusters.forEach(function (c) { for (var k in c.stems) famSt[k] = 1; });
    function inFam(r) { return hasAny(stems(gloss(r)), famSt); }
    A.pos = pos; A.inFam = inFam;
    return A;
  }

  /* ٦. الشواهد: عيّنة من جمل كلمات العائلة (تُحمَّل عند الحاجة) */
  function loadContexts(A) {
    var ATTN = HD.attCounts() || {};
    var lems = A.fam.filter(function (r) { return ATTN[r.i]; }).sort(function (x, y) { return ATTN[y.i] - ATTN[x.i]; }).slice(0, 12);
    if (!lems.length) return Promise.resolve({ total: 0, sample: [], lems: [] });
    var total = lems.reduce(function (s, r) { return s + ATTN[r.i]; }, 0);
    return Promise.all(lems.map(function (r) { return HD.attGet('att/i/' + ('0' + (parseInt(r.i, 10) % 64)).slice(-2) + '.json').then(function (ix) { return { r: r, list: (ix && ix[r.i]) || [] }; }); }))
      .then(function (L) {
        // عيّنة بحد أقصى ٢٤ ملف جمل و٤٠٠ جملة: الملفات التي فيها أكثر جمل أولًا
        var byF = new Map();
        L.forEach(function (o) { o.list.forEach(function (x) { var f = Math.floor(x[0] / 800); if (!byF.has(f)) byF.set(f, []); byF.get(f).push({ r: o.r, s: x[0], p: x[1] }); }); });
        var files = Array.from(byF.keys()).sort(function (a, c) { return byF.get(c).length - byF.get(a).length; });
        var pick = [], used = [];
        for (var i = 0; i < files.length && used.length < 24 && pick.length < 400; i++) { used.push(files[i]); pick = pick.concat(byF.get(files[i])); }
        return Promise.all(used.map(function (f) { return HD.attGet('att/t/' + ('00' + f).slice(-3) + '.json').then(function (rows) { return [f, rows]; }); })).then(function (fr) {
          var M = new Map(fr); var sample = [];
          pick.slice(0, 400).forEach(function (x) { var rows = M.get(Math.floor(x.s / 800)); var row = rows && rows[x.s % 800]; if (row && row[2]) sample.push({ r: x.r, row: row, p: x.p }); });
          var bg = []; fr.forEach(function (x) { var rows = x[1] || []; for (var j = 0; j < rows.length; j += 3) if (rows[j] && rows[j][2]) bg.push(rows[j][2]); });
          return { total: total, sample: sample, lems: lems, bg: bg };
        });
      });
  }

  function verdictSigns(A) {
    /* ٨. العلامات: لكل علامة — في كم كلمة من كل مجموعة معنى تظهر، وفي المتشابهات صوتيًا، وفي الكتابات الأخرى */
    var groups = A.clusters.map(function (c, i) { return { name: c.label, rs: c.items.map(function (it) { return it.r; }).filter(function (r) { return r.g; }) }; });
    var homoR = A.homo.map(function (x) { return x.r; }).filter(function (r) { return r.g; });
    var famIds = new Set(A.fam.map(function (r) { return r.i; }));
    var spell = []; HD.all().forEach(function (r) { if (r.n === 5 && r.lm && famIds.has(String(r.lm)) && r.g) spell.push(r); });
    function codes(r) { return String(r.g || '').split(/[-:*&\s()]+/).filter(Boolean).map(function (c) { return c.replace(/^AA(?=\d)/, 'Aa'); }); }   // مصادر تكتب AA1 وأخرى Aa1
    var famR = A.fam.filter(function (r) { return r.g; });
    var stat = new Map();
    function add(c, key, last) { if (!stat.has(c)) stat.set(c, { fam: 0, last: 0, homo: 0, grp: groups.map(function () { return 0; }), sp: 0 }); var s = stat.get(c); if (key === 'fam') { s.fam++; if (last) s.last++; } else if (key === 'homo') s.homo++; else if (key === 'sp') s.sp++; return s; }
    famR.forEach(function (r) { var cs = codes(r), seen = {}; cs.forEach(function (c, ix) { if (seen[c]) return; seen[c] = 1; add(c, 'fam', ix === cs.length - 1 && cs.length > 1); }); });
    groups.forEach(function (g, gi) { g.rs.forEach(function (r) { var seen = {}; codes(r).forEach(function (c) { if (seen[c]) return; seen[c] = 1; if (stat.has(c)) stat.get(c).grp[gi]++; }); }); });
    homoR.forEach(function (r) { var seen = {}; codes(r).forEach(function (c) { if (seen[c]) return; seen[c] = 1; add(c, 'homo'); }); });
    spell.forEach(function (r) { var seen = {}; codes(r).forEach(function (c) { if (seen[c]) return; seen[c] = 1; if (stat.has(c)) stat.get(c).sp++; }); });
    return { stat: stat, famN: famR.length, homoN: homoR.length, groups: groups, spellN: spell.length, codes: codes };
  }

  /* ---------- العرض ---------- */
  /* شرح المشترك داخل مجموعة معنى: الأفعال كلها + أدوار الأسماء المشتقة + الفكرة المتكررة */
  var ROLE = [
    ['أداة أو شيء يُستعمل فيه', /\b(scepter|sceptre|staff|stick|rod|tool|instrument|implement|vessel|jar|rope|cord|chisel|knife|net|mallet|hammer|zepter|stab|gefäß|werkzeug|seil|messer)\b/i],
    ['ناتجه أو ما يُقدَّم', /\b(offering|offerings|tax|taxes|dues|levy|tribute|product|produce|yield|gift|gifts|revenue|abgabe|abgaben|steuer|steuern|opfer|gabe|ertrag)\b/i],
    ['من يقوم بالفعل أو يقع عليه', /\b(one who|he who|those who|ruler|chief|leader|director|overseer|master|lord|servant|priest|guardian|keeper|follower|retainer|teacher|pupil|scribe|maker|builder|bearer|worker|workers|singer|petitioner|traveller|traveler|messenger|envoy|warrior|fighter|embalmer|inspector|agent|protector|rescuer|potter|sculptor|subjects|herrscher|leiter|vorsteher|diener|priester|wächter|gefolgsmann|kämpfer)\b/i],
    ['مكانه', /\b(place|house|chamber|room|hall|shrine|seat|stall|ort|haus|platz|stätte)\b/i],
    ['حالته أو معناه المجرد', /\b[a-z]{3,}(ness|ity|ship|hood|ment)\b|\b(strength|power|fear|joy|life|death|health|truth|beauty)\b|\b[a-zäöü]{3,}(ung|heit|keit|schaft)\b/i]
  ];
  var NOUNY = { substantive: 1, epitheton_title: 1, root: 0, undefined: 1 };
  function roleOf(r) { if (!NOUNY[r.y]) return -1; var g = gloss(r); for (var i = 0; i < ROLE.length; i++) if (ROLE[i][1].test(g)) return i; return -1; }
  function arShort(r) { return String(arOf(r) || r.e || r.d || '').split(/[؛;]/)[0].trim(); }
  function explainCluster(c, g7, C, title) {
    var box = h('div', { class: 'ancand top' }, h('div', { class: 'anlbl' }, document.createTextNode(title), grade(g7)));
    var verbs = [], roles = ROLE.map(function () { return []; }), other = [];
    c.items.forEach(function (it) {
      var a = arShort(it.r); if (!a) return;
      if (it.r.y === 'verb') { if (verbs.indexOf(a) < 0) verbs.push(a); return; }
      var k = roleOf(it.r), L = k >= 0 ? roles[k] : other; if (L.indexOf(a) < 0) L.push(a);
    });
    /* الفكرة المتكررة: كلمات معنى تشترك فيها كلمتان أو أكثر من المجموعة */
    var shared = Object.keys(c.stems).filter(function (k) { return c.stems[k] >= 2; }).sort(function (x, y) { return c.stems[y] - c.stems[x]; });
    var seenW = {}, idea = [];
    shared.forEach(function (k) {
      var w = showW(k); if (seenW[w] || idea.length >= 3) return; seenW[w] = 1;
      var ex = c.items.filter(function (it) { return stems(gloss(it.r))[k]; });
      var ar = ex.map(function (it) { return arShort(it.r); }).filter(Boolean)[0] || '';
      if (ar && seenW['ar:' + ar]) { seenW['ar:' + ar].n = Math.max(seenW['ar:' + ar].n, ex.length); return; }
      var o = { w: w, n: ex.length, ar: ar }; idea.push(o); if (ar) seenW['ar:' + ar] = o;
    });
    var parts = [];
    if (verbs.length) parts.push((verbs.length > 1 ? (c.fam ? 'أفعال العائلة (' + nf(verbs.length) + '): ' : 'أفعال المجموعة (' + nf(verbs.length) + '): ') : (c.fam ? 'فعل العائلة: ' : 'فعل المجموعة: ')) + verbs.slice(0, 8).join('، ') + (verbs.length > 8 ? '…' : '') + '.');
    if (idea.length) { var N = c.items.length, strong = idea[0].n >= Math.max(2, N * 0.5); parts.push('ما يتكرر بينها: ' + idea.map(function (x) { return 'فكرة «' + (x.ar || x.w) + '» (' + x.w + ') في ' + nf(x.n) + ' من ' + nf(N) + ' كلمة'; }).join('، ') + (strong ? ' — فالمشترك هو هذا المعنى، وكل كلمة تطبّقه على مجال مختلف.' : ' — تكرار جزئي لا يغطي العائلة كلها، فلا يكفي وحده لتسمية النواة.')); }
    var rl = []; roles.forEach(function (L, i) { if (L.length) rl.push(ROLE[i][0] + ': ' + L.slice(0, 4).join('، ')); });
    if (rl.length) parts.push('والأسماء المشتقة تسمّي أطراف هذا الفعل — ' + rl.join('؛ ') + '.');
    if (other.length) parts.push('كلمات أخرى في المجموعة: ' + other.slice(0, 5).join('، ') + '.');
    if (c.fam && !idea.length && verbs.length > 1) parts.splice(1, 0, 'هذه الأفعال لا تشترك في كلمة معنى واحدة في المعاجم؛ فالمشترك بينها يُستنتج من الأطراف التي تسمّيها الأسماء المشتقة أدناه، لا من تطابق لفظي.');
    parts.forEach(function (t) { box.append(h('p', { text: t })); });
    if (c.fam) { box.append(h('div', { class: 'anmeta', text: 'تضم ' + nf(c.items.length) + ' كلمة موزعة على ' + nf(c.fam) + ' مجموعات معنى.' })); return box; }
    box.append(h('div', { class: 'anmeta', text: C.sample.length ? ('تدعمها الجمل: ' + nf(c.ctx) + ' من ' + nf(C.sample.length) + ' جملة في العيّنة، وتضم ' + nf(c.items.length) + ' كلمة.') : ('تضم ' + nf(c.items.length) + ' كلمة في القاموس؛ لا شواهد لتأكيدها.') }));
    return box;
  }

  /* التحليل المتعمق الحالي (deep.json ← analysis/records/<uid>/current.md) */
  var DEEPD = null;
  function deep(r) {
    if (!DEEPD) DEEPD = fetch('deep.json?v=' + (window.__BUILD || '')).then(function (x) { return x.ok ? x.json() : null; }).catch(function () { return null; });
    return DEEPD.then(function (d) {
      var u = d && d.map && d.map[r.i]; if (!u) return null;
      var D = d.units[u]; D.uid = u; D.ALL = d;
      D.sibs = Object.keys(d.units).filter(function (k) { return k !== u && d.units[k].t.replace(/\s.*$/, '') === D.t.replace(/\s.*$/, ''); }).map(function (k) { return d.units[k]; });
      return D;
    });
  }
  function glyphText(el, p) {
    p.split(/([\u{13000}-\u{1345F}]+)/u).forEach(function (q, k) {
      if (!q) return;
      if (k % 2 && HD.hiero && HD.hiero()) { var e = HD.hieroEl('anil', q, 1.25); el.append(e); }
      else el.append(document.createTextNode(q));
    });
    return el;
  }
  function mdInline(el, t) {
    String(t).split(/(\*\*[^*]+\*\*|`[^`]+`|\{\{[^}]+\}\})/).forEach(function (p) {
      if (!p) return;
      if (/^\{\{.*\}\}$/.test(p)) { el.append(h('span', { class: 'dg', text: p.slice(2, -2) })); return; }
      if (/^\*\*.*\*\*$/.test(p)) el.append(glyphText(h('b', {}), p.slice(2, -2)));   // الرموز داخل الخط العريض تُرسم أيضًا
      else if (/^`.*`$/.test(p)) el.append(h('code', { text: p.slice(1, -1) }));
      else glyphText(el, p);
    });
    return el;
  }
  function mdRender(md, flat) {
    var root = h('div'), lines = String(md).split('\n'), i = 0, cur = root;
    if (!flat) { cur = h('details'); cur.append(h('summary', { text: 'بطاقة التحليل ودرجات الدليل' })); root.append(cur); }
    function cells(l) { return l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(function (c) { return c.trim(); }); }
    while (i < lines.length) {
      var l = lines[i];
      if (/^# /.test(l) || /^---\s*$/.test(l) || !l.trim()) { i++; continue; }
      var m = /^## (.*)/.exec(l);
      if (m) { if (flat) { root.append(mdInline(h('div', { class: 'rh' }), m[1])); cur = root; i++; continue; } var d = h('details'); d.append(mdInline(h('summary'), m[1])); root.append(d); cur = d; i++; continue; }
      if ((m = /^(###+) (.*)/.exec(l))) { cur.append(mdInline(h(m[1].length === 3 ? 'h3' : 'h4'), m[2])); i++; continue; }
      if (/^\s*\|/.test(l)) {
        var rows = []; while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(lines[i]); i++; }
        var tb = h('table'), hd = cells(rows[0]); var tr = h('tr'); hd.forEach(function (c) { tr.append(mdInline(h('th'), c)); }); tb.append(tr);
        rows.slice(1).forEach(function (rw) { if (/^\s*\|[\s\-:|]+\|\s*$/.test(rw)) return; var tr2 = h('tr'); cells(rw).forEach(function (c) { tr2.append(mdInline(h('td'), c)); }); tb.append(tr2); });
        cur.append(h('div', { class: 'tw' }, tb)); continue;
      }
      if (/^> /.test(l)) { var bq = h('blockquote'); while (i < lines.length && /^> /.test(lines[i])) { mdInline(bq, lines[i].slice(2) + ' '); i++; } cur.append(bq); continue; }
      if (/^\s*(- |\d+\. )/.test(l)) {
        var stack = [], base = null;
        while (i < lines.length && /^\s*(- |\d+\. )/.test(lines[i])) {
          var ln = lines[i], ind = ln.match(/^\s*/)[0].length, ord = /^\s*\d+\. /.test(ln), txt = ln.replace(/^\s*(- |\d+\. )/, '');
          if (/^\{\{[^}]+\}\}\s*$/.test(txt) && stack.length) { var tgt = stack[stack.length - 1].ind < ind ? stack[stack.length - 1].el.lastChild : (stack.length > 1 ? stack[stack.length - 2].el.lastChild : null); if (tgt) { tgt.insertBefore(mdInline(h('span'), ' ' + txt), Array.prototype.find.call(tgt.childNodes, function (n) { return n.tagName === 'UL' || n.tagName === 'OL'; }) || null); i++; continue; } }
          while (stack.length && stack[stack.length - 1].ind > ind) stack.pop();
          if (!stack.length || stack[stack.length - 1].ind < ind) { var lst = h(ord ? 'ol' : 'ul'); if (stack.length) { var lastLi = stack[stack.length - 1].el.lastChild; (lastLi || stack[stack.length - 1].el).append(lst); } else { base = lst; } stack.push({ ind: ind, el: lst }); }
          stack[stack.length - 1].el.append(mdInline(h('li'), txt)); i++;
        }
        cur.append(base); continue;
      }
      var para = []; while (i < lines.length && lines[i].trim() && !/^(#|>|\s*\||\s*- |\s*\d+\. |---)/.test(lines[i])) { para.push(lines[i]); i++; }
      cur.append(mdInline(h('p'), para.join(' ')));
    }
    return root;
  }

  /* الكلمة التي يفتحها الرابط: الأكثر شواهد بين كلمات الوحدة التي لفظها هو لفظ الرابط نفسه (لا مشتق منها) */
  function mainOf(d, x) {
    var u = d.units[x], w = u || d.words[x], m = HD.byId(w.main), n = HD.attCounts() || {}, best = null;
    if (!u || (m && m.t === u.t)) return w.main;
    Object.keys(d.map).forEach(function (i) { var r = d.map[i] === x && i !== x.slice(1) && HD.byId(i); if (r && r.t === u.t && (!best || (n[i] || 0) > (n[best] || 0))) best = i; });
    return best || w.main;
  }
  function wbtn(d, x, label) {
    var w = d.words[x] || { t: x }; var u = d.units[x];
    var t = w.t + (u && u.mean ? ' «' + u.mean + '»' : '');
    if (!w.main) return h('span', { class: 'anw0', text: t });
    return h('button', { class: 'anw' + (u ? ' dp' : ''), title: u ? 'له تحليل متعمق' : '', onclick: function () { window.__HDAN.open(mainOf(d, x)); } }, mdInline(h('span'), (label || '') + t));
  }
  function patItem(d, pt, self) {
    var li = h('li'); mdInline(li, '**' + pt.text + '** {{' + pt.g + '}}');
    var ws = h('div', { class: 'anws' });
    pt.u.forEach(function (x) { if (x !== self) ws.append(wbtn(d, x)); });
    if (pt.c.length) { ws.append(h('span', { class: 'anwc', text: 'استثناء:' })); pt.c.forEach(function (x) { if (x !== self) ws.append(wbtn(d, x)); }); }
    if (ws.childNodes.length) li.append(ws);
    return li;
  }
  function netBlock(D) {
    var d = D.ALL, box = h('details', { class: 'net' });
    box.append(h('summary', { text: 'الأنماط والروابط بالكلمات الأخرى' }));
    if (D.net.l.length) {
      box.append(h('div', { class: 'rh2', text: 'روابط هذه الكلمة' }));
      var ul = h('ul'), seen = {};
      D.net.l.forEach(function (l) { var li = h('li'); li.append(wbtn(d, l.o)); mdInline(li, ' ' + l.n + ' {{' + l.g + '}}'); ul.append(li); });
      box.append(ul);
    }
    if (D.net.p.length) {
      box.append(h('div', { class: 'rh2', text: 'أنماط تشارك فيها (ومعها كلماتها)' }));
      var ul2 = h('ul');
      d.patterns.forEach(function (pt) { if (D.net.p.indexOf(pt.id) >= 0) ul2.append(patItem(d, pt, D.uid)); });
      box.append(ul2);
    }
    box.append(h('button', { class: 'anmap', text: 'خريطة كل الأنماط ›', onclick: function () { patMap(d, box); } }));
    return box;
  }
  function patMap(d, after) {
    var old = after.parentNode.querySelector('.anpm'); if (old) { old.remove(); return; }
    var m = h('div', { class: 'anpm' });
    m.append(h('div', { class: 'dh', text: 'خريطة الأنماط (' + d.patterns.length + ' نمطًا من ' + Object.keys(d.units).length + ' كلمة مدروسة)' }));
    (d.groups.length ? d.groups : ['']).concat(['']).forEach(function (g, gi, arr) {
      var ps = d.patterns.filter(function (pt) { return (pt.group || '') === g; }); if (!ps.length || arr.indexOf(g) !== gi) return;
      m.append(h('div', { class: 'rh2', text: g || 'أخرى' }));
      var ul = h('ul'); ps.forEach(function (pt) { ul.append(patItem(d, pt, null)); }); m.append(ul);
    });
    after.after(m); m.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function deepBlock(D) {
    var b = h('div', { class: 'andeep' }, mdInline(h('div', { class: 'dh', onclick: function () { if (CURID) openWord(CURID); } }), '📜 ' + D.t + ' ' + (D.h || '') + (D.mean ? ' — «' + D.mean + '»' : '')));
    (D.sibs || []).forEach(function (o) {
      b.append(h('button', { class: 'ansib', onclick: function () { window.__HDAN.open(mainOf(D.ALL, Object.keys(D.ALL.units).filter(function (k) { return D.ALL.units[k] === o; })[0])); } },
        mdInline(h('span'), 'كلمة أخرى تُنطق وتُكتب مثلها: ' + o.t + ' «' + o.mean + '» — لها تحليلها الخاص ›')));
    });
    if (D.reader) b.append(h('div', { class: 'rd' }, mdRender(D.reader, true)));
    if (D.md && D.md.trim()) { var full = h('details', { class: 'full' }); full.append(h('summary', { text: 'الأدلة والتفاصيل الكاملة' }), mdRender(D.md)); b.append(full); }
    if (D.net && D.ALL && (D.net.p.length || D.net.l.length)) b.append(netBlock(D));
    if (D.updated) b.append(h('div', { class: 'dm', text: 'آخر تحديث ' + D.updated }));
    return b;
  }

  function render(r0, CUR, DEEP) {
    var A = analyze(r0);
    body.textContent = '';
    title.textContent = 'تحليل اللفظ: ' + (A.base || r0.t);
    STEPP = null;
    if (DEEP) { body.append(deepBlock(DEEP)); CUR = null; var aw = h('details', { class: 'anauto' }); aw.append(h('summary', { text: 'التحليل الآلي (بيانات خام)' })); body.append(aw); STEPP = aw; }
    (STEPP || body).append(h('div', { class: 'note', text: 'المحلل يبدأ من اللفظ، يجمع معانيه وشواهده، يقترح النواة الدلالية المشتركة، ثم يختبر هل العلامات المختارة مرتبطة بالمعنى أم بالصوت فقط. كل نتيجة معها درجة دليلها، والأرقام من بيانات القاموس نفسها (قائمة TLA/AED الأساسية).' }));
    if (!A.base) { body.append(h('div', { class: 'anwarn', text: 'لا يوجد لهذه الكلمة نطق صوتي (ترانسليتريشن) يمكن تحليله.' })); return; }

    /* ١ */
    var s1 = step(1, 'اللفظ نفسه', 'نقطة البداية: الحروف الصوتية للّفظ وكتابته الهيروغليفية.');
    var gl = HD.disp(r0);
    s1.append(h('div', { class: 'anrow' }, h('span', { text: 'الكلمة المختارة' }), h('b', { class: 'anlat', text: r0.t })));
    s1.append(h('div', { class: 'anrow' }, h('span', { text: 'اللفظ المدروس (الحروف الساكنة)' }), h('b', { class: 'anlat', text: A.base })));
    if (gl && HD.hiero()) s1.append(h('div', { class: 'anhiw' }, HD.hieroEl('anhi', gl, 2.1, 300, r0.mdc)));
    if (r0.g) s1.append(h('div', { class: 'anrow' }, h('span', { text: 'رموز العلامات' }), h('b', { class: 'anlat', text: r0.g })));
    if (A.base.length < 3) s1.append(h('div', { class: 'anwarn', text: 'لفظ من أقل من ثلاثة حروف: يتكرر صدفةً في كلمات كثيرة، فنتائج المرحلة ٤ أضعف.' }));
    if (elems(r0.t).length > 1) s1.append(h('div', { class: 'note', text: 'الكلمة المختارة مركّبة؛ يُدرس عنصرها الأول «' + A.base + '».' }));

    /* ٢ */
    var s2 = step(2, 'كل معاني اللفظ', 'كل الكلمات التي هي هذا اللفظ نفسه في القاموس، مع ما يربطها.');
    if (A.rootDoc) s2.append(h('div', { class: 'note' }, document.createTextNode('هذه الكلمات يجمعها جذر واحد في قاعدة TLA'), grade('doc'), document.createTextNode(A.roots.length ? ' — الجذر: ' + A.roots.map(function (x) { return x.t; }).join('، ') : '')));
    else s2.append(h('div', { class: 'note' }, document.createTextNode('لا يوجد جذر مسجّل في TLA لهذا اللفظ؛ جُمعت الكلمات المكتوبة بنفس اللفظ فقط، وقد يكون بينها كلمات متجانسة صوتيًا وليست قرابة.'), grade('weak')));
    s2.append(wordList(A.fam.slice().sort(function (x, y) { return ((HD.attCounts() || {})[y.i] || 0) - ((HD.attCounts() || {})[x.i] || 0); }), 14, function (r) { var n = (HD.attCounts() || {})[r.i]; return (r.y === 'verb' ? 'فعل' : '') + (n ? ' · ' + nf(n) + ' جملة' : '') + (A.semAdd.has(r.i) ? ' · قريبة بالمعنى، ليست في جذر TLA' : ''); }));
    if (A.homo.length) { s2.append(h('div', { class: 'lab', text: 'نفس الحروف لكن خارج العائلة (' + nf(A.homo.length) + ')' })); s2.append(wordList(A.homo.map(function (x) { return x.r; }), 8, function (r) { var x = A.homo.find(function (y) { return y.r === r; }); return x ? '(' + x.why + ')' : ''; })); }

    /* ٣ */
    var s3 = step(3, 'مجموعات المعنى (مرشحات النواة)', 'المعاني التي تتشارك كلمات في ترجمات القاموس (الألمانية والإنجليزية) تُجمع آليًا في مجموعة؛ كل مجموعة مرشحة لأن تكون النواة أو فرعًا منها.');
    var s3box = h('div'); s3.append(s3box);

    /* ٤ */
    var P = A.pos;
    var s4 = step(4, 'اللفظ داخل كلمات أخرى', 'يُبحث عن اللفظ كعنصر كامل داخل الكلمات المركبة فقط (بحدود الكلمات)، لتجنّب التشابه الصوتي العابر.');
    [['start', 'في بداية الكلمة (غالبًا الفاعل أو صاحب الوظيفة)'], ['mid', 'في وسط الكلمة'], ['end', 'في نهاية الكلمة (غالبًا ما يقع عليه الفعل أو مجاله)'], ['pref', 'بسابقة s- أو m- أو n- (مشتقات محتملة)']].forEach(function (p) {
      var arr = P[p[0]]; if (!arr.length) return;
      var inF = arr.filter(A.inFam).length;
      s4.append(h('div', { class: 'lab', text: p[1] + ': ' + nf(arr.length) }));
      s4.append(h('div', { class: 'anmeta', text: nf(inF) + ' منها معناها من عائلة معاني اللفظ (تتشارك كلمات مع معانيه)' }));
      s4.append(wordList(arr, 8));
    });
    if (P.cross.length) s4.append(h('div', { class: 'note', text: 'استُبعدت ' + nf(P.cross.length) + ' كلمة تحتوي نفس الحروف لكن عبر حدود الكلمات (مثل آخر كلمة وأول التي بعدها) — تشابه صوتي لا قيمة له.' }));
    if (!P.start.length && !P.mid.length && !P.end.length) s4.append(h('div', { class: 'note', text: 'لا يظهر اللفظ كعنصر في كلمات مركبة في القائمة الأساسية.' }));

    /* ٥ */
    var s5 = step(5, 'مقارنة المعاني', 'هل تتكرر في الكلمات المركبة نفس العلاقة الدلالية؟');
    var allP = P.start.concat(P.mid, P.end);
    if (allP.length) {
      var inF5 = allP.filter(A.inFam).length;
      s5.append(h('div', { class: 'anrow' }, h('span', { text: 'كلمات مركبة فيها اللفظ' }), h('b', { text: nf(allP.length) })));
      s5.append(h('div', { class: 'anrow' }, h('span', {}, document.createTextNode('معناها من نفس العائلة'), grade(allP.length >= 20 ? 'meas' : 'ind')), h('b', { text: nf(inF5) + ' (' + Math.round(100 * inF5 / allP.length) + '٪)' })));
      var heads = {}; P.start.forEach(function (r) { var m = String(r.e || r.d || '').toLowerCase().match(/^([a-zäöü\-]+(?:\s+of)?)/); if (m) heads[m[1]] = (heads[m[1]] || 0) + 1; });
      var hk = Object.keys(heads).sort(function (x, y) { return heads[y] - heads[x]; }).filter(function (k) { return heads[k] >= 3; }).slice(0, 6);
      if (hk.length) { s5.append(h('div', { class: 'lab', text: 'أنماط متكررة في الكلمات التي تبدأ باللفظ' })); s5.append(h('div', { class: 'anchips' }, hk.map(function (k) { return h('span', { class: 'anchip', text: k + ' ×' + heads[k] }); }))); }
    } else s5.append(h('div', { class: 'note', text: 'لا توجد كلمات مركبة كافية للمقارنة.' }));

    /* ٦ + ٧ تعتمدان على الشواهد */
    var s6 = step(6, 'الشواهد الفعلية', 'كيف ترجم الباحثون اللفظ في جمل النصوص؟ هذا يصحّح ترتيب المعاني.');
    var s6box = h('div', { class: 'note', text: 'جاري تحميل الجمل…' }); s6.append(s6box);
    var s7 = step(7, 'النواة الدلالية المقترحة', 'أكثر تصور مشترك تدعمه المعاني والشواهد، وكيف تتفرع منه المعاني الأخرى، مع البدائل.');
    var s7box = h('div'); s7.append(s7box);
    var s8 = step(8, 'اختبار العلامات المختارة', 'هل كل علامة تتبع الصوت (تظهر في كل كلمات اللفظ) أم تتبع المعنى (تظهر في عائلة معنى وتغيب عن المتشابهات صوتيًا) أم هي مخصص؟');
    var s8box = h('div'); s8.append(s8box);

    loadContexts(A).then(function (C) {
      /* عدّ دعم الشواهد لكل مجموعة معنى ولكل كلمة من المعاني */
      var sw = C.sample.map(function (x) { return words(x.row[2]).map(stem); });
      var stemCount = {};
      A.clusters.forEach(function (c) {
        var n = 0; sw.forEach(function (ws) { for (var k in c.stems) if (sentHas(ws, k)) { n++; break; } }); c.ctx = n;
        Object.keys(c.stems).forEach(function (k) { if (stemCount[k] === undefined) { var m = 0; sw.forEach(function (ws) { if (sentHas(ws, k)) m++; }); stemCount[k] = m; } });
      });
      /* كلمات تكررت في ترجمات الشواهد ولا ترد في معاني القاموس (معنى غير مسجّل محتمل) */
      var freq = {}; sw.forEach(function (ws) { var seen = {}; ws.forEach(function (w) { if (w.length < 4 || seen[w]) return; seen[w] = 1; freq[w] = (freq[w] || 0) + 1; }); });
      var famStems = {}; A.clusters.forEach(function (c) { for (var k in c.stems) famStems[k] = 1; });
      var extra = Object.keys(freq).filter(function (w) { if (freq[w] < Math.max(4, sw.length * 0.04)) return false; for (var k in famStems) if (w.indexOf(k) >= 0 || k.indexOf(w) >= 0) return false; return true; })
        .sort(function (x, y) { return freq[y] - freq[x]; }).slice(0, 30);
      if (C.bg && C.bg.length > 200 && extra.length) {
        var bgc = {}; extra.forEach(function (w) { bgc[w] = 0; });
        C.bg.forEach(function (t) { var seen = {}; words(t).forEach(function (w) { w = stem(w); if (bgc[w] !== undefined && !seen[w]) { seen[w] = 1; bgc[w]++; } }); });
        extra = extra.filter(function (w) { var lift = (freq[w] / sw.length) / ((bgc[w] + 1) / C.bg.length); return lift >= 3; });
      }
      extra = extra.slice(0, 10);

      /* ٦ */
      s6box.remove();
      if (!C.sample.length) s6.append(h('div', { class: 'note', text: 'لا توجد جمل من النصوص لكلمات هذا اللفظ في بيانات القاموس؛ النتائج تعتمد على المعاجم فقط.' }));
      else {
        s6.append(h('div', { class: 'anrow' }, h('span', { text: 'جمل كلمات العائلة في نصوص TLA' }), h('b', { text: nf(C.total) })));
        s6.append(h('div', { class: 'anrow' }, h('span', { text: 'العيّنة المحللة' }), h('b', { text: nf(C.sample.length) })));
        var tops = Object.keys(stemCount).filter(function (k) { return stemCount[k] > 0; }).sort(function (x, y) { return stemCount[y] - stemCount[x]; }).slice(0, 10);
        if (tops.length) {
          s6.append(h('div', { class: 'lab', text: 'كلمات معاني القاموس كما ظهرت في ترجمات الجمل' }));
          var mx = stemCount[tops[0]] || 1;
          tops = tops.filter(function (k, i) { return tops.findIndex(function (x) { return showW(x) === showW(k); }) === i; });
          tops.forEach(function (k) { s6.append(h('div', { class: 'anrow' }, h('span', { class: 'anlat', text: showW(k) }), h('div', { style: 'min-width:45%' }, h('b', { text: nf(stemCount[k]) + ' جملة' }), h('div', { class: 'anbar', style: 'width:' + Math.round(100 * stemCount[k] / mx) + '%' })))); });
        }
        if (extra.length) { s6.append(h('div', { class: 'lab', text: 'كلمات تكررت في ترجمات الجمل وليست في معاني القاموس (قد تكشف معنى غير مسجّل)' })); s6.append(h('div', { class: 'anchips' }, extra.map(function (w) { return h('span', { class: 'anchip', text: w + ' ×' + freq[w] }); }))); }
        s6.append(h('div', { class: 'lab', text: 'أمثلة من الجمل' }));
        C.sample.filter(function (x) { return x.row[5]; }).slice(0, 4).forEach(function (x) {
          s6.append(h('div', { class: 'ansent' }, h('div', { text: x.row[5] }), h('div', { class: 'de', text: x.row[2] }), h('div', { class: 'anmeta', text: '— ' + x.r.t + ' (' + (arOf(x.r) || '') + ')' })));
        });
        s6.append(h('div', { class: 'note', text: 'الجمل: Thesaurus Linguae Aegyptiae (BBAW/SAW) عبر AED-TEI. العدّ يبحث عن كلمات معاني القاموس داخل الترجمة الألمانية/الإنجليزية للجملة كلها، فهو مؤشر لا محاذاة كلمة بكلمة.' }));
      }

      /* ٣ (بعد معرفة دعم الشواهد) */
      var cl = A.clusters.slice().sort(function (x, y) { return (y.ctx - x.ctx) || (y.items.length - x.items.length) || (y.att - x.att); });
      if (!cl.length) s3box.append(h('div', { class: 'note', text: 'لا توجد معانٍ كافية لتجميعها.' }));
      cl.forEach(function (c) {
        var st = Object.keys(c.stems).sort(function (x, y) { return c.stems[y] - c.stems[x]; }).map(showW).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 6);
        s3box.append(h('div', { class: 'ancand' }, h('div', { class: 'anlbl', text: c.label + (c.verb ? '  (فيها فعل)' : '') }),
          h('div', { class: 'anmeta', text: nf(c.items.length) + ' كلمة · ' + (C.sample.length ? nf(c.ctx) + ' جملة في العيّنة' : 'بلا شواهد') }),
          h('div', { class: 'anchips' }, st.map(function (k) { return h('span', { class: 'anchip', text: k }); })),
          h('div', { class: 'anmeta', text: c.items.slice(0, 5).map(function (it) { return arOf(it.r) || it.r.e || it.r.d; }).join(' | ') })));
      });

      /* ٧ */
      if (CUR && (CUR.p || CUR.branches)) {
        var cb = h('div', { class: 'ancand ancur' }, h('h3', {}, document.createTextNode('تحليل مراجَع لهذا اللفظ'), grade(CUR.grade || 'weak')));
        (CUR.p || []).forEach(function (t) { cb.append(h('p', { text: t })); });
        if (CUR.branches) { var ul = h('div', { class: 'anlist' }); CUR.branches.forEach(function (x) { ul.append(h('div', { class: 'anrow' }, h('span', { text: x[0] }), grade(x[1]))); }); cb.append(ul); }
        if (CUR.alt) { cb.append(h('div', { class: 'lab', text: 'البدائل' })); CUR.alt.forEach(function (t) { cb.append(h('p', { class: 'anmeta', text: t })); }); }
        if (CUR.open) cb.append(h('p', { class: 'anmeta', text: 'غير مفسَّر: ' + CUR.open }));
        s7box.append(cb);
      }
      if (CUR && CUR.core) {
        var cc = h('div', { class: 'ancand ancur' }, h('h3', {}, document.createTextNode('ما المشترك بين معاني هذا الجذر؟'), grade(CUR.coreGrade || CUR.grade || 'weak')));
        cc.append(h('p', { text: CUR.core }));
        if (CUR.out) cc.append(h('p', { class: 'anmeta', text: 'خارج النواة: ' + CUR.out }));
        cc.append(h('p', { class: 'anmeta', text: 'صياغة مراجَعة من معاني كل كلمات الجذر في TLA. القرابة بين الكلمات موثّقة، أما طريق تفرّع كل معنى من النواة فتفسير يُقرأ مع أدلة الجمل أدناه.' }));
        s7box.append(cc);
      }
      if (cl.length) {
        var top = cl[0], second = cl[1];
        var close = second && top.ctx && second.ctx >= top.ctx * 0.7;
        var g7 = (C.sample.length && top.ctx >= 20) ? 'meas' : (C.sample.length && top.ctx >= 5) ? 'ind' : 'weak';
        if (cl.length > 1) {
          var allIt = [], allSt = {}; cl.forEach(function (c) { c.items.forEach(function (it) { allIt.push(it); }); for (var k in c.stems) allSt[k] = (allSt[k] || 0) + c.stems[k]; });
          var famC = { items: allIt, stems: allSt, ctx: 0, fam: cl.length };
          s7box.append(explainCluster(famC, 'weak', C, (CUR && CUR.core) ? 'الأدلة الآلية: أفعال العائلة كلها وأدوار أسمائها' : 'ما المشترك بين أفعال هذه العائلة؟ (استخراج آلي)'));
        }
        s7box.append(explainCluster(top, g7, C, 'أقوى مجموعة معنى في الجمل'));
        var dictTop = A.clusters.slice().sort(function (x, y) { return (y.items.length - x.items.length) || (y.att - x.att); })[0];
        if (C.sample.length && dictTop && dictTop !== top) s7box.append(h('div', { class: 'note', text: 'الشواهد غيّرت الترتيب: في المعاجم أكبر مجموعة هي «' + dictTop.label + '»، لكن الجمل تستعمل «' + top.label + '» أكثر.' }));
        if (close) s7box.append(h('div', { class: 'note', text: 'احتمالان متقاربان: «' + top.label + '» و«' + second.label + '» — الفرق في الشواهد صغير، فلا يُحسم بينهما.' }));
        var rest = cl.slice(1);
        if (rest.length) {
          s7box.append(h('div', { class: 'lab', text: A.rootDoc ? 'فروع داخل نفس الجذر (القرابة موثّقة في TLA، وطريق الاشتقاق يحتاج تفسيرًا)' : 'مجموعات أخرى (قد تكون فروعًا أو كلمات متجانسة صوتيًا)' }));
          rest.forEach(function (c) { s7box.append(h('div', { class: 'anrow' }, h('span', { text: c.label }), h('span', { class: 'anmeta', text: nf(c.items.length) + ' كلمة' + (C.sample.length ? ' · ' + nf(c.ctx) + ' جملة' : '') }))); });
        }
        if (extra.length) s7box.append(h('div', { class: 'note', text: 'كلمات متكررة في الشواهد خارج معاني القاموس قد تعدّل النواة: ' + extra.slice(0, 5).join('، ') + ' (راجع المرحلة ٦).' }));
        if (!CUR || !CUR.core) s7box.append(h('div', { class: 'note', text: 'الشرح أعلاه مركّب آليًا من معاني كلمات المجموعة في القاموس وأدوارها؛ هو قراءة للأدلة لا حكم نهائي. الشرح المراجَع متاح حاليًا لأكبر ١٥٠ جذرًا ويُزاد تدريجيًا.' }));
      }

      /* ٨ */
      var V = verdictSigns(A);
      if (!V.famN) { s8box.append(h('div', { class: 'note', text: 'لا توجد رموز علامات لكلمات هذا اللفظ في القائمة الأساسية.' })); return; }
      s8box.append(h('div', { class: 'anmeta', text: 'كلمات العائلة المكتوبة برموز: ' + nf(V.famN) + ' · المتشابهات صوتيًا خارجها: ' + nf(V.homoN) + (V.spellN ? ' · كتابات أخرى من النصوص: ' + nf(V.spellN) : '') }));
      var rc = (r0.g ? V.codes(r0) : []), seen = {};
      var order = rc.filter(function (c) { if (seen[c]) return false; seen[c] = 1; return V.stat.has(c); });
      HD.ensureSI().then(function () {
        var SI = HD.si();
        order.forEach(function (c, ix) {
          var s = V.stat.get(c), sa = SI && SI.sa && SI.sa[c];
          var desc = sa && sa.d ? sa.d : '', descAr = desc && SI.ar && SI.ar[desc] ? SI.ar[desc] : '';
          var uk = SI && SI.ui && SI.ui[c] && SI.uk[SI.ui[c]], ukd = uk && uk.d ? uk.d : '', ukAr = ukd && SI.ar && SI.ar[ukd] ? SI.ar[ukd] : '';
          var fns = sa && sa.f ? sa.f.map(function (f) { return f.k; }).filter(Boolean) : [];
          var isDet = fns.some(function (k) { return /Det/.test(k); }), isPh = fns.some(function (k) { return /Phon/.test(k); });
          var shareF = s.fam / V.famN, v, cls, g, compl = '';
          var gi = -1, gMax = 0; s.grp.forEach(function (n, i) { if (n > gMax) { gMax = n; gi = i; } });
          var otherGroups = s.grp.reduce(function (t, n, i) { return t + (i === gi ? 0 : n); }, 0);
          var othersN = V.groups.reduce(function (t, gg, i) { return t + (i === gi ? 0 : gg.rs.length); }, 0) + V.homoN;
          if (shareF >= 0.7 && (V.homoN === 0 || s.homo / V.homoN >= 0.5)) { v = 'صوتية: تكتب صوت اللفظ في كل كلماته تقريبًا — اختيارها يتبع الصوت لا المعنى'; cls = 'anv-ph'; g = V.famN >= 8 ? 'meas' : 'ind'; }
          else if (V.homoN >= 2 && s.homo === 0 && s.fam >= 2) { v = 'تتبع المعنى: تظهر في ' + nf(s.fam) + ' من كلمات العائلة ولا تظهر في أي من ' + nf(V.homoN) + ' كلمات متشابهة صوتيًا خارجها'; cls = 'anv-sem'; g = (s.fam >= 8 && V.homoN >= 4) ? 'meas' : 'ind'; }
          else if (gi >= 0 && gMax >= 2 && otherGroups === 0 && othersN >= 2) { v = 'مرتبطة بمجموعة معنى «' + V.groups[gi].name + '»: في ' + nf(gMax) + ' كلمات منها، ولا تظهر في مجموعات المعنى الأخرى'; cls = 'anv-sem'; g = gMax >= 6 ? 'meas' : 'ind'; }
          else if (s.last >= Math.max(1, s.fam * 0.6) && (isDet || ix === rc.length - 1)) { v = 'مخصص في آخر الكلمة: يصنّف المعنى ويتغير بين كلمات العائلة (' + nf(s.fam) + ' من ' + nf(V.famN) + ')'; cls = 'anv-det'; g = 'ind'; }
          else if ((function () { var M = { A: 'ꜣ', a: 'ꜥ', H: 'ḥ', x: 'ḫ', X: 'ẖ', S: 'š', T: 'ṯ', D: 'ḏ', i: 'j', z: 's' }; var vals = []; (sa && sa.f || []).forEach(function (f) { if (/Phon/.test(f.k || '')) (f.t || []).forEach(function (t) { var u = String(t).replace(/[=^]/g, '').split('').map(function (ch) { return M[ch] || ch; }).join(''); u = skel(u); if (u) vals.push(u); }); });
              var hit = vals.filter(function (u) { return A.base.indexOf(u) >= 0 && u.length < A.base.length; })[0]; if (hit) { compl = hit; return true; } return false; })()) { v = 'مكمّل صوتي: يكرر «' + compl + '» من حروف اللفظ لتأكيد قراءته، لا علاقة له بالمعنى'; cls = 'anv-ph'; g = 'ind'; }
          else if (isPh && shareF >= 0.4) { v = 'صوتية غالبًا (في ' + nf(s.fam) + ' من ' + nf(V.famN) + ' كلمة)'; cls = 'anv-ph'; g = 'ind'; }
          else { v = 'غير محسوم: البيانات لا تكفي للحكم (في ' + nf(s.fam) + ' من ' + nf(V.famN) + ' كلمة، و' + nf(s.homo) + ' من المتشابهات)'; cls = 'anv-un'; g = 'weak'; }
          var glyph = HD.glyphOf(c);
          var row = h('div', { class: 'ansign' },
            h('div', { class: 'ansg' }, (glyph && HD.hiero()) ? HD.hieroEl('anhi', glyph, 2.6) : HD.signEl(c, glyph, 54, 48), h('div', { class: 'code', text: c })),
            h('div', {},
              desc ? h('div', {}, h('span', { text: 'تصوّر (سانت أندروز): ' }), h('span', { text: descAr || desc }), descAr ? h('span', { class: 'anmeta anlat', text: '  (' + desc + ')' }) : null) : null,
              ukd ? h('div', { class: desc ? 'anmeta' : '' }, h('span', { text: 'وصف Unicode: ' }), h('span', { text: ukAr || ukd })) : null,
              (!desc && !ukd) ? h('div', { class: 'anmeta', text: 'لا وصف لها في المصادر' }) : null,
              fns.length ? h('div', { class: 'anmeta', text: 'وظائفها العامة: ' + fns.filter(function (x, i, a) { return a.indexOf(x) === i; }).map(function (k) { return { 'Log.': 'رمز كلمة', 'Phon.': 'صوتية', 'Det.': 'مخصص', 'Log. or det.': 'رمز كلمة أو مخصص', 'Phon. det.': 'مكمّل صوتي/مخصص صوتي', 'Phon. or phon. det.': 'صوتية أو مخصص صوتي', 'Typ.': 'نمطية' }[k] || k; }).join('، ') }) : null,
              h('div', { class: 'anverd ' + cls }, document.createTextNode(v), grade(g)),
              V.spellN ? h('div', { class: 'anmeta', text: 'في الكتابات الأخرى من النصوص: ' + nf(s.sp) + ' من ' + nf(V.spellN) + (s.sp / V.spellN >= 0.9 ? ' — ثابتة لا تُحذف' : s.sp / V.spellN <= 0.5 ? ' — اختيارية (تُحذف كثيرًا)' : '') }) : null));
          s8box.append(row);
        });
        if (V.homoN < 2) s8box.append(h('div', { class: 'note', text: 'لا توجد كلمات متشابهة صوتيًا كافية خارج العائلة، فاختبار «يتبع المعنى أم الصوت» محدود لهذا اللفظ.' }));
        s8box.append(h('div', { class: 'note', text: 'الحكم يقارن ظهور العلامة في كلمات العائلة وفي الكلمات المتشابهة صوتيًا وفي الكتابات الأخرى للكلمة. «تتبع المعنى» يعني أن الكتابة المتعارف عليها تربطها بعائلة الكلمة، لا أن الكاتب قصد رمزًا في كل مرة. وصف العلامات ووظائفها: قائمة سانت أندروز (Nederhof).' }));
      }).catch(function (e) { s8box.append(h('div', { class: 'anwarn', text: 'تعذّر إكمال اختبار العلامات.' })); console.error('analyzer s8', e); });
    }).catch(function (e) { s6box.textContent = 'تعذّر تحميل الجمل الآن.'; console.error('analyzer', e); });
  }

  var CURD = null;
  function curated(base, r) {
    if (!CURD) CURD = fetch('analyses.json?v=' + (window.__BUILD || '')).then(function (x) { return x.ok ? x.json() : {}; }).catch(function () { return {}; });
    return CURD.then(function (d) {
      d = d || {};
      var RL = HD.rel && HD.rel(), ids = ((RL && RL.rootsOf.get(r.i)) || []).slice(); ids.unshift(r.i);
      var rc = null; for (var i = 0; i < ids.length; i++) if (d['r' + ids[i]]) { rc = d['r' + ids[i]]; break; }
      var bc = d[base] || null;
      if (!rc) return bc;
      var o = {}; if (bc) for (var k in bc) o[k] = bc[k];
      o.core = rc.core; o.out = rc.out; if (!bc) o.grade = rc.grade || 'weak'; else o.coreGrade = rc.grade;
      return o;
    });
  }
  function show(id, k) {
    var r = HD.byId(id); if (!r) return;
    ensureUI();
    wrap.classList.add('open'); CURID = id; CURK = k;
    var o = STASH[k]; body.textContent = '';
    if (o && o.f.childNodes.length) { body.append(o.f); title.textContent = o.title; delete STASH[k]; wrap.scrollTop = o.top; return; }
    wrap.scrollTop = 0; title.textContent = 'تحليل اللفظ: ' + (r.t || '');
    body.append(h('div', { class: 'note', text: 'جاري التحليل…' }));
    var b = baseOf(r);
    (HD.attCounts() ? Promise.resolve() : HD.attGet('att/lemmas.json').then(function (n) { HD.setAttCounts(n); })).then(function () { return Promise.all([curated(b, r), deep(r)]); }).then(function (cd) {
      setTimeout(function () { if (CURK === k) render(r, cd[0], cd[1]); }, 10);
    });
  }
  window.__HDAN = {
    open: function (id) {
      if (!HD.byId(id)) return;
      if (wrap && wrap.classList.contains('open') && String(CURID) === String(id)) return;
      ensureUI(); stash();
      var k = 'k' + Date.now() + Math.random().toString(36).slice(2, 6);
      try { history.pushState({ an: 1, id: id, k: k }, ''); } catch (e) {}
      show(id, k);
    }
  };
})();
