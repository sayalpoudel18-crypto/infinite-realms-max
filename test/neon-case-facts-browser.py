"""Fresh Neon story questions, read-only progression and same-origin upgrade."""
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
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
 p.goto(base+'/?play=n',wait_until='domcontentloaded',timeout=60000)
 f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
 def send(line,phrase):
  n=p.locator('.gm').count();f.fill(line);p.get_by_role('button',name='Send',exact=True).click();expect(p.locator('.gm')).to_have_count(n+1);expect(p.locator('.gm').last).to_contain_text(phrase);expect(f).to_have_value('');expect(f).to_be_enabled()
 def reload():p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled()
 if os.getenv('VERIFY_UPGRADE')=='1':
  send('Inspect the camera footage','forty minutes')
  open('/tmp/irm131-stable-ready','w').close()
  for _ in range(240):
   if os.path.exists('/tmp/irm131-stable-go'):break
   time.sleep(1)
  else:raise AssertionError('Alias update missing')
  reload();expect(p.locator('.sub')).to_contain_text('Turn 1')
 else:
  expect(p.locator('.gm').last).to_contain_text('Ivo Senn')
  send('What happened here?','sealed penthouse')
  send('Who died?','Ivo Senn')
  send('How did they die?','no medical cause of death')
  send('Who killed them?','do not yet have enough evidence')
  expect(p.locator('.sub')).to_contain_text('Turn 0')
  send('Inspect the camera footage','forty minutes')
 send('What is the victim’s name?','Ivo Senn')
 send('What happened here?','forty-minute discrepancy')
 send('Examine the ceiling duct','fresh scratches')
 reload();send('What happened here?','left through the ceiling duct')
 expect(p.locator('.sub')).to_contain_text('Turn 2')
 if not os.getenv('SMOKE'):
  send('Go to Tower Lobby','Tower Lobby')
  send('Check the elevator access logs','22:10')
  send('Who killed them?','badge is not a person')
  send('Go to Service Roof','Service Roof')
  send('Search the service roof','fingerprints')
  send('Who killed them?','case evidence points to Quill')
  send('Go to Tower Lobby','Tower Lobby')
  send('Confront Dr. Quill with the recorder','Case Closed')
  reload();send('What happened here?','Case ending: Case Closed')
 assert not errors and not api,(errors,api)
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print(engine,'Neon guest case facts, progression, composer and reload passed',flush=True)
