"""Create a detective adventure, ask natural questions, copy earned details and preserve both case endings."""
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
   form.locator('[name=genre]').select_option('Mystery')
   for k,v in {'title':'Harbor of Secrets','setting':'Grayhaven','hero':'Ari','companion':'Kai','goal':'Find the truth'}.items():form.locator('[name='+k+']').fill(v)
   form.get_by_role('button',name='Create adventure').click()
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000);turn=0
   def send(line,answer,delta=0,tap=False):
    global turn
    if tap:p.get_by_role('button',name=line,exact=True).click()
    else:f.fill(line);p.locator('#send').click()
    turn+=delta;expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   send('What is the case about?','hidden buyer')
   send('Who is the victim?','No named victim')
   send('What equipment do I have?','Traveller’s Kit ×1')
   send('Can I take notes?','automatically keeps')
   send('Do I have a camera?','No working camera')
   send('Can I call the police?','No call made')
   send('Can I examine the crime scene?','Search the scene')
   send('Can I take a photo of evidence?','No photograph taken')
   send('Ask Kai what we know about the case','Kai says')
   send('Can I copy the receipt?','Once you find the receipt')
   send('Search the scene for overlooked details','A detail the police missed',1)
   send('Can I copy the receipt?','1 energy')
   send('Take a photo of the receipt','No photograph taken')
   send('Can I take the receipt with me?','already bagged')
   send('Who signed it?','buyer and calendar date are not recorded')
   send('What does the receipt mean?','Records Office may trace')
   send('Can I record the evidence?','A detail the police missed')
   send('Copy the receipt and then Rest','one action or question')
   send('Copy the receipt details','Receipt detail note made',1,True)
   send('Show my inventory','Receipt detail note ×1')
   send('Copy the receipt','No second copy')
   send('Show my stats','Energy: 99/100')
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000)
   send('Review the receipt note','Recorded Journal finding')
   send('Recap the story','Receipt detail note made')
   send('Go to Records Office','Records Office',1)
   send('Check the purchase records in the Records Office','buyer’s name is blacked out',1)
   send('Who signed it?','buyer’s name is blacked out')
   send('Can I ask the witness to help?','Back-Alley Bar')
   send('Go to Back-Alley Bar','Back-Alley Bar',1)
   send(p.locator('#action-choices .pick').first.inner_text(),'The visitor everyone fears',1)
   send('Who signed it?','not yet a signed purchase record')
   send('Escort the witness to the Records Office' if ending=='a' else 'Arrange a witness check-in','wait beside the desk' if ending=='a' else 'agree to check in',1)
   if ending=='b':send('Go to Records Office','Records Office',1)
   send('Examine the locked drawer in the Records Office','The unredacted file',1)
   send('Who signed it?','signature is on the purchase file')
   choices=p.locator('#action-choices .pick').all_text_contents()
   final=next(x for x in choices if x.startswith('Confront ')) if ending=='a' else next(x for x in choices if x.startswith('Take the file'))
   send(final,'handwritten receipt note remains',1)
   send('Review the receipt note','Receipt detail note made')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not network,(errors,network)
   print(engine,ending,'case questions, exact receipt copy, witness autonomy, ending, memory, composer passed',flush=True);c.close()
