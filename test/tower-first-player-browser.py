"""Actual player Tower questions and ordinary upstairs travel, static preview."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','webkit')
kw={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
if base.startswith('https:') and os.getenv('HTTPS_PROXY'):kw['proxy']={'server':os.environ['HTTPS_PROXY']}
with sync_playwright() as pw,getattr(pw,engine).launch(**kw) as b:
 cfg=pw.devices['iPhone 13'] if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
 if base.startswith('https:') and os.getenv('HTTPS_PROXY'):cfg={**cfg,'ignore_https_errors':True}
 ctx=b.new_context(**cfg);p=ctx.new_page();p.set_default_timeout(30000);errors=[];api=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
 p.goto(base+'/?play=t',wait_until='domcontentloaded',timeout=60000);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled(timeout=30000)
 def send(line,phrase,turn,button=False):
  count=p.locator('.gm').count()
  if not button:f.fill(line)
  p.get_by_role('button',name=line if button else 'Send',exact=True).click()
  expect(p.locator('.gm')).to_have_count(count+1,timeout=30000)
  expect(p.locator('.gm').last).to_contain_text(phrase)
  expect(p.locator('.sub')).to_contain_text('Turn '+str(turn));expect(f).to_have_value('');expect(f).to_be_enabled()
 send('What does attempt 100 mean?','other recruits’ bands read 1',0)
 send('How do I get upstairs?','Stairwell Landing',0)
 send('Read the interface log','Ninety-nine earlier attempts',1,True)
 p.reload(wait_until='domcontentloaded',timeout=60000);expect(f).to_be_enabled(timeout=30000)
 send('What does attempt 100 mean?','each ending on floor 7',1)
 send('Ask Iri why my band is different','Your log is your record',1)
 send('Go upstairs?','Stairwell Landing',1)
 send('Go upstairs','Stairwell Landing',2)
 send('Inspect the stairwell wall','Tally marks',3,True)
 send('What does my attempt counter mean?','handwriting',3)
 send('How do I get upstairs?','Floor 2 Gate',3)
 send('Go to Tower Lobby','Tower Lobby',4)
 send('Question Warden Iri','earlier climb',5,True)
 send('Go upstairs','Stairwell Landing',6)
 send('Go upstairs','Floor 2 Gate',7)
 send('Examine the seam in the Floor 2 gate','door marked 0',8,True)
 send('What does attempt 100 mean?','last rewind',8)
 send('Go upstairs?','sealed gate',8)
 send('Open the door marked 0','The Door Marked Zero',9,True)
 p.reload(wait_until='domcontentloaded',timeout=60000);expect(p.locator('.gm').last).to_contain_text('The Door Marked Zero')
 assert not errors and not api,(errors,api)
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print(engine,'Tower counter memory, directions, typed ascent, ending, reload and composer passed',flush=True)
