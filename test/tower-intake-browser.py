"""Actual guest: a failed rescue permits a single intake check, not a replay."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
with sync_playwright() as pw:
 opts={'proxy':{'server':os.environ['HTTPS_PROXY']}} if base.startswith('https://') and os.getenv('HTTPS_PROXY') else {}
 with pw.webkit.launch(**opts) as b:
  for result,die in [('confirmed',20),('failed',1)]:
   cfg={'viewport':{'width':1440,'height':900}} if os.getenv('DESKTOP') else {**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}}
   if opts:cfg['ignore_https_errors']=True
   c=b.new_context(**cfg);p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(base+'/?play=t',wait_until='domcontentloaded',timeout=90000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=60000)
   turn=0
   def act(q,answer=None):
    global turn
    f.fill(q);p.locator('#send').click();turn+=1
    expect(sub).to_contain_text('Turn '+str(turn),timeout=30000);expect(f).to_be_enabled();expect(f).to_have_value('')
    if answer:expect(gm).to_contain_text(answer)
   def ask(q,answer):
    f.fill(q);p.locator('#send').click();expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled();expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   act('Read the interface log');act('Keep the log to yourself')
   act('Go upstairs');act('Inspect the stairwell wall');act('Go to Tower Lobby');act('Question Warden Iri')
   while turn<8:act('Go to Stairwell Landing');act('Go to Tower Lobby')
   p.evaluate("""()=>{const real=crypto.getRandomValues.bind(crypto);window.die=1;window.dice=0;crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=window.die-1;window.dice++;return a}return real(a)}}""")
   act('Help Kade guide the recruits to safety','Cull rescue failed')
   ask('Can I ask intake staff to check the recruits?','75%')
   p.evaluate('(n)=>window.die=n',die)
   act('Ask intake staff to check the recruits','Intake confirmed' if die==20 else 'Intake check failed')
   assert p.evaluate('window.dice')==2
   ask('Ask intake staff to check the recruits','already recorded')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=60000)
   ask('Review the cull response','Intake staff match' if die==20 else 'intake slips')
   act('Go to Floor 2 Gate');act('Examine the seam in the Floor 2 gate');act('Open the door marked 0','Intake staff confirmed' if die==20 else 'couldn’t confirm')
   assert not errors,errors;c.close()
  print('PASS both intake outcomes, exact costs, repeat guard, reload and ending',flush=True)
