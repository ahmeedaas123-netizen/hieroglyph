#!/usr/bin/env python3
# look.py r:regex ... d:translit_regex~meaning_regex[~n]
import json,re,sys
D=json.load(open('/home/claude/rashid/list/dict.json'))
L=json.load(open('/home/claude/hieroglyph/rashid_roots.json'));L=L if isinstance(L,list) else L.get('roots') or L.get('entries')
nz=lambda s:re.sub('[\u064b-\u0652\u0640]','',s).replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ٱ','ا').replace('ى','ي').replace('ة','ه')
for a in sys.argv[1:]:
    k,v=a[0],a[2:]
    if k=='r':
        h=[x for x in L if re.search(nz(v),nz(x['r'])+(' ')) ]; print('## R',v,len(h))
        for x in h[:200]: print('  ',x['k'],x['r'],'|',x['m'][:120],'|',x.get('d',''))
    elif k=='m':
        h=[x for x in L if re.search(nz(v),nz(x['m']))]; print('## M',v,len(h))
        for x in h[:12]: print('  ',x['k'],x['r'],'|',x['m'][:120],'|',x.get('d',''))
    else:
        p=v.split('~'); n=int(p[2]) if len(p)>2 and p[2].isdigit() else 10; p=p if len(p)>1 else p+['']
        h=[x for x in D if re.search(p[0],x[1]) and re.search(p[1],x[6]+' '+x[5])]; print('## D',v,len(h))
        for x in h[:n]: print('  ',x[0],x[1],x[4],x[5][:55],'|',x[6][:75])
