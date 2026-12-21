#!/usr/bin/env python3
"""Resumable, order-safe translation pipeline for the attestation sentences (German -> Arabic).

Never touches the live dictionary data. Writes only into its own run directory.

Usage:
  python3 pipeline.py --input sample300.jsonl --engine opus   --run runs/opus
  python3 pipeline.py --input sample300.jsonl --engine deepl  --run runs/deepl  --workers 8 --batch 40
  python3 pipeline.py --input sample300.jsonl --engine google --run runs/google --model nmt|llm
  python3 pipeline.py --input runs/deepl/export.jsonl --engine claude-review --run runs/deepl_rev
  python3 pipeline.py --verify --input sample300.jsonl --run runs/deepl

Input rows: {"sid": "...", "de": "..."} (extra keys are carried through untouched).
Output: <run>/results.jsonl (append-only, one line per finished sid), <run>/export.jsonl (input order),
        <run>/stats.json.  Re-running the same command skips finished sids (resume after a stop).
Credentials come only from the environment or files, never from the command line:
  DEEPL_AUTH_KEY, GOOGLE_APPLICATION_CREDENTIALS + GCP_PROJECT, ANTHROPIC_API_KEY.
"""
import argparse, json, os, re, sys, time, threading, hashlib
from concurrent.futures import ThreadPoolExecutor, as_completed

HERE = os.path.dirname(os.path.abspath(__file__))

# ---------- glossary ----------
def load_glossary(path=os.path.join(HERE, 'glossary.tsv')):
    g = []
    for i, line in enumerate(open(path, encoding='utf-8')):
        if i == 0 or not line.strip():
            continue
        de, ar, typ = line.rstrip('\n').split('\t')
        g.append((de, ar, typ))
    g.sort(key=lambda x: -len(x[0]))
    return g

def glossary_hits(text, g):
    hits, seen = [], set()
    for de, ar, typ in g:
        if de in seen:
            continue
        if re.search(r'(?<![\wÄÖÜäöüß])' + re.escape(de) + r'(?![\wÄÖÜäöüß])', text):
            hits.append((de, ar)); seen.add(de)
    return hits

# ---------- protection of scholarly markup ----------
PROTECT = re.compile(r'\$[^$]+\$|𓍹[^𓍺]*𓍺|⸢|⸣|〈|〉|\{|\}')
def protect(text):
    spans = []
    def rep(m):
        spans.append(m.group(0)); return '<x i="%d"/>' % (len(spans) - 1)
    return PROTECT.sub(rep, text), spans

def unprotect(text, spans):
    def rep(m):
        i = int(m.group(1)); return spans[i] if i < len(spans) else ''
    out = re.sub(r'<x i="(\d+)"\s*/>', rep, text)
    return out

def segments(text):
    # the dictionary stores line breaks as ⏎ / \n; translate line by line and rejoin in the same order
    return re.split(r'(\s*⏎\s*|\n+)', text)

# ---------- engines ----------
class Engine:
    name = 'base'
    def available(self):
        return True
    def translate(self, texts):
        raise NotImplementedError

class OpusEngine(Engine):
    """Current production engine: OPUS-MT de->ar via CTranslate2 (local, free)."""
    name = 'opus'
    def __init__(self):
        sys.path.insert(0, '/home/claude/mt')
        from tr import load
        self.tr, self.s, self.t = load('/home/claude/mt/ct2-opus-mt-tc-bible-big-deu_eng_fra_por_spa-sem')
        self.lock = threading.Lock()
    def translate(self, texts):
        toks = [['>>arb<<'] + self.s.encode(x, out_type=str)[:300] + ['</s>'] for x in texts]
        with self.lock:
            res = self.tr.translate_batch(toks, max_batch_size=64, beam_size=1,
                                          max_decoding_length=320, repetition_penalty=1.1)
        return [self.t.decode(r.hypotheses[0]) for r in res]

def _post(url, headers, body, timeout=60):
    import urllib.request
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers=headers, method='POST')
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())

class DeepLEngine(Engine):
    name = 'deepl'
    def __init__(self, glossary_id=None):
        self.key = os.environ.get('DEEPL_AUTH_KEY', '')
        self.url = ('https://api-free.deepl.com' if self.key.endswith(':fx') else 'https://api.deepl.com') + '/v2/translate'
        self.glossary_id = glossary_id or os.environ.get('DEEPL_GLOSSARY_ID')
    def available(self):
        return bool(self.key)
    def translate(self, texts):
        prot = [protect(x) for x in texts]
        body = {'text': [p[0] for p in prot], 'source_lang': 'DE', 'target_lang': 'AR',
                'tag_handling': 'xml', 'ignore_tags': ['x'], 'model_type': 'quality_optimized'}
        if self.glossary_id:
            body['glossary_id'] = self.glossary_id
        r = _post(self.url, {'Authorization': 'DeepL-Auth-Key ' + self.key,
                             'Content-Type': 'application/json'}, body)
        return [unprotect(t['text'], p[1]) for t, p in zip(r['translations'], prot)]

