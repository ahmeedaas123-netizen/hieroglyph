from playwright.sync_api import sync_playwright
from PIL import Image
import json
L=json.load(open('/home/claude/hieroglyph/rashid_roots.json'))['roots'];exp=sum(('d' in x or 's' in x) and 'p' not in x for x in L)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1.5,service_workers='block').new_page();err=[]
    pg.on('pageerror',lambda e:err.append(str(e)[:200]));pg.on('console',lambda m:m.type=='error' and err.append(m.text[:200]))
    ev=pg.evaluate;pg.goto('http://localhost:8123/index.html');pg.wait_for_function("()=>window.HDRoots&&window.__HD");pg.click('[data-tab=roots]');pg.wait_for_timeout(700);print('early',ev("()=>[__HD.ready(),document.querySelectorAll('.rtc').length,document.querySelectorAll('.rtp2').length]"))
    pg.wait_for_function("()=>__HD.ready()",timeout=90000);pg.wait_for_timeout(1500);print('late',ev("()=>[document.querySelectorAll('.rtc').length,document.querySelectorAll('.rtp2').length]"))
    for i in range(90):ev("()=>{var r=document.getElementById('roots');r.scrollTop=r.scrollHeight}");pg.wait_for_timeout(150)
    print('all',ev("()=>[document.querySelectorAll('.rtc').length,document.querySelectorAll('.rtp2 .hi').length,document.querySelectorAll('.rtp img').length]"),'expected',exp,'over',ev("()=>[...document.querySelectorAll('.rtp2 .hi')].filter(e=>e.scrollWidth>e.parentNode.clientWidth+1).map(e=>e.closest('.rtc').dataset.k)"))
    F=[]
    for i,s in enumerate(('ممنون', 'ودا', 'طه', 'اقرا')):pg.fill('#rtq',s);pg.wait_for_timeout(500);f=f'/home/claude/w/b{i}.png';pg.screenshot(path=f);F.append(f)
    ev("()=>document.documentElement.setAttribute('data-theme','ka')");pg.wait_for_timeout(300);f='/home/claude/w/b4.png';pg.screenshot(path=f);F.append(f)
    print('err',err);b.close()
f=[Image.open(x) for x in F];o=Image.new('RGB',(sum(i.width for i in f),f[0].height));x=0
for i in f:o.paste(i,(x,0));x+=i.width
o.save('/home/claude/w/bc.png')
