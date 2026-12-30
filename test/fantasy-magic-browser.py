"""Guest-created Fantasy: natural magic requests, real dice, cast, both endings."""
import os,re
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','chromium')
with sync_playwright() as pw:
 opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
 if base.startswith('https://') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
 with getattr(pw,engine).launch(**opts) as b:
  cfg={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}} if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
  if 'proxy' in opts:cfg['ignore_https_errors']=True
  outcomes=[]
  for ending in ['a','b']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];network=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:network.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base,wait_until='domcontentloaded',timeout=60000);p.locator('#show-creator').click();form=p.locator('#create-adventure')
   for k,v in {'title':'Lanterns of Vael','setting':'Vael','hero':'Iris','companion':'Ren','goal':'Learn the art of magic'}.items():form.locator('[name='+k+']').fill(v)
   form.get_by_role('button',name='Create adventure').click()
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   turn=0
   def ask(line,answer):
    f.fill(line);p.locator('#send').click();expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   def act(line,answer=None):
    global turn
    f.fill(line);p.locator('#send').click();turn+=1;expect(sub).to_contain_text('Turn '+str(turn),timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('')
    if answer:expect(gm).to_contain_text(answer)
   ask('What magic can I use?','Lantern Spark')
   ask('How can I learn magic?','Old Library')
   ask('Ask Ren if I can learn magic','Ren says')
   ask('Try casting a small light','not learned')
   ask('Train magic','market crest')
   act('Search the stalls in the Market Square','Strange coins')
   ask('Can I practice magic here?','Go to the Old Library')
   act('Go to Old Library','supervised Lantern Spark')
   ask('Can I practice magic here?','60%')
   learned=False;tries=0
   for _ in range(3):
    if learned:break
    expect(p.get_by_role('button',name='Practice Lantern Spark',exact=True)).to_be_visible()
    act('Practice Lantern Spark','−3 energy');tries+=1
    learned='Lantern Spark learned' in gm.inner_text();outcomes.append('learned' if learned else 'miss')
   if learned:
    ask('Show my inventory','Glass practice lantern ×1')
    ask('Can I cast Lantern Spark?','2 energy')
    act('Cast Lantern Spark','Lantern Spark cast')
    ask('Show my inventory','Lit practice lantern ×1')
    ask('Cast Lantern Spark','already lit')
   else:ask('Cast Lantern Spark','not learned')
   ask('Show my stats','Energy: '+str(100-3*tries-(2 if learned else 0))+'/100')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Recap the story','Lantern Spark:')
   if learned:ask('Show my inventory','Lit practice lantern ×1')
   act('Study the scrolls in the Old Library','The crest in the records')
   # The witness is shown in the next suggested action, without knowing the hidden name.
   act(p.locator('#action-choices .pick').first.inner_text(),'The page that survived')
   act('Keep the witness anonymous','unsigned witness statement')
   act('Go to Watchtower')
   act('Examine the rooms in the Watchtower','Proof in the watchtower')
   choices=p.locator('#action-choices .pick').all_text_contents()
   command=next(x for x in choices if x.startswith('Confront ' if ending=='a' else 'Take the proof'))
   act(command,'lamp you lit' if learned else 'without learning the spell')
   expect(gm).to_contain_text('unsigned witness statement')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not network,(errors,network)
   c.close()
  print(engine,'actual magic outcomes',outcomes,'both endings and existing testimony, memory, exact energy/inventory, composer; zero API calls',flush=True)
