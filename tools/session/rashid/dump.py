from playwright.sync_api import sync_playwright
import json
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_page()
    pg.goto('http://localhost:8123/index.html');pg.wait_for_function("()=>window.__HD&&__HD.ready()",timeout=90000);pg.wait_for_timeout(3000)
    r=pg.evaluate("()=>__HD.all().filter(r=>r.g||r.h).map(r=>[r.i,r.t||'',r._pa||'',r._xa||'',r.g||'',__HD.effAr(r)||'',r.e||'',r.n||0])")
    json.dump(r,open('dict.json','w'),ensure_ascii=False);print(len(r),r[:3],r[90000:90003]);b.close()
