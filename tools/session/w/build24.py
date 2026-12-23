import sys,json,os,re,subprocess
sys.path.insert(0,'/home/claude/w');sys.path.insert(0,'/home/claude');sys.path.insert(0,'/home/claude/hieroglyph/tools')
os.chdir('/home/claude/hieroglyph')
import contextlib,io
import content22 as content,rethink24 as rethink
import think as K
from t1h import *
exec(open('/home/claude/t8.py').read().split("LX=")[1].join(['LX=','']) .split('def share')[0]) if 0 else None
s=open('/home/claude/t8.py').read();exec(s[s.index("LX="):s.index("def share")])
quiet=lambda f,*a,**k:(contextlib.redirect_stdout(io.StringIO()).__enter__(),f(*a,**k))[1]
def q(f,*a,**k):
    with contextlib.redirect_stdout(io.StringIO()): return f(*a,**k)
WLU=K.wl(); GA=K.G; sidof={}
SI=L('signinfo.json');SA=SI['sa'];ARX=SI.get('ar',{})
def sname(c):
    d=SA.get(c,{}).get('d','');return ARX.get(d) or d or '—'
def fmt(y): return '—' if y is None else ('%d ق.م'%-y if y<0 else '%d م'%y)
# —— الكلمات الجديدة
for uid,d in content.D.items():
    U=WLU[uid]; q(K.start,uid); sid=json.load(open('analysis/status.json'))['s'][uid]['session']; sidof[uid]=sid
    rows=[];zero=[]
    for i in sorted(U['members'],key=lambda i:-ATT.get(i,0)):
        x=BY[i]
        if x.get('y')=='root' or i==uid[1:]: continue
        m=(x.get('a') or x.get('e') or x.get('d') or '').replace('|','/')
        if ATT.get(i,0)>=2:
            ys=[y for y in (yr(r) for _,_,r in occ(i)) if y is not None]
            rows.append('| %s %s | %s | %d | %s |'%(i,x['t'],m,ATT[i],fmt(min(ys)) if ys else '—'))
        else: zero.append('%s «%s»'%(x['t'],re.split('[؛;]',m)[0]))
    ids,sg=d['signs']; st=['| الكلمة | الكتابات | '+' | '.join('%s'%s for s in sg)+' |','|---|---|'+'---|'*len(sg)]
    for i in ids:
        c=spell(i);n=sum(c.values())
        if not n: continue
        st.append('| %s %s | %d | '%(i,BY[i]['t'],n)+' | '.join('%d%%'%round(100*sum(v for g,v in c.items() if s in re.split(r'[-:*&]',g))/n) for s in sg)+' |')
    md=[f"# {d['t']} {d['h']} — التحليل الحالي\n",f"> آخر تحديث: الجلسة {sid}.\n",f"<!-- عنوان: {d['mean']} -->","<!-- عرض -->",d['disp'],"<!-- /عرض -->\n",
     '| | |','|---|---|',f"| الوحدة | `{uid}` (جذر TLA {U['t']}) |",f"| كلمات الوحدة | {U['nMem']}؛ ومركّبات {U['inCompound']} |",f"| الشواهد | {U['att']} |",'| مستوى العمق | أ كامل |','| الحالة | مدروس (الجلسة الأولى) |\n',
     '## ١. المعاني','| المدخل | المعنى | الشواهد | أقدم شاهد |','|---|---|---|---|',*rows,'',('**بشاهد واحد أو بلا شواهد:** '+'، '.join(zero)+'.') if zero else '','',
     '## ٢. النوى المرشحة','| النواة | تفسّر | لا تفسّر |','|---|---|---|',*['| %s | %s | %s |'%x for x in d['nuc']],'',
     '## ٣. الانتقالات','| الانتقال | الدليل | الدرجة | البديل |','|---|---|---|---|',*['| %s | %s | %s | %s |'%x for x in d['tr']],'',
     '## ٤. المقارنة',d['cmp'],'','## ٥. الشواهد',d['att'],'','## ٦. محاولة النقض',d['ref'],'',
     '## ٧. العلامات','نسبة ظهور كل علامة في كتابات النصوص (موزونة بالتكرار):',*st,'','**العلامات:** '+'؛ '.join('%s %s'%(c,sname(c)) for c in sg)+'.','',
     '## ٨. حدود التحليل والمصادر','- بيانات TLA وشواهدها في القاموس. التصنيف الآلي من الترجمة الألمانية تقريبي، والأعداد فيه للمقارنة لا للإحصاء الدقيق.','- كلمات بلا شواهد لم تُدرس دلاليًا.']
    if d['srcs']: md.append(d['srcs'])
    md='\n'.join(md)+'\n'
    open(f'analysis/records/{uid}/current.md','w').write(md)
    ses=[f"# جلسة {sid} — {d['t']} {d['h']} ({uid}) — التحليل الأول\n",'## ما فُحص',f"ملف البيانات كاملًا ({U['nMem']} كلمة، {U['att']} شاهدًا)، والتراكيب، والكتابات، والمتجانسات، وبحث مباشر في كل جمل الشواهد (101793 جملة).\n",'## النوى واختبارها',*['- %s — تفسّر: %s. لا تفسّر: %s.'%x for x in d['nuc']],'','## محاولة النقض',d['ref'],'','## الفرضيات',*['- [%s] %s — %s'%(GA[g],t,w) for g,t,w in d['hyp']],'','## أسئلة جديدة',*['- '+x for x in d['q']],'','## نتيجة الجلسة',d['summ']+'.']
    if d['srcs']: ses+=['','## مصادر خارجية',d['srcs']]
    open(f'analysis/records/{uid}/sessions/{sid}.md','w').write('\n'.join(ses)+'\n')
    for n,(g,t,w) in enumerate(d['hyp'],1): q(K.hyp,uid,'H%d'%n,g,w,sid,t)
    for x in d['q']: q(K.q,uid,'add',x,session=sid)
