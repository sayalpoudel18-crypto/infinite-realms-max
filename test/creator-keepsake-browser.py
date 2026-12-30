"""Real starting keepsake inspection, durable recap, guest sharing and encrypted restoration."""
import json,os,tempfile
from pathlib import Path
from urllib.parse import urlsplit,unquote
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','chromium')
opening='Iris hands me a sealed envelope.'
keepsake='Sealed envelope'; note='A sketch of the old garden.'
with sync_playwright() as pw, tempfile.TemporaryDirectory() as d:
 opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
 if base.startswith('https://') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
 with getattr(pw,engine).launch(**opts) as b:
  cfg={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}} if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
  if 'proxy' in opts:cfg['ignore_https_errors']=True
  errors=[];api=[]
  def newpage():
   c=b.new_context(**cfg,accept_downloads=True);p=c.new_page()
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
   return c,p
  c,p=newpage();p.goto(base,wait_until='domcontentloaded',timeout=60000);p.locator('#show-creator').click()
  form=p.locator('#create-adventure')
  for k,v in {'title':'The Glass Garden','setting':'Vael','hero':'Ren','companion':'Iris','goal':'Find my sister','opening':opening,'keepsake':keepsake,'keepsakeNote':note}.items():form.locator('[name='+k+']').fill(v)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.reload(wait_until='domcontentloaded',timeout=90000)
  if not form.is_visible():p.locator('#show-creator').click()
  expect(form.locator('[name=opening]')).to_have_value(opening);expect(form.locator('[name=keepsake]')).to_have_value(keepsake);expect(form.locator('[name=keepsakeNote]')).to_have_value(note);expect(form.locator('[name=title]')).to_have_value('The Glass Garden')
  form.get_by_role('button',name='Create adventure').click()
  f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
  expect(f).to_be_enabled(timeout=30000);expect(gm).to_contain_text(opening);expect(gm).to_contain_text('uncover who hid the records')
  expect(sub).to_contain_text('Turn 0')
  def send(line,match,turn):
   f.fill(line);p.locator('#send').click();expect(gm).to_contain_text(match,timeout=30000);expect(sub).to_contain_text('Turn '+str(turn));expect(f).to_have_value('')
  send('Show my inventory','Keepsake: Sealed envelope ×1',0)
  send('Ask Iris about the envelope','Inspect my keepsake',0)
  send('Can I open the envelope?','No action taken',0)
  send('Open the envelope',note,1)
  send('Inspect my keepsake','already inspected',1)
  p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
  send('Recap the story','Inspected starting keepsake: '+keepsake,1)
  p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 2',timeout=30000)
  if engine=='webkit':p.locator('#game-menu').click()
  p.locator('[data-panel=notes] summary').click();p.locator('#my-notes').fill('PRIVATE NOTE')
  p.locator('[data-panel=share] summary').click();p.locator('#generate-custom-link').click()
  link=p.locator('#guest-link').input_value();data=json.loads(unquote(urlsplit(link).fragment.split('=',1)[1]));assert data['opening']==opening and data['keepsake']==keepsake and data['keepsakeNote']==note and 'PRIVATE' not in unquote(link)
  qctx,q=newpage();q.goto(link,wait_until='domcontentloaded',timeout=60000)
  expect(q.locator('#shared-setup')).to_contain_text(note);expect(q.locator('#shared-setup')).to_contain_text(opening);q.locator('#start-shared').click()
  expect(q.locator('.gm').last).to_contain_text(opening,timeout=30000);expect(q.locator('.sub')).to_contain_text('Turn 0');q.locator('#msg').fill('Open the envelope');q.locator('#send').click();expect(q.locator('.gm').last).to_contain_text(note);expect(q.locator('.sub')).to_contain_text('Turn 1')
  qctx.close()
  backup=p.locator('[data-panel=backup]');backup.locator('summary').click();phrase='opening scene test passphrase';backup.get_by_label('New transfer passphrase').fill(phrase)
  with p.expect_download(timeout=30000) as dl:backup.get_by_role('button',name='Download encrypted backup',exact=True).click()
  path=Path(d)/'scene.json';dl.value.save_as(path);assert opening not in path.read_text()
  rctx,r=newpage();r.goto(base,wait_until='domcontentloaded',timeout=60000);r.get_by_role('button',name='Restore local backup').click()
  rf=r.locator('#restore-campaign');rf.locator('input[type=file]').set_input_files(path);rf.get_by_label('File passphrase').fill(phrase);rf.get_by_role('button',name='Open playthrough').click()
  expect(r.locator('#msg')).to_be_enabled(timeout=30000);expect(r.locator('.sub')).to_contain_text('Turn 2')
  r.locator('#msg').fill('Recap the story');r.locator('#send').click();expect(r.locator('.gm').last).to_contain_text('Inspected starting keepsake: '+keepsake,timeout=30000);expect(r.locator('.sub')).to_contain_text('Turn 2')
  assert r.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert not errors and not api,(errors,api)
  rctx.close();c.close();print(engine,'draft and real item retained, one inspection, no fake clue, guest setup and encrypted backup preserve actual progress; no network API',flush=True)