class GoogleEngine(Engine):
    name = 'google'
    def __init__(self, model='nmt', glossary=None):
        self.project = os.environ.get('GCP_PROJECT', '')
        self.model = model
        self.glossary = glossary or os.environ.get('GCP_GLOSSARY')
        self.token = None
    def available(self):
        return bool(self.project and os.environ.get('GOOGLE_APPLICATION_CREDENTIALS'))
    def _tok(self):
        if not self.token:
            import google.auth, google.auth.transport.requests
            creds, _ = google.auth.default(scopes=['https://www.googleapis.com/auth/cloud-translation'])
            creds.refresh(google.auth.transport.requests.Request()); self.token = creds.token
        return self.token
    def translate(self, texts):
        loc = 'us-central1'
        parent = 'projects/%s/locations/%s' % (self.project, loc)
        model = parent + ('/models/general/translation-llm' if self.model == 'llm' else '/models/general/nmt')
        prot = [protect(x) for x in texts]
        html = [re.sub(r'<x i="(\d+)"/>', r'<span translate="no" i="\1"></span>', p[0]) for p in prot]
        body = {'contents': html, 'sourceLanguageCode': 'de', 'targetLanguageCode': 'ar',
                'mimeType': 'text/html', 'model': model}
        if self.glossary:
            body['glossaryConfig'] = {'glossary': parent + '/glossaries/' + self.glossary,
                                      'contextual_translation_enabled': self.model == 'llm'}
        r = _post('https://translation.googleapis.com/v3/%s:translateText' % parent,
                  {'Authorization': 'Bearer ' + self._tok(), 'Content-Type': 'application/json'}, body)
        key = 'glossaryTranslations' if self.glossary and 'glossaryTranslations' in r else 'translations'
        outs = []
        for t, p in zip(r[key], prot):
            s = re.sub(r'<span translate="no" i="(\d+)"\s*>\s*</span>', r'<x i="\1"/>', t['translatedText'])
            import html as H
            outs.append(unprotect(H.unescape(s), p[1]))
        return outs

REVIEW_PROMPT = """You translate German (sometimes English) Egyptological attestation sentences into precise Modern Standard Arabic.
Each item has the source sentence, a rough machine draft and glossary hits. Translate from the SOURCE; use the draft only as a hint.
Rules:
- Keep every scholarly bracket exactly where it is and with the same count: [ ] ⸢ ⸣ 〈 〉 {{ }} [[ ]] (?) and the ⏎ markers; keep 𓍹...𓍺 cartouches.
- Render $...$ transliterations as ‹...› in plain Arabic letters (e.g. $nḥḥ$ -> ‹نحح›).
- Use the glossary forms exactly: أوزير، رع، التاسوع، الكا، الـ‹با›، المبرَّأ؛ LHG / l.h.g. / "er lebe, sei heil und gesund" -> «(له الحياة والرخاء والصحة)».
- Egyptian personal and place names in standard Egyptological Arabic, words separated (e.g. ني عنخ خنوم، رعمسيس، سنوسرت، منف، هليوبوليس).
- Keep alternatives, glosses (wörtl. -> حرفيًا، oder -> أو، var. -> رواية أخرى) and question marks; never add, explain or drop content; if the source is cut off, stop where it stops.
Return JSON only: {"items":[{"sid":..., "ar":...}]} with the same sids in the same order."""

class ClaudeReviewEngine(Engine):
    """Contextual review: German + machine draft + glossary hits -> corrected Arabic."""
    name = 'claude-review'
    def __init__(self, model='claude-sonnet-5-5'):
        self.key = os.environ.get('ANTHROPIC_API_KEY', ''); self.model = model
        self.g = load_glossary()
    def available(self):
        return bool(self.key)
    def translate_rows(self, rows):
        items = [{'sid': r['sid'], 'de': r['de'], 'draft': r.get('ar') or r.get('opus_ar', ''),
                  'glossary': dict(glossary_hits(r['de'], self.g))} for r in rows]
        body = {'model': self.model, 'max_tokens': 16000, 'system': REVIEW_PROMPT,
                'messages': [{'role': 'user', 'content': json.dumps(items, ensure_ascii=False)}]}
        r = _post('https://api.anthropic.com/v1/messages',
                  {'x-api-key': self.key, 'anthropic-version': '2023-06-01',
                   'content-type': 'application/json'}, body, timeout=300)
        txt = ''.join(b.get('text', '') for b in r['content'])
        got = {i['sid']: i['ar'] for i in json.loads(txt[txt.find('{'):txt.rfind('}') + 1])['items']}
        return [got.get(r['sid']) for r in rows]

# ---------- runner ----------
def load_rows(path):
    rows = [json.loads(l) for l in open(path, encoding='utf-8') if l.strip()]
    for r in rows:
        r.setdefault('sid', hashlib.sha1(r['de'].encode()).hexdigest()[:12])
    sids = [r['sid'] for r in rows]
    assert len(sids) == len(set(sids)), 'duplicate sid in input'
    return rows

