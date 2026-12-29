"""Real guest role questions before/after a clue; optional short hosted run."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','webkit')
kw={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
if base.startswith('https:') and os.getenv('HTTPS_PROXY'):kw['proxy']={'server':os.environ['HTTPS_PROXY']}
worlds=[('v','noble house','Inspect the engagement contract'),('p3','Elara','Inspect the summoning circle'),('h','Outer Sect disciple','Investigate my spirit roots'),('s','survey ship Horizon','Analyze the signal'),('p7','Yuki','Check the pantry shelves in the Shop Kitchen')]
if base.startswith('https:'):worlds=worlds[:2]
with sync_playwright() as pw,getattr(pw,engine).launch(**kw) as b:
 for world,role,first in worlds:
  cfg=pw.devices['iPhone 13'] if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
  if base.startswith('https:') and os.getenv('HTTPS_PROXY'):cfg={**cfg,'ignore_https_errors':True}
  ctx=b.new_context(**cfg);p=ctx.new_page();errors=[];api=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
  p.goto(base+'/?play='+world,wait_until='domcontentloaded',timeout=60000)
  f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled(timeout=30000)
  def send(line,phrase,turn,button=False):
   count=p.locator('.gm').count()
   if not button:f.fill(line)
   p.get_by_role('button',name=line if button else 'Send',exact=True).click()
   expect(p.locator('.gm')).to_have_count(count+1,timeout=30000)
   if phrase:expect(p.locator('.gm').last).to_contain_text(phrase)
   expect(p.locator('.sub')).to_contain_text('Turn '+str(turn));expect(f).to_have_value('');expect(f).to_be_enabled()
  send('Who am I?',role,0)
  send(first,None,1,True)
  p.reload(wait_until='domcontentloaded',timeout=60000);expect(f).to_be_enabled(timeout=30000)
  send("What's my role?",role,1)
  if not base.startswith('https:'):
   send('Narrator, remember my name is Arin','Arin',1)
   send('Who am I?','You asked the narrator to call you Arin',1)
   if world=='p3':expect(p.locator('.gm').last).to_contain_text('Elara')
  assert not errors and not api,(errors,api)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  ctx.close();print(engine,world,'role questions, actual clue, reload and composer passed',flush=True)
