#!/usr/bin/env python3
"""batch.py FILE.py : FILE defines LES={n:(name,id)}, NEW=[(lesson n,root,meaning,dict id|None)], ATT={user list n: dict id}, STEPS=[text], WORDS=(4 search words), LAST=name"""
import sys,json,re,os,subprocess
R='/home/claude/hieroglyph/'; g={}; exec(open(sys.argv[1]).read(),g)
os.chdir(R)
nz=lambda s:re.sub('[\u064b-\u0652\u0640]','',s).replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ى','ي').replace('ة','ه')
core=lambda s:re.sub('^ال','',nz(s.split('(')[0]).strip())
D={x[0]:x for x in json.load(open('/home/claude/rashid/list/dict.json'))}
live=json.load(open('rashid_roots.json'))['roots']
p='tools/session/roots_video.json'; L=json.load(open(p)); k=max(int(x['k'][1:]) for x in L)+1; k0=k
for n,r,m,d in g['NEW']:
    nm,vid=g['LES'][n]
    for x in live:
        if set(core(a) for a in re.split('[/،]',x['r']))&set(core(a) for a in re.split('[/،]',r)): print('SAME ROOT',r,'|',m[:60],'<>',x['k'],x['r'],'|',x['m'][:90])
    e={'k':f'v{k}','r':r,'m':m,'f':f'درس «{nm}» (يوتيوب {vid})'}
    if d: assert d in D,d; e['d']=d; print('  draw',r,D[d][1],D[d][4],D[d][5])
    L.append(e); k+=1
if '--check' in sys.argv: sys.exit()
json.dump(L,open(p,'w'),ensure_ascii=False,indent=1)
b='/home/claude/w/roots_build.py'; s=open(b).read()
if g['ATT']:
    for a,d in g['ATT'].items(): assert d in D
    s=s.replace("523:'9918664'","523:'9918664',"+','.join(f"{a}:'{d}'" for a,d in g['ATT'].items()),1); open(b,'w').write(s)
cur=int(re.search(r'__BUILD\s*=\s*[\'"]?(\d+)',open('index.html').read()).group(1)); nb=cur+100
s=open('index.html').read().replace(str(cur),str(nb)); open('index.html','w').write(s)
mp='tools/session/missing_lessons.tsv'; ML=open(mp).read().rstrip('\n').split('\n'); done={v[1] for v in g['LES'].values()}
ML=[ML[0]]+[l for l in ML[1:] if l.split('\t')[1] not in done]; open(mp,'w').write('\n'.join(ML)+'\n')
nx=[(l.split('\t')[1],l.split('\t')[3].strip()[:45]) for l in ML[1:5]]; print('missing left',len({l.split('\t')[1] for l in ML[1:]}))
c='tools/session/CONTINUE.md'; s=open(c).read()
i=s.index('التالي: ',s.index('«كمل» = ')); j=s.index('في كل دفعة حدّث',i); s=s[:i]+'التالي: '+('، ثم '.join(f'{a} «{t}»' for a,t in nx) or 'انتهت كل النصوص')+'. '+s[j:]
i=s.index('. «كمل» = '); s=s[:i]+'، '+'، '.join(v[0] for v in g['LES'].values())+s[i:]
s=s.replace(str(nb),str(nb+100)).replace(str(cur),str(nb)); open(c,'w').write(s)
m='analysis/RASHID_METHOD.md'; s=open(m).read(); a='\n## ب. قالب التحليل'; n=max(int(x) for x in re.findall(r'^(\d+)\. ',s[:s.index(a)],re.M))
s=re.sub('حتى «[^»]*»','حتى «'+g['LAST']+'»',s,count=1)
s=s.replace(a,''.join(f'{n+1+q}. {t}\n' for q,t in enumerate(g['STEPS']))+a,1); open(m,'w').write(s)
subprocess.run('python3 -I /home/claude/w/append_roots.py && python3 tools/datav.py; rm -rf tools/__pycache__; mkdir -p tools/session/w; cp /home/claude/w/append_roots.py /home/claude/w/batch2.py tools/session/w/',shell=True,check=True)
t='/home/claude/w/rt5.py'; s=open(t).read(); s=re.sub(r"for i,s in enumerate\(\(.*?\)\)",lambda _:'for i,s in enumerate('+repr(tuple(g['WORDS']))+')',s,count=1); open(t,'w').write(s)
subprocess.run('curl -s -o /dev/null localhost:8123/index.html || (python3 -m http.server 8123 >/dev/null 2>&1 &) ; sleep 1; timeout 250 python3 '+t,shell=True)
print('added',k-k0,'build',nb); subprocess.run('git status -s',shell=True)
