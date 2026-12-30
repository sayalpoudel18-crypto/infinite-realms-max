"""Fresh court guest, optional paid paper copy, sealed deposit vs keep private."""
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
  for ending in ['court','chancellor']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];network=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:network.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=v',wait_until='domcontentloaded',timeout=90000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   turn=0
   def ask(line,answer):
    f.fill(line);p.locator('#send').click();expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   def action(line,answer):
    global turn
    f.fill(line);p.locator('#send').click();turn+=1;expect(sub).to_contain_text('Turn '+str(turn),timeout=30000);expect(gm).to_contain_text(answer);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('')
   ask('What rank is my family?','rank or title')
   ask('Who am I engaged to?','identity is not established')
   ask('Can I cancel the engagement?','Follow the seal')
   ask('Copy the contract','Inspect the engagement contract first')
   action('Inspect the engagement contract','The seal does not match')
   ask('Can I make a copy of the contract?','2 in-game gold')
   if ending=='chancellor':action('Compare the signature ink','A forger’s ink')
   action('Copy the contract','−2 in-game gold')
   ask('Show my inventory','Marked contract copy ×1')
   ask('Show my stats','Gold: 48')
   ask('Copy the contract','already made')
   if ending=='court':action('Compare the signature ink','A forger’s ink')
   ask('Review my contract copy','ink comparison was not recorded' if ending=='court' else 'ink comparison already known')
   action('Ask Odile to testify' if ending=='court' else 'Keep Odile out of it','writes the time of delivery' if ending=='court' else 'my name stays in this room')
   action('Go to Ballroom Gallery','Ballroom Gallery');action('Listen to the gossip in the gallery','The Chancellor’s courier')
   action('Go to Chancellery Archive','Chancellery Archive');action('Search the Chancellery archive','The land transfer clause')
   if ending=='court':
    action('Go to Court Hearing','Court Hearing')
    ask('Can I deposit the sealed contract copy?','not choose')
    action('Deposit the sealed contract copy','Sealed copy receipt added')
    ask('Show my inventory','Sealed copy receipt ×1')
    ask('Deposit the sealed contract copy','already in the sealed court record')
    ask('Did Odile testify?','has not testified yet')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   summary='lodged under seal' if ending=='court' else 'kept privately'
   ask('Review my contract copy',summary)
   if engine=='webkit':p.locator('#game-menu').click()
   panel=p.locator('[data-panel=journal]')
   if panel.get_attribute('open') is None:panel.locator('summary').click()
   expect(panel).to_contain_text('Marked contract copy: '+summary)
   if engine=='webkit':p.locator('#close-menu').click()
   if ending=='court':
    action('Present the deeds and ink samples to the court','sealed-copy receipt')
    expect(gm).to_contain_text('Odile steps to the docket')
   else:
    action('Go to Ballroom Gallery','Ballroom Gallery')
    action('Confront Chancellor Voss privately','never lodged')
    expect(gm).to_contain_text('witness book')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not network,(errors,network);c.close()
  print(engine,'real copy cost, early vs late ink, deposit/keep, court/private endings, witness preserved, journal and composer, zero network API',flush=True)
