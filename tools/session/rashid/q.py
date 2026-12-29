# python3 q.py 'regex on letters without marks' [context]
import json,re,sys
Q=json.load(open('/home/claude/quran/package/dist/quran.json'))
V=[(s['id'],s['name'],v['id'],v['text']) for s in Q for v in s['verses']]
bare=lambda t:re.sub('[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]','',t).replace('ٱ','ا')
if __name__=='__main__':
    n=0
    for a,nm,b,t in V:
        h=[w for w in t.split() if re.search(sys.argv[1],bare(w))]
        if h: n+=len(h); print(f'{nm} {a}:{b}',h,'|',t[:420])
    print('count',n,'verses total',len(V))
