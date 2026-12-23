import sys;sys.path.insert(0,'/home/claude/hieroglyph')
from tools.lab import *
from tools.lab import _ST,_K
TT=lambda i:R[i][5] if len(R[i])>5 else ''
def A(n,a,b):
    d=assoc(a,b);print(' ~',n,d['obs'],'/',d['exp'],'x',d['x'],'z',d['z'],d['حكم'])
def D(l,s): print(l,BY[l]['t'],{p:(n,{k:v for k,v in q.items() if v}) for p,(n,q) in dated(l,s).items()})
def has(x,p): return {i for i in uniq(x) if re.search(p,TT(i))}
RD=['550232','180690','857575','180700','180870','180750','180800'];DS='180850'
print([(i,BY[i]['t'],BY[i].get('a','')[:30],ATT[i]) for i in BY if ATT.get(i,0)>6 and re.search('أحمر|حمراء',BY[i].get('a','')or'')])
print([(i,BY[i]['t'],BY[i].get('a','')[:30],ATT[i]) for i in BY if ATT.get(i,0)>25 and re.search('صحراء|أسود|مصر \(|يكره|يشتهي|يتوق|يرغب|يمدح',BY[i].get('a','')or'')])
for n,b in(('ḥḏ','re:(^| )ḥḏ'),('wꜣḏ','re:(^| )wꜣḏ'),('km','re:(^| )km( |\.|$)'),('Stẖ','re:St[šẖḫ]|St(,j|j)?( |$)'),('jr.t eye','re:(^| )jr,t'),('ḥr face','re:(^| )ḥr =|(^| )ḥr,'),('jb','23290'),('sḏ.t','re:sḏ,t|nsr|ḫ,t'),('znf','re:znf'),('ṯms','re:ṯ?t?ms')):A('red×'+n,['550232','180690','857575','180700'],b)
go('angry red',has(RD,'غضب|غاضب|شرس|عدواني'),14,130);go('red eyes',S(['550232','180690'])&S('re:jr,t'),12,120);go('crown',['180830'],19,110);go('desert',DS,18,130);go('pot',['180820'],16,130);go('sdšr/fire',['149970','180840','180860','853080','180680','854858'],9,130);go('blood',['180870'],16,110);go('Seth red',S(RD)&S('re:St[šẖḫ]'),6,130)
go('med colour',S(['857575','180700','180690'])&{i for i in range(len(R)) if _ST[i][1]=='med'},14,130)
KM=[i for i in BY if BY[i]['t']=='Km.t' and ATT.get(i,0)>50];HA=[i for i in BY if BY[i]['t']=='ḫꜣs.t' and ATT.get(i,0)>50];print(KM,HA)
A('dšr.t×Km.t',DS,KM);A('ḫꜣs.t×Km.t',HA,KM);A('ḫꜣs.t×ḏw',HA,'re:(^| )ḏw');A('dšr.t×tꜣ',DS,'re:(^| )tꜣ( |$)')
for l in('550232','180690','180850'):D(l,['G27','D46','A19','Z5','N25','T14','A24','G37'])
import unicodedata
print(collections.Counter(g for s,p,r in occ('550232') for g in [glyph(s,p)] if g).most_common(12))
print(dated('180830',['S3','S5','I12','G27','D46']))
