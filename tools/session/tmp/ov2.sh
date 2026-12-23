bash /tmp/ov.sh $* > /tmp/ov1; python3 - <<'E'
import re
out=[]
for l in open('/tmp/ov1',errors='ignore'):
    m=re.match(r'(   \d+ \(.*?\)) (.*?)\| (.*)',l)
    out.append((m[1]+' '+m[3][:100]) if m else l.rstrip()[:300])
print('\n'.join(out)[:24000])
E
