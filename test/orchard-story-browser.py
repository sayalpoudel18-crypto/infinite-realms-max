"""Fresh player natural questions, real failed attempt, recovery and two distinct outcomes."""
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
  for route in ['Warm the orchard for the fair','Keep the seed sacks warm']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];api=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=p8',wait_until='domcontentloaded',timeout=60000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
   expect(f).to_be_enabled(timeout=30000)
   def ask(line,answer):
    before=sub.text_content()
    f.fill(line);p.locator('#send').click();expect(gm).to_contain_text(answer,timeout=30000)
    expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_have_text(before)
   ask('Why is my orchard frozen?','Nuri admitted borrowing')
   ask('Ask Nuri why they took the warmth','put the warmth back')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Ask them why','guessed wrong')
   ask('What is the seed for?','in your inventory')
   ask('Can I plant the seed?','no established way to plant')
   ask('Show my inventory','Warm apple seed')
   ask('What happens if I miss the fair?','no hidden turn deadline')
   ask('Can I warm a frozen pear?','1 turn and 2 energy')
   f.fill('Try warming a frozen pear');p.locator('#send').click();expect(sub).to_contain_text('Turn 1',timeout=30000);expect(gm).to_contain_text('pear cannot be saved')
   ask('Show my stats','Energy: 98/100')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Did I try warming a frozen pear?','fruit stayed spoiled')
   ask('Try warming a frozen pear','already tried')
   f.fill('Rest');p.locator('#send').click();expect(sub).to_contain_text('Turn 2',timeout=30000);expect(gm).to_contain_text('Energy: 100/100')
   for i in range(3,12):
    if p.locator('#action-choices .pick').first.inner_text()=='Warm the orchard for the fair':break
    p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn '+str(i),timeout=30000)
   ask('Can I save the orchard?','only one store of warmth')
   p.locator('#action-choices .pick').filter(has_text=route).click()
   expect(gm).to_contain_text('seed in the wool has frozen' if route.startswith('Warm') else 'three farmers carry a sack each',timeout=30000)
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('What happens if I miss the fair?','valley’s seed froze' if route.startswith('Warm') else 'won no ribbon')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not api,(errors,api);c.close()
  print(engine,'ordinary questions, physical seed, actual failed pear warming, rest recovery, both endings and reload; no network API',flush=True)
