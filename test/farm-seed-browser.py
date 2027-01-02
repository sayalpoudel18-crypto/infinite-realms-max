"""Guest play: reserve the actual seed, reload, and finish both routes."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
with sync_playwright() as pw:
 opts={'proxy':{'server':os.environ['HTTPS_PROXY']}} if base.startswith('https://') and os.getenv('HTTPS_PROXY') else {}
 with pw.webkit.launch(**opts) as browser:
  for end in ['Warm the orchard for the fair','Keep the seed sacks warm']:
   config={'viewport':{'width':1440,'height':900}} if os.getenv('DESKTOP') else {**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568}}
   if opts:config['ignore_https_errors']=True
   c=browser.new_context(**config);p=c.new_page();errors=[]
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(base+'/?play=p8',wait_until='domcontentloaded',timeout=90000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=60000)
   def ask(q,answer):
    turn=sub.inner_text();f.fill(q);p.locator('#send').click()
    expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled();expect(f).to_have_value('');expect(sub).to_have_text(turn)
   ask('Where is my apple seed?','in your inventory')
   ask('Can I reserve the apple seed for spring?','Finish looking for the warmth')
   for _ in range(12):
    if p.get_by_role('button',name='Reserve the apple seed for spring',exact=True).count() or p.get_by_role('button',name='Go to Farm Orchard',exact=True).count():break
    p.locator('#action-choices .pick').first.click();expect(f).to_be_enabled(timeout=30000)
   else:raise AssertionError('Seed action unavailable')
   btn=p.get_by_role('button',name='Reserve the apple seed for spring',exact=True)
   if not btn.is_visible():
    p.get_by_role('button',name='Go to Farm Orchard',exact=True).click()
   expect(btn).to_be_visible();btn.click();expect(gm).to_contain_text('He wraps it',timeout=30000);expect(f).to_be_enabled()
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=60000)
   ask('Where is my apple seed?','Nuri has the wrapped apple seed')
   ask('Accept a warm apple seed','already has your seed')
   ask('Show my inventory','Your inventory')
   expect(gm).not_to_contain_text('Warm apple seed ×1')
   ask('Reserve the apple seed for spring','already completed')
   p.get_by_role('button',name=end,exact=True).click();expect(gm).to_contain_text('apple seed',timeout=30000)
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth') and not errors,errors
   c.close()
  print('PASS both seed-reservation endings, inventory, reload, questions',flush=True)
