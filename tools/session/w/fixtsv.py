import subprocess,json
R='/home/claude/hieroglyph/';p='tools/session/missing_lessons.tsv'
L=subprocess.check_output(['git','-C',R,'show','HEAD:'+p],text=True).rstrip('\n').split('\n')
a=[];b=[]
for l in L[1:]:
    f=l.split('\t')
    if f[1]=='GPbwmBnlydc': f[0]='نشيد فقط بلا شرح'
    elif f[0]=='فيديو ناقص': f[0]='لا نص له في يوتيوب'
    (b if f[0]=='لا نص له في يوتيوب' else a).append('\t'.join(f))
open(R+p,'w').write('\n'.join([L[0]]+b+a)+'\n')
from collections import Counter;print(Counter(x.split('\t')[0] for x in b+a),len(L)-1)
c=R+'tools/session/CONTINUE.md';s=open(c).read()
i=s.index('التالي: ',s.index('«كمل» = '));j=s.index('في كل دفعة حدّث',i)
s=s[:i]+'التالي: انتهى فحص كل المقاطع القديمة واحدًا واحدًا (28/12/2026)؛ الباقي في missing_lessons.tsv بلا نص في يوتيوب، ولا يُقرأ إلا إذا أرسل المستخدم نصه أو تسجيله. '+s[j:]
open(c,'w').write(s)
o={x['k']:x for x in json.load(open('/tmp/old.json'))['roots']};n={x['k']:x for x in json.load(open(R+'rashid_roots.json'))['roots']}
print(len(o),len(n),'changed',[k for k in o if n.get(k)!=o[k]],'new',[n[k] for k in n if k not in o])
