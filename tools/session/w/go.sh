# go.sh content rethink ev oldBuild newBuild "msg"
set -e
cd /home/claude/w; bash fin.sh $1 $2 $3 $4 $5 >/tmp/fin.log 2>&1 || { tail -15 /tmp/fin.log; exit 1; }
grep -E "وحدة|RESTORED" /tmp/fin.log
bash shot.sh $1 $2 2>&1 | tail -3
cd /home/claude/hieroglyph; cp /home/claude/w/content$1.py /home/claude/w/rethink$2.py /home/claude/w/ev$3.py /home/claude/w/words.py tools/session/w/; rm -rf tools/__pycache__
git add deep.json index.html analysis tools/session; git commit -qm "$6"; git push -q origin HEAD:main; git status -sb | head -1
python3 - "$1" "$5" "$2" <<'P'
import re,sys
c,b,rt=sys.argv[1:4];c=int(c);rt=int(rt);p='CONTINUE.md';p='/home/claude/hieroglyph/tools/session/'+p;s=open(p).read()
n=len(__import__('json').load(open('/home/claude/hieroglyph/deep.json'))['units'])
i=s.find('- [الحالة الآن]')
line=f"- [الحالة الآن] المستخدم (30/12): «ما تخلص من كلمة إلا وكل شي مية بالمية، وكمل» (اقرأ كل الشواهد واختبر assoc قبل الكتابة) — تحليل متعمق كلمة كلمة بترتيب tools/priority.py. {n} وحدة، بناء {b}. التالي content{c+1} / rethink{rt+1} / ev{rt+1}. بعد كل كلمة: go.sh ثم تحديث نسخة Claude (index.html وdeep.json) ورسالة قصيرة."
if i>=0: s=s[:i]+line+s[s.index('\n',i):]
else: s=s.replace('\n','\n'+line+'\n',1)
open(p,'w').write(s)
P
cp /home/claude/w/go.sh tools/session/w/; git commit -qam "Update continue notes"; git push -q origin HEAD:main
