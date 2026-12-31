#!/usr/bin/env python3
"""يضع كل كلمة مفصولة مع لفظها: تنضم لتحليل وحيد بنفس اللفظ، وإلا فسجل أولي (بيانات فقط، بلا تفسير) لكل لفظ."""
import json, os, re, collections, sys
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); os.chdir(H)
exec(open('tools/dossier.py', encoding='utf-8').read().split("def norm(t)")[0].replace("uid = sys.argv[1]", "uid = 'l100740'"))
import unicodedata
def key(t):
    t = unicodedata.normalize('NFC', str(t or '').lower())
    for a in ['i̯', 'ı̯', 'ı', 'ꞽ', 'ỉ', 'i']: t = t.replace(a, 'j')
    t = t.replace('z', 's').replace('ḳ', 'q').replace('y', 'j').replace('u̯', 'w')
    t = re.sub(r'\(.*?\)|\[.*?\]|⸢|⸣|〈|〉', ' ', t)
    el = [x.split('.')[0] for x in re.split(r'[\s\-=]+', t) if x]
    return tuple(y for y in (''.join(c for c in e if c in 'ꜣjꜥwbpfmnrlhḥḫẖsšqkgtṯdḏ') for e in el) if y)
D = json.load(open('deep.json')); DET = json.load(open('analysis/detached.json'))
SPL = json.load(open('analysis/splits.json'))
rest = [i for i in dict.fromkeys(i for v in DET.values() for i in v) if i not in D['map'] and i in BY]
have = collections.defaultdict(set)
for u, v in D['units'].items():
    for t in (v['t'], BY.get(v['main'], {}).get('t')):
        if key(t): have[key(t)].add(u)
joins = collections.defaultdict(list); groups = collections.defaultdict(list); nokey = []
for i in rest:
    k = key(BY[i].get('t'))
    frm = {u for u, v in DET.items() if i in v}
    c = have.get(k, set()) - frm
    if not k: nokey.append(i)
    elif len(c) == 1: joins[c.pop()].append(i)
    else: groups[k].append(i)
json.dump(joins, open('analysis/joins.json', 'w'), ensure_ascii=False, indent=0)
def mean(i): return (BY[i].get('a') or BY[i].get('e') or BY[i].get('d') or '').strip()
for k, ids in groups.items():
    ids.sort(key=lambda i: -ATT.get(i, 0)); main = ids[0]; x = BY[main]; uid = 'l' + main
    t = x['t'].split('.')[0] if len(ids) > 1 else x['t']
    SPL[uid] = {'note': 'سجل أولي لكلمات فُصلت عن جذر بلفظ آخر', 't': t, 'main': main, 'h': x.get('h') or '', 'g': x.get('g') or '', 'members': ids}
    title = re.split(r'[؛;]', mean(main))[0].strip('[] ')
    md = ['# %s — سجل أولي' % t, '', '<!-- أولي -->', '<!-- عنوان: %s -->' % title, '', '<!-- عرض -->', '## سجل أولي: لم يُحلَّل بعد',
          'هذه كلمات هذا اللفظ كما في القاموس، مع جملها. ما فيه نواة ولا استنتاج.', '', '## الكلمات']
    for i in ids: md.append('- **%s:** %s' % (BY[i]['t'], mean(i) or 'بلا ترجمة'))
    sn = []
    for i in ids:
        seen = set()
        for s, p, r in (sents(i) if ATT.get(i) else []):
            ar = r[5] if len(r) > 5 else ''
            if not ar or ar in seen: continue
            seen.add(ar); sn.append('- **%s:** «%s»' % (BY[i]['t'], ' '.join(ar.split())))
            if len(seen) == 3: break
    md += ['', '## من الجمل'] + (sn or ['لا توجد جملة محفوظة لهذه الكلمات.'])
    md += ['<!-- /عرض -->', '', '| | |', '|---|---|', '| الوحدة | `%s` |' % uid, '| كلمات الوحدة | %d |' % len(ids), '']
    os.makedirs('analysis/records/' + uid, exist_ok=True)
    open('analysis/records/%s/current.md' % uid, 'w', encoding='utf-8').write('\n'.join(md))
json.dump(SPL, open('analysis/splits.json', 'w'), ensure_ascii=False, indent=1)
print('rest', len(rest), '| joined', sum(map(len, joins.values())), 'into', len(joins), '| new records', len(groups), 'words', sum(map(len, groups.values())), '| nokey', [BY[i]['t'] for i in nokey])
