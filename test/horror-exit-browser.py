"""Fresh horror guests: safety queries, physical exit check, existing endings."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','chromium')
with sync_playwright() as pw:
 opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
 if base.startswith('https://') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
 with getattr(pw,engine).launch(**opts) as b:
  cfg={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}} if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
  if 'proxy' in opts:cfg['ignore_https_errors']=True
  for ending in ['a','b']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];network=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:network.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base,wait_until='commit',timeout=180000);expect(p.locator('#show-creator')).to_be_enabled(timeout=120000);p.locator('#show-creator').click();form=p.locator('#create-adventure')
   form.locator('[name=genre]').select_option('Horror')
   for k,v in {'title':'The Last Lantern','setting':'Ash House','hero':'Ari','companion':'Kai','goal':'Survive the night'}.items():form.locator('[name='+k+']').fill(v)
   form.get_by_role('button',name='Create adventure').click()
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000);turn=0
   def send(line,answer,delta=0,tap=False):
    global turn
    if tap:p.get_by_role('button',name=line,exact=True).click()
    else:f.fill(line);p.locator('#send').click()
    turn+=delta;expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   for line,answer in [('Am I trapped?','locked'),('Can I leave the house?','Entrance Hall'),('Where is the exit?','2 energy'),('What is listening?','not identified'),('Is Kai safe?','No injury'),('What equipment do I have?','Traveller’s Kit'),('Can I use my flashlight?','No separate flashlight'),('Can I call for help?','No working phone'),('Can I hide?','No hiding mechanic'),('Can I listen to the voice?','not identified'),('Ask Kai if we should run','Kai says'),('Can I cover the scratches?','Inspect the door'),('Test the entrance door and then Rest','one action')]:send(line,answer)
   send('Test the entrance door','Entrance check',1,True);send('Test the entrance door','already tested');send('Show my stats','Energy: 98/100')
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);send('Review the exit check','Entrance check');send('Recap the story','Entrance check')
   send('Inspect the scratches on the Entrance Hall door','Scratches from the inside',1)
   send('Can I cover the scratches?','Leave the scratches intact')
   send('Go to Cellar','Cellar',1);send('Search the Cellar for what was locked away','A cell with fresh chains',1)
   send('What is listening?','not seen it')
   send(p.locator('#action-choices .pick').first.inner_text(),'The one who feeds it',1);send('Go to Attic','Attic',1)
   send('Examine the old trunk in the Attic','The journal in the attic',1)
   send('Copy the ritual warning' if ending=='a' else 'Agree on a retreat signal','copy' if ending=='a' else 'Two taps',1)
   choices=p.locator('#action-choices .pick').all_text_contents();final=next(x for x in choices if x.startswith('Burn the journal')) if ending=='a' else next(x for x in choices if x.startswith('Confront '))
   send(final,'entrance resisted',1);send('Review the exit check','Entrance check')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not network,(errors,network)
   print(engine,ending,'exit, safety, actual cost, reload, original preparation and ending passed',flush=True);c.close()
