"""Guest Summoner’s Village story questions; actual actions, mobile, upgrade."""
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
 p.goto(base+'/?play=p10',wait_until='domcontentloaded',timeout=60000)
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
  send(None,'empty bell hook')
  open('/tmp/irm132-stable-ready','w').close()
  for _ in range(240):
   if os.path.exists('/tmp/irm132-stable-go'):break
   time.sleep(1)
  else:raise AssertionError('Alias update missing')
  reload();expect(p.locator('.sub')).to_contain_text('Turn 1')
 else:
  send('What happened here?','saved her brother')
  send('Who is the guardian?','rescued her brother')
  send('What is a summoner?','Kuro')
  send('How do I use my powers?','not learned a separate spell')
  send('Can I save the village without binding the guardian?','may be possible')
  expect(p.locator('.sub')).to_contain_text('Turn 0')
  send(None,'empty bell hook')
 send('What happened here?','missing bell’s hook')
 send(None,'Forest Path')
 send(None,'square heel')
 reload();send('Who is the guardian?','webbed tracks and separate boot print')
 expect(p.locator('.sub')).to_contain_text('Turn 3')
 if not os.getenv('SMOKE'):
  for _ in range(4):
   if p.get_by_role('button',name='Ring the flood bell',exact=True).is_visible():break
   send()
  expect(p.get_by_role('button',name='Ring the flood bell',exact=True)).to_be_visible()
  send('Can I save the village without binding the guardian?','lower road will flood')
  send('Mark the safe road with Mei','higher steps')
  send('Can I save the village without binding the guardian?','preparation is recorded')
  send('Break the bell and open the gate by hand','The First Watch')
  reload();send('Is the guardian free?','swam away free')
 assert not errors and not api,(errors,api)
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print(engine,'Summoner guest story, choices, composer and reload passed',flush=True)