# —— الأنماط
N={d['t']:u for u,d in content.D.items()}
def ev(p,t,note,kind='evidence',st=None): q(K.pattern,[p,kind,N.get(t,t),note],status=st)
def lk(a,b,ty,g,note): q(K.link,N.get(a,a),N.get(b,b),ty,g,note)
GR,FA,JW='grg','fꜣi̯','jwn'
ev('P1',GR,'U17 صورة الحفر في «يؤسّس»، صوت في «الكذب»');ev('P1',FA,'A9 صورة الفعل');ev('P1',JW,'O28 صورة الشيء');ev('P46',GR,'G37 مع الكذب: 16% ← 56% ← 100%');ev('P46',FA,'A9: 12% ← 82% ← 100%');ev('P13',GR,'G37 يفصل الكذب عن التأسيس')
ev('P19',FA,'الحمل ← الإعالة والوزن');ev('P19',JW,'العمود ← سند العائلة');ev('P25',JW,'jwn يجتمع / Jwn.w أون');ev('P38',FA,'رفع الوجه والذراع');ev('P35',GR,'الكذب بعصفور النقص')
ev('P47',GR,'البيت والمدينة مع grg / المعبد مع smn / يقول مع الكذب / يفعل مع jzf.t');ev('P47',FA,'الذراع مع fꜣi̯ / القلب مع wṯz');ev('P47',JW,'أتوم مع أون / أوزير مع بوصير وأبيدوس');ev('P49',GR,'الكذب ↔ الماعت');ev('P43',FA,'fꜣi̯ يحمل / ṯzi̯ ينهض')
lk(GR,'r870488','opposite','text','الكذب والماعت: 26 / 0.7');lk(GR,'r864728','contrast','text','يؤسّس ≠ يثبّت');lk(GR,'r870593','opposite','text','المؤسَّس لا يُدمَّر');lk(GR,'r878120','construction','text','آمون أسّس البلاد');lk(GR,'r870692','construction','text','الشبكة والحطّ');lk(GR,'r863291','construction','inf','أكاذيب طويلة')
lk(FA,'r873815','contrast','text','يحمل ≠ ينهض');lk(FA,'r870488','construction','text','يزن الماعت');lk(FA,'r877331','construction','text','يحمل الريح');lk(FA,'r863897','construction','text','الذراع تحمل');lk(FA,'r866180','construction','text','ارفع وجهك');lk(FA,'r871646','construction','text','حملتك فاحملها');lk(FA,'r870665','construction','inf+','الكفّة تحمل');lk(FA,'r863291','parallel','form','F40 في الهيبة')
lk(JW,'r872528','contrast','inf+','سند ≠ دوام');lk(JW,'r871616','construction','text','اجتمعوا في أون');lk(JW,'r867293','construction','text','القضاء في أون')
# —— إعادة النظر في القديمة
for uid,(why,adds,reps,hyps,qs,verdict,summ) in rethink.R.items():
    q(K.start,uid);sid=json.load(open('analysis/status.json'))['s'][uid]['session'];f=f'analysis/records/{uid}/current.md';s=open(f).read()
    for a,b in reps: assert s.count(a)==1,(uid,a);s=s.replace(a,b)
    if '## اكتشافات بين الكلمات\n' in s:
        i=s.index('## اكتشافات بين الكلمات\n');j=s.index('\n## ',i+5);end=s.find('<!-- /عرض -->',i);j=min(j,end) if end>0 else j
        s=(s[:j].rstrip()+'\n'+'\n'.join(adds)+'\n'+s[j:]) if adds else s
    else:
        assert uid=='r866909';j=s.index('## العلامة 𓋹');s=s[:j]+'## اكتشافات بين الكلمات\n'+'\n'.join(adds)+'\n\n'+s[j:]
    s=re.sub(r'^> آخر تحديث:.*$',f'> آخر تحديث: الجلسة {sid}.',s,count=1,flags=re.M)
    s=re.sub(r'(\| الحالة \| مدروس \()(?:الجلسة الأولى|آخر جلسة [\d-]+)',lambda m:m.group(1)+f'آخر جلسة {sid}',s,count=1)
    open(f,'w').write(s)
    out=[f'# جلسة {sid} — {K.name(uid)} ({uid}) — إعادة نظر بالربط المستمر\n','## سبب الجلسة','أدلة جديدة من: '+why+'.\n','## روابط جديدة (مع الدليل)',*(adds or ['- '+b for _,b in reps]),'','## اختبار الروابط القديمة',verdict,'','## الفرضيات',*(['- %s ← %s: %s'%(h[0],GA[h[1]],h[2]) for h in hyps] or ['لا تغيير في الدرجات.']),'','## نتيجة الجلسة',summ+'.']
    open(f'analysis/records/{uid}/sessions/{sid}.md','w').write('\n'.join(out)+'\n')
    for h in hyps: q(K.hyp,uid,h[0],h[1],h[2],sid,h[3])
    sidof[uid]=sid
for uid,d in content.D.items(): q(K.close,uid,sidof[uid],d['summ'])
for uid,v in rethink.R.items(): q(K.close,uid,sidof[uid],v[6],False,[v[0]])
print('ok',len(sidof))
