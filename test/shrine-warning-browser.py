"""Guest supernatural adventure: early safety, actual notice, ward synonym, both endings."""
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
   form.locator('[name=genre]').select_option('Supernatural')
   for k,v in {'title':'Moonlit village','setting':'Willow Hollow','hero':'Ari','companion':'Kai','goal':'Protect the villagers'}.items():form.locator('[name='+k+']').fill(v)
   form.get_by_role('button',name='Create adventure').click()
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000);turn=0
   def send(line,answer,delta=0,tap=False):
    global turn
    if tap:p.get_by_role('button',name=line,exact=True).click()
    else:f.fill(line);p.locator('#send').click()
    turn+=delta;expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   send('What kind of spirit is in the village?','role is not yet established')
   send('What powers do I have?','wandering summoner')
   send('Am I a spirit hunter?','not a registered spirit hunter')
   send('How can I protect the villagers?','Inspect the shrine');expect(gm).not_to_contain_text('cut charms')
   send('Can I prepare a ward?','Inspect the shrine')
   send('Can I talk to the spirit?','No direct spirit conversation')
   send('Ask Kai if we are in danger','not inspected')
   send('Can I learn to sense spirits?','does not establish')
   send('Warn the villagers','Inspect the shrine')
   send('Inspect the charms at the Village Shrine','Charms that were cut',1)
   send('Can I replace the charms?','Leave the cut charms intact')
   send('Can I protect Kai?','no attack')
   send('Can I warn the villagers?','1 energy')
   send('Warn the villagers?','No action taken')
   send('Warn the villagers and then Rest','one action or question')
   send('Warn the villagers','Village warning posted',1,True)
   send('Post a warning notice','No further time or energy spent')
   send('Show my stats','Energy: 99/100')
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000)
   send('Review the village warning','Village warning posted')
   send('Recap the story','Village warning posted')
   send('Go to Forest Path','Forest Path',1)
   send('Trace the tracks on the Forest Path','Tracks that stop at a boot print',1)
   send(p.locator('#action-choices .pick').first.inner_text(),'A summoner’s boot',1)
   send('Can I prepare a talisamn?','Prepare a spare charm')
   send('Prepare a talisman' if ending=='a' else 'Mark a quiet refuge','Prepared shrine charm' if ending=='a' else 'quiet refuge',1)
   send('Go to Bone Market','Bone Market',1)
   send('Search the Bone Market for the cutting blade','The blade and the bill',1)
   send('What kind of spirit is in the village?','frightened guardian')
   choices=p.locator('#action-choices .pick').all_text_contents()
   final=next(x for x in choices if x.startswith('Confront ')) if ending=='a' else next(x for x in choices if x.startswith('Calm the monster'))
   send(final,'Two villagers remember your earlier warning',1)
   send('Review the village warning','Village warning posted')
   send('Can I talk to the spirit?','chapter is complete')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not network,(errors,network)
   print(engine,ending,'natural queries, actual warning, preserved evidence, ward/refuge, both endings, memory and composer passed',flush=True);c.close()
