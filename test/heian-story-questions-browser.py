"""Guest Heian Court story questions; actual action choices, mobile, upgrade."""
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
 p.goto(base+'/?play=p9',wait_until='domcontentloaded',timeout=60000)
 f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
 def send(line=None,phrase=None):
  n=p.locator('.gm').count()
  if line:f.fill(line);p.get_by_role('button',name='Send',exact=True).click()
  else:p.locator('.sug .pick').first.click()
  expect(p.locator('.gm')).to_have_count(n+1)
  if phrase:expect(p.locator('.gm').last).to_contain_text(phrase)
  expect(f).to_have_value('');expect(f).to_be_enabled()
 def reload():p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled()
 if os.getenv('VERIFY_UPGRADE')=='1':
  send(None,'wet ink stamp')
  open('/tmp/irm133-stable-ready','w').close()
  for _ in range(240):
   if os.path.exists('/tmp/irm133-stable-go'):break
   time.sleep(1)
  else:raise AssertionError('Alias update missing')
  reload();expect(p.locator('.sub')).to_contain_text('Turn 1')
 else:
  send('What happened here?','notice says flood-relief sacks')
  send('Why am I here?','did not hold it')
  send('Who is in danger?','Flood-struck households')
  send('Who can I trust?','alone does not prove')
  send('Can I save the witness without exposing them?','not yet heard a witness')
  expect(p.locator('.sub')).to_contain_text('Turn 0')
  send(None,'wet ink stamp')
 send('What happened here?','seal impression contradicts')
 send(None,'Garden Pavilion')
 send(None,'silk sleeve')
 reload();send('What happened here?','inked sleeve')
 expect(p.locator('.sub')).to_contain_text('Turn 3')
 if not os.getenv('SMOKE'):
  send(None,'Haku')
  send('Can I save the witness without exposing them?','Haku will sign a sealed statement')
  for _ in range(4):
   if p.get_by_role('button',name='Read the register in open court',exact=True).is_visible():break
   send()
  expect(p.get_by_role('button',name='Read the register in open court',exact=True)).to_be_visible()
  send('Can I save the witness without exposing them?','stays out of the open hall')
  send('Can I clear my name?','not cleared until you choose')
  send('File a sealed petition','The Sealed Petition')
  reload();send('Was my name cleared?','name came off the notice')
 assert not errors and not api,(errors,api)
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print(engine,'Heian guest story, witness choice, composer and reload passed',flush=True)
