# bash go.sh NN MM قديم جديد "رسالة" "المرشّح التالي" : يحدّث CONTINUE وينسخ أدوات الجلسة ثم يشغّل rnd.sh
cd /home/claude/w
python3 - "$@" <<'P'
import sys,re,json,glob
n,m,o,b,msg,nx=sys.argv[1:7]
p='/home/claude/hieroglyph/tools/session/CONTINUE.md';s=open(p).read()
nb=str(int(b)+100);k=len(json.load(open('/home/claude/hieroglyph/deep.json'))['units'])+3
s=re.sub(r'^- \d+ وحدة مدروسة.*$',f'- {k} وحدة مدروسة، بناء `{b}`، آخر ملفات: content{n} / rethink{m} / ev{m}. التالي: **content{int(n)+1} / rethink{int(m)+1} / ev{int(m)+1}**، والبناء {b} → {nb} (زد 100 كل جولة).',s,flags=re.M)
s=re.sub(r'^- المرشّح التالي:.*$',f'- المرشّح التالي: {nx}. البقية من `python3 -W ignore tools/priority.py | tail -30`.',s,flags=re.M)
s=re.sub(r'آخر نسخة `[^`]*` \(','(',s)
open(p,'w').write(s)
P
S=/home/claude/hieroglyph/tools/session/w
rm -f $S/content1[0-9][0-9].py $S/rethink1[0-9][0-9].py $S/ev1[0-9][0-9].py
for i in $1 $(($1-1)); do cp content$i.py $S/; done; for i in $2 $(($2-1)); do cp rethink$i.py ev$i.py $S/; done; cp go.sh $S/
timeout 590 bash rnd.sh $1 $2 $3 $4 "$5" 2>&1 | tail -4 | cut -c1-560
