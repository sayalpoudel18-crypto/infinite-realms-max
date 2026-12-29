"""Actual guest conversation and both endings; no state mutation on questions."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','chromium')
with sync_playwright() as pw:
 opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
 if base.startswith('https://') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
 with getattr(pw,engine).launch(**opts) as b:
  cfg={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}} if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
  if 'proxy' in opts:cfg['ignore_https_errors']=True
  for route in ['Read the decree at the gate','Cut the names from the seal']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];api=[]
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=p3',wait_until='domcontentloaded',timeout=60000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
   expect(f).to_be_enabled(timeout=30000)
   def ask(line,answer):
    n=p.locator('.gm').count();before=sub.text_content()
    f.fill(line);p.locator('#send').click();expect(p.locator('.gm')).to_have_count(n+1,timeout=30000)
    expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_have_value('');expect(sub).to_have_text(before)
   ask('Why am I the villainess?','not established what happened')
   ask('Am I going to die?','does not establish that you will die')
   ask('Can I leave the duchy?','chalk prevents you crossing')
   ask('Ask Pera why she is helping me','sister Petra')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Ask her why','draw a flower')
   ask('What does the signature mean?','not established whether you signed')
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 1',timeout=30000)
   ask('What does the signature mean?','copied your signature without consent')
   for i in range(2,10):
    if p.locator('#action-choices .pick').first.inner_text()== 'Read the decree at the gate':break
    p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn '+str(i),timeout=30000)
   ask('Can we save everyone?','Both plans free the captives')
   p.locator('#action-choices .pick').filter(has_text=route).click()
   expect(gm).to_contain_text('Your sentence is struck out' if route.startswith('Read') else 'your sentence stays on the books',timeout=30000)
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Can I leave the duchy?','sentence was struck out' if route.startswith('Read') else 'sentence remained')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not api,(errors,api)
   c.close()
  print(engine,'actual guest questions, composer clear, both endings and reload',flush=True)
