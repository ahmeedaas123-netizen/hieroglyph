#!/usr/bin/env python3
"""Writes the per-file data version map into index.html (between /*DV*/ and /*DV-END*/).
Each data file (.json outside tools/) gets a short hash of its bytes; the page keeps a device copy per file+hash, so after
an update only the files that really changed are downloaded again. Run after any data change (replaces bumping HDV)."""
import hashlib,json,os,re,sys
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
m={}
for d,ds,fs in os.walk(root):
    rel=os.path.relpath(d,root)
    if rel.split(os.sep)[0] in ('tools','.git','.github'): ds[:]=[]; continue
    for f in fs:
        if f.endswith('.json') and f!='manifest.json':
            p=os.path.join(d,f); k=os.path.relpath(p,root).replace(os.sep,'/')
            m[k]=hashlib.sha1(open(p,'rb').read()).hexdigest()[:8]
js=json.dumps(dict(sorted(m.items())),separators=(',',':'))
ip=os.path.join(root,'index.html'); s=open(ip,encoding='utf-8').read()
new,n=re.subn(r'/\*DV\*/.*?/\*DV-END\*/','/*DV*/'+js+'/*DV-END*/',s,flags=re.S)
if n!=1: sys.exit('marker not found')
if new!=s: open(ip,'w',encoding='utf-8').write(new)
print(len(m),'files;','changed' if new!=s else 'unchanged')
