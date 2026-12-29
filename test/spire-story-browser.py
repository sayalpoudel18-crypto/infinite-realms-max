"""Real guest questions, purchased rescue equipment, no accidental ending."""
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
  for route in ['Challenge Rank-One Hunter Kael on the Training Floor','File the results with the council']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];api=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=p5',wait_until='domcontentloaded',timeout=60000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
   expect(f).to_be_enabled(timeout=30000)
   def ask(line,answer):
    n=p.locator('.gm').count();before=sub.text_content()
    f.fill(line);p.locator('#send').click();expect(p.locator('.gm')).to_have_count(n+1,timeout=30000)
    expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_have_value('');expect(sub).to_have_text(before)
   ask('What rank am I?','no established numerical hunter rank')
   ask('Ask Rex why he is helping me','brother has not come down')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Ask him why','could not sit here and wait')
   ask('Can I climb the tower?','not a hidden turn deadline')
   ask('Can I take the rope?','not an item you can detach')
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 1',timeout=30000)
   ask('Can we buy a spare rescue sling?','3 in-game gold and 2 energy')
   p.get_by_role('button',name='Buy a spare rescue sling',exact=True).click();expect(sub).to_contain_text('Turn 2',timeout=30000);expect(gm).to_contain_text('Spare rescue sling ×1');expect(gm).to_contain_text('+1 Rex trust')
   ask('Show my stats','Gold: 47');expect(gm).to_contain_text('Energy: 98/100')
   ask('Did we buy a spare rescue sling?','in your inventory')
   ask('Buy a spare rescue sling','already prepared')
   for i in range(3,12):
    if p.locator('#action-choices .pick').first.inner_text().startswith('Challenge Rank-One Hunter'):break
    p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn '+str(i),timeout=30000)
   ask('Can I climb the tower?','restore everyone at the next bell')
   p.locator('#action-choices .pick').filter(has_text=route).click()
   expect(gm).to_contain_text('no rescue has yet been recorded',timeout=30000)
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Did we rescue Rex’s brother?','not recorded a rescue' if route.startswith('Challenge') else 'still no word')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not api,(errors,api)
   c.close()
  print(engine,'normal questions, purchase actual gold/energy/trust, both distinct endings and reload, zero API calls',flush=True)
