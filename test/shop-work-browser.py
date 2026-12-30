"""Fresh guest Slice of Life: market wages, boundary dice, actual later tasting."""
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
  for route in ['steady','rush-hit','rush-miss']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];network=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:network.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base,wait_until='commit',timeout=180000);expect(p.locator('#show-creator')).to_be_enabled(timeout=120000);p.locator('#show-creator').click();form=p.locator('#create-adventure')
   form.locator('[name=genre]').select_option('Slice of Life');form.locator('[name=supplies]').select_option('scarce')
   for k,v in {'title':'Market Days','setting':'Willowbrook','hero':'Ari','companion':'Kai','goal':'Build a peaceful life'}.items():form.locator('[name='+k+']').fill(v)
   form.get_by_role('button',name='Create adventure').click()
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000);turn=0
   def send(line,answer,delta=0,tap=False):
    global turn
    if tap:p.get_by_role('button',name=line,exact=True).click()
    else:f.fill(line);p.locator('#send').click()
    turn+=delta;expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   send('What is my goal?','Build a peaceful life')
   send('What can I do for work?','Check the pantry')
   send('How can I earn mony?','guaranteed 3')
   send('Where do I live?','not simulated')
   send('Can I buy a house?','No house bought')
   send('Can I get some food?','does not track hunger')
   send('What is the time of day?','no running clock')
   send('Talk to Kai about my new life','commission')
   send('Pack market orders','Check the pantry')
   send('Check the pantry shelves in the Shop Kitchen','Ingredients that went missing',1)
   send('Go to Morning Market','Morning Market',1)
   send('Can I earn gold by working?','60%')
   send('Pack market orders and then Rest','one action')
   send('Can I deliver the rush order?','No action taken')
   if route!='steady':
    p.evaluate('''value=>{const real=crypto.getRandomValues.bind(crypto);window.workDice=0;crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=value-1;window.workDice++;return a;}return real(a)}}''',9 if route=='rush-hit' else 8)
   command='Pack market orders' if route=='steady' else 'Deliver the rush order'
   result='Market work completed' if route=='steady' else 'Rush delivery succeeded' if route=='rush-hit' else 'Rush delivery failed'
   send(command,result,1,True)
   if route!='steady':assert p.evaluate('window.workDice')==1
   wage=3 if route=='steady' else 7 if route=='rush-hit' else 0
   send('Show my stats','Gold: '+str(5+wage));expect(gm).to_contain_text('Energy: '+str(27 if route=='steady' else 26)+'/60')
   send(command,'already been settled')
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);send('Review market work',result)
   send('Recap the story',result)
   send('Search the Morning Market for who has been buying them up','A buyer who pays double',1)
   send(p.locator('#action-choices .pick').first.inner_text(),'The name on the order',1)
   send('Go to Storeroom','Storeroom',1)
   send('Examine the Storeroom for the stolen stock','The hidden stock',1)
   send('Recover the marked stock' if route=='steady' else 'Ask the market steward to hold the stock','Recovered shop stock' if route=='steady' else 'Market custody receipt',1)
   if route=='steady':
    send('Go to Shop Kitchen','Shop Kitchen',1)
    send('Practice the signature dish','6 in-game gold and 4 energy spent',1)
    send('Show my stats','Gold: 2')
   send('Go to Morning Market','Morning Market',1)
   choices=p.locator('#action-choices .pick').all_text_contents()
   final=next(x for x in choices if x.startswith('Talk to ') and 'kindly' in x) if route=='steady' else next(x for x in choices if x.startswith('Win the cooking contest'))
   send(final,'market commission is settled separately',1)
   send('Review market work',result)
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not network,(errors,network)
   print(engine,route,'work, exact gold/energy, both stock choices, original ending, memory and composer passed',flush=True);c.close()
