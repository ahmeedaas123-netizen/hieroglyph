import json,base64,io,cv2,numpy as np
S='/home/claude/rashid/roots/'
d=json.load(open(S+'roots_rashid.json'))
# notes: only where the dictionary's meaning for the same signs clearly differs
N={'sr1':'تنبيه: «hide» في القاموس معناها هنا جلد الحيوان أو الشعر، وليس الإخفاء.',
'yaa':'تنبيه: القاموس يعطي هذه العلامات معنى «غسل»، وليس الاشمئزاز.',
'shw':'تنبيه: القاموس يعطي هذه العلامات معنى الشمس وضوئها، لا «show» الإنجليزية.',
'db':'تنبيه: القاموس يعطي هذه العلامات معنى الخياطة وسد الشقوق، لا الإغلاق عمومًا.',
'al':'تنبيه: العلامة الثانية في الرسم (V28) صوتها ح في القاموس، لا لام.',
'athr':'تنبيه: القاموس يعطي هذه العلامات معنى مقياس مسافة.'}
L=[]
for x in d['with_drawing']:
    im=cv2.imread(S+x['drawing']); h,w=im.shape[:2]; k=min(1,440/w,150/h)
    if k<1: im=cv2.resize(im,(round(w*k),round(h*k)),interpolation=cv2.INTER_AREA)
    ok,b=cv2.imencode('.webp',im,[cv2.IMWRITE_WEBP_QUALITY,82])
    y=dict(k=x['id'],r=x['root'],m=x['meaning'],f=x['from_word'],p='data:image/webp;base64,'+base64.b64encode(b).decode(),w=im.shape[1],h=im.shape[0])
    rd=[v for v in x['readings'] if v and v!=x['root']]
    if rd: y['v']=rd
    if x['codes'] and x['codes_status'] in('ok','source'): y['g']=x['codes']
    if x['english']: y['e']=x['english']
    if x['codes_status']=='source': y['gs']=1
    if x['id'] in N: y['n']=N[x['id']]
    L.append(y)
for i,x in enumerate(d['text_only']): L.append(dict(k='t%d'%i,r=x['root'],m=x['meaning'],f=x['from_word']))
assert len(L)==235
# the user's own list: every line kept as its own entry, in his words; d = dictionary entry with the same sound and meaning
exec(open('/home/claude/rashid/list/pick.py').read())
# drawn only where BOTH the sound and the meaning clearly agree; partial or sound-shifted matches stay as text
for n in (695,422,715,468,99,65,251,36,284,61,101,73,74,89,141,253,254,344,363,499,560,576,611,680,706,7,269): P.pop(n)
P.update({8:'9991137',38:'146200',92:'9975322',93:'9975322',492:'101880',706:'9975926',316:'81650',670:'9403230',713:'9400860',708:'9918094',705:'100730',685:'9401213',679:'78470',611:'80800',32:'97250',170:'9401087',523:'9918664',224:'54190',38:'146200',547:'9404496',483:'9401623',613:'127960',726:'158720',597:'9424728',251:'90880',689:'9401361',632:'119590',176:'9404078',74:'9411351',550:'24080',756:'172000',79:'137580',54:'91770',413:'109620',107:'162420',681:'9419889',155:'9408242',74:'9912655',75:'9967716',254:'9900218',295:'9416900',325:'9411294',512:'9402386',508:'290',454:'43410',438:'182220',473:'9417250'})
U=json.load(open('/home/claude/rashid/list/list.json'))
for x in U:
    y=dict(k='u%d'%x['n'],r=x['r'],m=x['m'].strip(' -/'),u=1)
    if x['n'] in P: y['d']=P[x['n']]
    L.append(y)
print(len(U),sum('d' in y for y in L))
L+=json.load(open('/home/claude/hieroglyph/tools/session/roots_video.json'))   # roots taken from the video lessons
V=dict(t9='9975322',t12='9401931',t32='9921042',t33='9400752',t42='172010',t72='161170',t75='9410817',t76='9977701',t77='9987787',t78='9919330',t81='9404477',t82='9404073',t87='9910363',
       t38='9973281',v3='9404073',v10='42350',v12='9408674',v13='9980441')
# the user asked (2026-12-28) for the dictionary's own drawing instead of the hand-drawn picture
# (28/12/2026) second pass over every undrawn root: sound (with the user's interchange table) and meaning both agree, each read one by one
V.update(json.load(open('/home/claude/hieroglyph/tools/session/roots_match2.json')))
IMG2D={'a':'9410773'}
for y in L:
    if y['k'] in V: y['d']=V[y['k']]
    if y['k'] in IMG2D:
        for z in('p','w','h'): y.pop(z,None)
        y['d']=IMG2D[y['k']]
    if y['k']=='v7':   # the same root and the same drawing as Rashid's own image of ذا
        q=[z for z in L if z['k']=='dha'][0]; y.update(p=q['p'],w=q['w'],h=q['h'])
    if y['k']=='v66':  # قتورا: the same word as Rashid's own image
        q=[z for z in L if z['k']=='qtwra'][0]; y.update(p=q['p'],w=q['w'],h=q['h'])
# (28/12/2026, the user) clear drawings instead of the old pictures: s = exactly the same signs, checked one by one against each picture
import re,unicodedata
def _ch(c):
    m=re.fullmatch(r'([A-Z][a-z]?)(\d+)([A-Z]?)',c); return unicodedata.lookup('EGYPTIAN HIEROGLYPH %s%03d%s'%(m[1].upper(),int(m[2]),m[3]))
SG=json.load(open('/home/claude/hieroglyph/tools/session/roots_signs.json'))
for y in L:
    if y['k'] in SG and 'p' in y:
        for z in('p','w','h','g','gs'): y.pop(z,None)
        y['s']=''.join(_ch(c) for c in SG[y['k']].split('-'))
for y in L:   # the dictionary draws this whole word itself (O51A)
    if y['k']=='prskhrw1':
        for z in('p','w','h','g','gs'): y.pop(z,None)
        y['d']='9916636'; y['o']=1   # o: lesson drawing, keeps its place before the later spellings
print('drawn',sum('d' in y or 'p' in y or 's' in y for y in L),'of',len(L),'pictures left',[y['k'] for y in L if 'p' in y])
assert len({x['k'] for x in L})==len(L)
json.dump(dict(src=['رشيد أبوزيد','قائمة المستخدم'],roots=L),open('rashid_roots.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
