"""Actual creator rule, capped recovery, unaffordable option, guest link and backup."""
import json,os,tempfile
from pathlib import Path
from urllib.parse import urlsplit,unquote
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','chromium')
with sync_playwright() as pw,tempfile.TemporaryDirectory() as d:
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
  c,p=newpage();p.goto(base,wait_until='domcontentloaded',timeout=60000);p.locator('#show-creator').click();form=p.locator('#create-adventure')
  form.locator('[name=genre]').select_option('Slice of Life')
  for k,v in {'title':'The Bare Pantry','setting':'Copper Market','hero':'Ren','companion':'Iris','opening':'I arrive with almost nothing.'}.items():form.locator('[name='+k+']').fill(v)
  form.locator('[name=supplies]').select_option('scarce')
  expect(p.locator('#creator-supplies-preview')).to_contain_text('HP 60/80, energy 30/60, 5 in-game gold')
  p.reload(wait_until='domcontentloaded',timeout=90000)
  if not form.is_visible():p.locator('#show-creator').click()
  expect(form.locator('[name=supplies]')).to_have_value('scarce');expect(p.locator('#creator-supplies-preview')).to_contain_text('HP 60/80')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  form.get_by_role('button',name='Create adventure').click();f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
  expect(f).to_be_enabled(timeout=30000);expect(gm).to_contain_text('Scarce supplies')
  def ask(line,answer):
   n=p.locator('.gm').count();before=sub.text_content()
   f.fill(line);p.locator('#send').click();expect(p.locator('.gm')).to_have_count(n+1,timeout=30000)
   expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_have_value('');expect(sub).to_have_text(before)
  ask('Show my stats','HP: 60/80');expect(gm).to_contain_text('Energy: 30/60');expect(gm).to_contain_text('Gold: 5')
  for i,(hp,energy) in enumerate([(68,54),(76,60),(80,60)],1):
   f.fill('Rest');p.locator('#send').click();expect(sub).to_contain_text('Turn '+str(i),timeout=30000);expect(gm).to_contain_text('HP: '+str(hp)+'/80');expect(gm).to_contain_text('Energy: '+str(energy)+'/60')
  ask('Rest','already full')
  # Follow the first real clue/travel suggestions until the first ending choice appears.
  for i in range(4,13):
   if p.locator('#action-choices .pick').first.inner_text().lower().startswith(('confront','present','expose','show the proof','report','reveal','take the proof','take the evidence','return the stock','serve the festival','make the festival','settle')):break
   # The clue count is independently visible in the director. Stop when final choice + stock recovery is offered.
   if p.locator('#action-choices .pick').filter(has_text='Recover the marked stock').count():break
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn '+str(i),timeout=30000)
  f.fill('Go to Shop Kitchen');p.locator('#send').click();expect(gm).to_contain_text('Shop Kitchen',timeout=30000)
  ask('Practice the signature dish','need 6 in-game gold')
  f.fill('Cook a budget tasting dish');p.locator('#send').click();expect(gm).to_contain_text('3 in-game gold and 2 energy spent',timeout=30000)
  ask('Show my stats','Gold: 2');expect(gm).to_contain_text('Energy: 58/60')
  saved=sub.text_content()
  if engine=='webkit':p.locator('#game-menu').click()
  p.locator('[data-panel=share] summary').click();p.locator('#generate-custom-link').click()
  link=p.locator('#guest-link').input_value();data=json.loads(unquote(urlsplit(link).fragment.split('=',1)[1]));assert data['supplies']=='scarce'
  qctx,q=newpage();q.goto(link,wait_until='domcontentloaded',timeout=60000);expect(q.locator('#shared-setup')).to_contain_text('Scarce supplies — HP 60/80, energy 30/60, 5 in-game gold')
  q.locator('#start-shared').click();expect(q.locator('.sub')).to_contain_text('Turn 0',timeout=30000);expect(q.locator('.gm').last).to_contain_text('Scarce supplies');qctx.close()
  backup=p.locator('[data-panel=backup]');backup.locator('summary').click();phrase='supply rule test passphrase';backup.get_by_label('New transfer passphrase').fill(phrase)
  with p.expect_download(timeout=30000) as dl:backup.get_by_role('button',name='Download encrypted backup',exact=True).click()
  path=Path(d)/'supply.json';dl.value.save_as(path)
  rctx,r=newpage();r.goto(base,wait_until='domcontentloaded',timeout=60000);r.get_by_role('button',name='Restore local backup').click()
  rf=r.locator('#restore-campaign');rf.locator('input[type=file]').set_input_files(path);rf.get_by_label('File passphrase').fill(phrase);rf.get_by_role('button',name='Open playthrough').click()
  expect(r.locator('#msg')).to_be_enabled(timeout=30000);expect(r.locator('.sub')).to_have_text(saved)
  r.locator('#msg').fill('Review my starting resources');r.locator('#send').click();expect(r.locator('.gm').last).to_contain_text('gold 2',timeout=30000);expect(r.locator('.gm').last).to_contain_text('energy 58/60')
  assert not errors and not api,(errors,api)
  rctx.close();c.close()
  print(engine,'real resource limits, 3 capped rests, blocked costly action and budget alternative; independent share/backup verified',flush=True)
