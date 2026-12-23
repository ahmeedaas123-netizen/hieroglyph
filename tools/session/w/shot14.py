from playwright.sync_api import sync_playwright
import sys,json
d=json.load(open('/home/claude/hieroglyph/deep.json'))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1.5);err=[]
    pg.on('pageerror',lambda e:err.append(str(e)[:200]))
    pg.goto('http://localhost:8123/index.html');pg.wait_for_timeout(9000)
    pg.evaluate("""()=>new Promise((ok,no)=>{var s=document.createElement('script');s.src='analyzer.js?v=1';s.onload=ok;s.onerror=no;document.body.appendChild(s)})""")
    U=['r871478','r864098','r871013','r864728','r872528','r864107','r870986','r870488','r873941','r867248','r873623','r865883','r870530','r863279','r870563','r870593','r871526','r866216','r867194','r871646']
    for u in U:
        pg.evaluate("i=>window.__HDAN.open(i)",int(d['units'][u]['main']) if str(d['units'][u]['main']).isdigit() and False else d['units'][u]['main']);pg.wait_for_timeout(2500)
        t=pg.evaluate("()=>{var e=[...document.querySelectorAll('.andeep')].pop();return e?[e.innerText.slice(0,70),e.innerText.length,/\\{\\{|\\*\\*|<!--/.test(e.innerText),e.scrollWidth-e.clientWidth]:null}")
        print(u,t)
        if u in('r871478','r864098','r871013'):
            pg.evaluate("()=>[...document.querySelectorAll('.andeep')].pop().scrollIntoView()");pg.wait_for_timeout(500);pg.screenshot(path=f'/home/claude/w/{u}.png')
            pg.evaluate("()=>{var e=[...document.querySelectorAll('.andeep .rh')].filter(x=>/اكتشافات|العلامة/.test(x.textContent))[0];e&&e.scrollIntoView()}");pg.wait_for_timeout(400);pg.screenshot(path=f'/home/claude/w/{u}b.png')
    print('errors',err);b.close()
