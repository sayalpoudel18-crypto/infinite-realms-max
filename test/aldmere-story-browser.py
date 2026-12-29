"""Actual guest conversations with two distinct saved outcomes."""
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
  for route in ['Use my key to go home','Break the seal to free the heroes']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];api=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=p4',wait_until='domcontentloaded',timeout=60000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
   expect(f).to_be_enabled(timeout=30000)
   def ask(line,answer):
    count=p.locator('.gm').count();before=sub.text_content()
    f.fill(line);p.locator('#send').click();expect(p.locator('.gm')).to_have_count(count+1,timeout=30000)
    expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_have_value('');expect(sub).to_have_text(before)
   ask('Why was I summoned?','do not yet know who arranged it')
   ask('What happened to the other hero?','No evidence of his fate')
   ask('What is this key for?','two different keys')
   ask('Can I go home?','no established crossing home')
   ask('Ask Quill why he is helping me','nineteen days')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Ask him why','never saw him cross')
   ask('Do I have to obey the guild?','no guild membership requirement')
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 1',timeout=30000)
   ask('What does this key mean?','mark on Quill’s worn key')
   for i in range(2,10):
    if p.locator('#action-choices .pick').first.inner_text()=='Use my key to go home':break
    p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn '+str(i),timeout=30000)
   ask('Are the heroes alive?','alive and held in the gate')
   ask('Can we save everyone and go home?','road home closes for everyone')
   p.locator('#action-choices .pick').filter(has_text=route).click()
   expect(gm).to_contain_text('You got home.' if route.startswith('Use') else 'missing heroes step onto Aldmere',timeout=30000)
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('What happened to the other hero?','later fate is unknown' if route.startswith('Use') else 'walked out into Aldmere')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not api,(errors,api)
   c.close()
  print(engine,'normal questions, two keys, reload follow-up, both endings; no network API',flush=True)
