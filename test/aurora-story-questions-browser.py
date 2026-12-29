"""Guest UI: Silent Station factual questions, Kai's follow-up and real rescue ending."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','webkit')
with sync_playwright() as pw:
 opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
 if base.startswith('https:') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
 with getattr(pw,engine).launch(**opts) as b:
  for ending,outcome in [('Call the station tug for a private rescue','blanket numbers'),('Send the full report to independent rescue','names are in the report')]:
   profile=dict(pw.devices['iPhone 13']) if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
   if base.startswith('https:') and os.getenv('HTTPS_PROXY'):profile['ignore_https_errors']=True
   c=b.new_context(**profile);p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(base+'/?play=p12',wait_until='domcontentloaded',timeout=60000)
   expect(p.get_by_text('Browser-only playtest · v0.9.135-local.2',exact=True)).to_be_visible()
   f=p.get_by_label('Your message');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   def send(s,match):
    f.fill(s);p.get_by_role('button',name='Send',exact=True).click();expect(f).to_have_value('');expect(f).to_be_enabled();expect(gm).to_contain_text(match)
   send('What happened here?','lights are returning');expect(sub).to_contain_text('Turn 0')
   send('Is anyone alive?','do not yet know who is alive')
   send('Ask Kai what happened','Kai says')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   send('Ask him why','I stayed because I cannot ignore that sound');expect(sub).to_contain_text('Turn 0')
   p.get_by_role('button',name='Inspect the logs on the Command Deck',exact=True).click();expect(sub).to_contain_text('Turn 1')
   send('What do the logs mean?','senior code')
   for i in range(6):
    if p.get_by_role('button',name=ending,exact=True).count():break
    p.locator('.sug .pick').first.click();expect(f).to_be_enabled()
   expect(p.get_by_role('button',name=ending,exact=True)).to_be_visible()
   send('Is anyone alive?','not been rescued yet')
   send('Can I save the passengers without exposing their names?','full passenger list')
   p.get_by_role('button',name=ending,exact=True).click();expect(f).to_be_enabled()
   send('Is anyone alive?',outcome)
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000);expect(gm).to_contain_text(outcome)
   assert not errors,errors
   assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
   c.close()
   print(engine,ending,'passed',flush=True)