def done_sids(res_path):
    d = {}
    if os.path.exists(res_path):
        for l in open(res_path, encoding='utf-8'):
            try:
                r = json.loads(l)
            except ValueError:
                continue  # a half-written last line after a crash is ignored and redone
            if r.get('ar'):
                d[r['sid']] = r
    return d

def translate_row_texts(engine, rows):
    """Split each sentence into line segments, translate all segments in one call, rejoin per row."""
    flat, where = [], []
    parts_per_row = []
    for ri, r in enumerate(rows):
        parts = segments(r['de']); parts_per_row.append(parts)
        for pi, p in enumerate(parts):
            if pi % 2 == 0 and p.strip():
                flat.append(p); where.append((ri, pi))
    out = engine.translate(flat) if flat else []
    assert len(out) == len(flat), 'engine returned a different number of segments'
    for (ri, pi), t in zip(where, out):
        parts_per_row[ri][pi] = t
    return [''.join(p) for p in parts_per_row]

def run(args):
    os.makedirs(args.run, exist_ok=True)
    rows = load_rows(args.input)
    res_path = os.path.join(args.run, 'results.jsonl')
    done = done_sids(res_path)
    todo = [r for r in rows if r['sid'] not in done]
    if args.limit:
        todo = todo[:args.limit]
    eng = {'opus': OpusEngine, 'deepl': DeepLEngine, 'google': lambda: GoogleEngine(args.model),
           'claude-review': ClaudeReviewEngine}[args.engine]()
    if not eng.available():
        print('ENGINE UNAVAILABLE: %s (missing credentials in environment)' % args.engine); return 2
    print('rows %d, already done %d, to do %d' % (len(rows), len(done), len(todo)), flush=True)
    lock = threading.Lock(); out = open(res_path, 'a', encoding='utf-8')
    batches = [todo[i:i + args.batch] for i in range(0, len(todo), args.batch)]
    t0 = time.time(); n_chars = 0; n_ok = 0; errors = 0

    def work(batch):
        for attempt in range(5):
            try:
                if args.engine == 'claude-review':
                    return batch, eng.translate_rows(batch)
                return batch, translate_row_texts(eng, batch)
            except Exception as e:  # retry with backoff; failures stay undone and are retried on the next run
                last = e; time.sleep(min(60, 2 ** attempt))
        print('batch failed:', repr(last)[:200], flush=True)
        return batch, [None] * len(batch)

    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        for fut in as_completed([ex.submit(work, b) for b in batches]):
            batch, outs = fut.result()
            with lock:
                for r, ar in zip(batch, outs):
                    if not ar:
                        errors += 1; continue
                    rec = {k: v for k, v in r.items() if k not in ('ar',)}
                    rec.update({'ar': ar, 'engine': args.engine, 'ts': int(time.time())})
                    out.write(json.dumps(rec, ensure_ascii=False) + '\n'); n_ok += 1
                    n_chars += len(r['de'])
                out.flush(); os.fsync(out.fileno())
    dt = time.time() - t0
    stats = {'engine': args.engine, 'workers': args.workers, 'batch': args.batch, 'done_now': n_ok,
             'errors': errors, 'seconds': round(dt, 2), 'chars': n_chars,
             'sent_per_sec': round(n_ok / dt, 2) if dt else None,
             'chars_per_sec': round(n_chars / dt, 1) if dt else None}
    json.dump(stats, open(os.path.join(args.run, 'stats.json'), 'w'), indent=1)
    export(rows, args.run)
    print(stats)

def export(rows, run_dir):
    done = done_sids(os.path.join(run_dir, 'results.jsonl'))
    with open(os.path.join(run_dir, 'export.jsonl'), 'w', encoding='utf-8') as o:
        for r in rows:  # always in input order, whatever order the batches finished in
            if r['sid'] in done:
                o.write(json.dumps(done[r['sid']], ensure_ascii=False) + '\n')

def verify(args):
    rows = load_rows(args.input); done = done_sids(os.path.join(args.run, 'results.jsonl'))
    missing = [r['sid'] for r in rows if r['sid'] not in done]
    mism = [r['sid'] for r in rows if r['sid'] in done and done[r['sid']]['de'] != r['de']]
    exp = [json.loads(l)['sid'] for l in open(os.path.join(args.run, 'export.jsonl'))] if os.path.exists(os.path.join(args.run, 'export.jsonl')) else []
    order_ok = exp == [r['sid'] for r in rows if r['sid'] in done]
    print(json.dumps({'input': len(rows), 'done': len(done), 'missing': len(missing),
                      'text_mismatch': len(mism), 'export_order_ok': order_ok}))

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--input', required=True); ap.add_argument('--run', required=True)
    ap.add_argument('--engine', default='opus'); ap.add_argument('--model', default='nmt')
    ap.add_argument('--workers', type=int, default=1); ap.add_argument('--batch', type=int, default=32)
    ap.add_argument('--limit', type=int, default=0); ap.add_argument('--verify', action='store_true')
    a = ap.parse_args()
    sys.exit(verify(a) if a.verify else run(a))
