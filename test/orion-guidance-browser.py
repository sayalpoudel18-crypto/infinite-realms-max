"""Real guest typed Orion advice, both endings, composer, reload and optional upgrade."""
import os,time
from playwright.sync_api import sync_playwright,expect
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','webkit')
kw={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
if base.startswith('https:') and os.getenv('HTTPS_PROXY'):kw['proxy']={'server':os.environ['HTTPS_PROXY']}
with sync_playwright() as pw,getattr(pw,engine).launch(**kw) as b:
 config=pw.devices['iPhone 13'] if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
 if base.startswith('https:') and os.getenv('HTTPS_PROXY'):config={**config,'ignore_https_errors':True}
 ctx=b.new_context(**config);p=ctx.new_page();errors=[];api=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
 p.goto(base+'/?play=s',wait_until='domcontentloaded',timeout=60000)
 f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
 def send(line,phrase):
  n=p.locator('.gm').count();f.fill(line);p.get_by_role('button',name='Send',exact=True).click()
  expect(p.locator('.gm')).to_have_count(n+1);expect(p.locator('.gm').last).to_contain_text(phrase);expect(f).to_have_value('');expect(f).to_be_enabled()
 def reload():
  p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled()
 if os.getenv('VERIFY_UPGRADE')=='1':
  send('Analyze the signal','doesn’t prove when')
  open('/tmp/irm130-stable-ready','w').close()
  for _ in range(240):
   if os.path.exists('/tmp/irm130-stable-go'):break
   time.sleep(1)
  else:raise AssertionError('No alias update')
  reload();expect(p.locator('.sub')).to_contain_text('Turn 1')
 else:
  send('Ask the navigator what happened','too perfect')
  send('Why?','star keeps sliding')
  send('What should we do?','Analyze the signal here first')
  expect(p.locator('.sub')).to_contain_text('Turn 0')
  send('Ask Eun what we should do next','keep watch')
  send('Analyze the signal','doesn’t prove when')
 send('What should I do now?','Go to the signal lab')
 send('Go to Signal Lab','Signal Lab')
 reload();send('Ask HORIZON what should we do?','Run a voiceprint analysis here')
 expect(p.locator('.sub')).to_contain_text('Turn 2')
 if not os.getenv('SMOKE'):
  send('Run a voiceprint analysis in the lab','99.8%')
  send('What should we do next?','Return to the bridge')
  send('Go to bridge','Bridge')
  send('Check the navigation chart','no thruster burn')
  send('What should we do?','Go to the cargo hold')
  send('Go to cargo hold','Cargo Hold')
  send('What next?','Examine the survey beacons here')
  send('Examine the survey beacons in the cargo hold','same loop')
  send('What now?','Neither choice has been made')
  expect(p.locator('.sub')).to_contain_text('Turn 7')
  send('Destroy the Orion beacon','The Silenced Beacon')
  reload();expect(p.locator('.gm').last).to_contain_text('The Silenced Beacon')
 assert not errors and not api,(errors,api)
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print(engine,'Orion guest advice, story progress, reload and composer passed',flush=True)
