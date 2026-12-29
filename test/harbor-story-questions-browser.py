"""Guest UI: Neon Harbor questions, actual clue four and each explicit ending."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','webkit')
with sync_playwright() as pw:
 opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
 if base.startswith('https:') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
 with getattr(pw,engine).launch(**opts) as b:
  for ending,title,outcome in [('Trade the order for Toma’s release','One on the Launch','only worker released'),('Publish the transfer order','Seven at Sunrise','all six other workers came ashore')]:
   profile=dict(pw.devices['iPhone 13']) if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
   if base.startswith('https:') and os.getenv('HTTPS_PROXY'):profile['ignore_https_errors']=True
   c=b.new_context(**profile);p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(base+'/?play=p13',wait_until='domcontentloaded',timeout=60000)
   expect(p.get_by_text('Browser-only playtest · v0.9.136-local.2',exact=True)).to_be_visible()
   f=p.get_by_label('Your message');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   def send(s,match):
    f.fill(s);p.get_by_role('button',name='Send',exact=True).click();expect(f).to_have_value('');expect(f).to_be_enabled();expect(gm).to_contain_text(match)
   send('Where is my brother?','missed two nights');expect(sub).to_contain_text('Turn 0')
   send('Ask Sam what happened to my brother','Sam says')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   send('Ask him why','taught me to read the harbor marks');expect(sub).to_contain_text('Turn 0')
   p.get_by_role('button',name='Search the scene for overlooked details',exact=True).click();expect(sub).to_contain_text('Turn 1');expect(gm).to_contain_text('receipt under Toma')
   send('What does the receipt mean?','not a passenger')
   send('Go to the quarantine pier','not an open travel destination');expect(sub).to_contain_text('Turn 1')
   narrations=[]
   for turn in range(2,8):
    p.locator('.sug .pick').first.click();expect(sub).to_contain_text('Turn '+str(turn));expect(f).to_be_enabled()
    narrations.append(gm.inner_text())
    if p.get_by_role('button',name=ending,exact=True).count():break
   expect(gm).to_contain_text('Toma only');expect(gm).to_contain_text('morning launch')
   assert all(a!=b for a,b in zip(narrations,narrations[1:])),narrations
   expect(p.get_by_role('button',name=ending,exact=True)).to_be_visible()
   send('Can I save everyone tonight?','only Toma comes home')
   send('What happens if I publish the transfer order?','You have not chosen either route')
   p.get_by_role('button',name=ending,exact=True).click();expect(gm).to_contain_text(title)
   send('Is Toma alive?',outcome)
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000);expect(gm).to_contain_text(outcome)
   assert not errors,errors
   assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
   c.close();print(engine,title,'passed',flush=True)
