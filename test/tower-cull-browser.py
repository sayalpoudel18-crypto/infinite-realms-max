"""Real mobile/desktop Tower guest, both endings and deterministic single-roll boundary coverage."""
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
  for ending in ['door','confront']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];network=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:network.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=t',wait_until='commit',timeout=180000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000)
   turn=0
   def ask(line,answer):
    f.fill(line);p.locator('#send').click();expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   def action(line,answer=None,tap=False):
    global turn
    if tap:p.get_by_role('button',name=line,exact=True).click()
    else:f.fill(line);p.locator('#send').click()
    turn+=1;expect(sub).to_contain_text('Turn '+str(turn),timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('')
    if answer:expect(gm).to_contain_text(answer)
   ask('What equipment do I have?','Interface Wristband ×1')
   ask('Can I check my status window?','First cull: not begun')
   ask('Can I train before climbing?','Read the interface log first')
   ask('What happens if I die?','no automatic death')
   ask('Where is Kade’s sister?','No confirmed sighting')
   ask('Can I buy a weapon?','no weapon or armor shop')
   ask('Help Kade guide the recruits to safety','has not started')
   action('Check my attempt log','Ninety-nine earlier attempts')
   ask('Can I save the information in the log?','already saved')
   action('Keep the log to yourself' if ending=='door' else 'Show Kade the attempt log')
   if ending=='door':
    ask('Calibrate wristband?','2 energy')
    ask('Calibrate wristband and then Rest','No time or resources spent')
    action('Calibrate wristband','Interface Wristband calibrated',tap=True)
    ask('Can I check my status window?','Energy: 98/100')
    ask('Calibrate wristband','already calibrated')
   action('Go upstairs');action('Inspect the stairwell wall');action('Go to Tower Lobby');action('Question Warden Iri')
   while turn<8:action('Go to Stairwell Landing');action('Go to Tower Lobby')
   ask('Can I help Kade rescue the recruits?','70%' if ending=='door' else '55%')
   ask('Help Kade guide the recruits to safety?','No action taken')
   # Only the local game's d20 Uint32 sample is fixed, not IDs, requests,
   # storage or state. A 7 succeeds with calibration; a 9 fails without it.
   roll=7 if ending=='door' else 9
   p.evaluate('''value=>{const real=crypto.getRandomValues.bind(crypto);window.cullDice=0;crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=value-1;window.cullDice++;return a;}return real(a)}}''',roll)
   result='succeeded' if ending=='door' else 'failed'
   action('Help Kade guide the recruits to safety','Cull rescue '+result,tap=True)
   assert p.evaluate('window.cullDice')==1
   ask('Help Kade guide the recruits to safety','Cull rescue '+result)
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000)
   ask('Can I check my status window?','Energy: '+('93' if ending=='door' else '95')+'/100')
   ask('Can I check my status window?','HP: '+('100' if ending=='door' else '92')+'/100')
   ask('Recap the story','Cull rescue '+result)
   ask('Review the cull response','Cull rescue '+result)
   action('Go to Floor 2 Gate');action('Examine the seam in the Floor 2 gate')
   if ending=='confront':action('Go to Tower Lobby')
   action('Open the door marked 0' if ending=='door' else 'Confront Warden Iri','sister’s whereabouts remain unconfirmed')
   # Actual privacy route unaffected by preparation/rescue.
   if ending=='door':expect(gm).to_contain_text('Kade sees the door shut but doesn’t know what you found')
   else:expect(gm).to_contain_text('Kade brings the other recruits out')
   ask('Review the cull response','Cull rescue '+result)
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not network,(errors,network)
   c.close()
   print(engine,ending,'one actual injected boundary die',roll,result,'exact energy/HP, privacy, ending, composer, and reload passed',flush=True)
