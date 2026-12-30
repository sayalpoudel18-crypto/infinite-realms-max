"""Real guest survival: ration spending conflicts with gifts and alters dice odds."""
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
  outcomes=[]
  for ending in ['salt','escape']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];network=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:network.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=a',wait_until='domcontentloaded',timeout=90000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   turn=0
   def ask(line,answer):
    f.fill(line);p.locator('#send').click();expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   def action(line,answer):
    global turn
    f.fill(line);p.locator('#send').click();turn+=1;expect(sub).to_contain_text('Turn '+str(turn),timeout=30000);expect(gm).to_contain_text(answer);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('')
   ask('Is it safe here?','steel gate is shut')
   ask('Can I barricade the door?','No barricade')
   ask('Can the mimic get inside?','not checked the threshold')
   ask('Can I eat some food?','15 percentage points')
   ask('What happens if I run out of food?','no hunger countdown')
   action('Listen to the recording of the voice','The voice repeats exact phrases')
   action('Eat a ration','−1 Ration Pack')
   ask('Show my inventory','Ration Pack ×1')
   ask('Eat a ration','Save the ration')
   action('Give Tomas a ration','0 ration packs left')
   ask('Give Rook a ration','don’t have a ration pack')
   action('Go to Sealed Gate','Sealed Gate')
   action('Examine the mud at the gate','Prints that stop at the gate')
   ask('Review gate salvage','70%')
   action('Retrieve the gate-side ration','meal preparation was used')
   success='Retrieved one Ration Pack' in gm.inner_text();outcomes.append('success' if success else 'failure')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Show my stats','Energy: 95/100')
   ask('Recap the story','Rations eaten: 1')
   ask('Retrieve the gate-side ration','Nothing further changed')
   action('Go to Evacuation Shelter','Evacuation Shelter')
   if success:
    action('Eat a ration','+5 energy');ask('Show my stats','Energy: 100/100')
   else:ask('Eat a ration','no Ration Pack')
   action('Go to Ventilation Corridor','Ventilation Corridor');action('Inspect the vent grates','Salted vent grates')
   action('Go to Evacuation Shelter','Evacuation Shelter');action('Study the radio log','The list read over the radio')
   action('Go to Ventilation Corridor','Ventilation Corridor')
   action('Re-salt the vent grates' if ending=='salt' else 'Lead the survivors out through the vents','You ate')
   expect(gm).to_contain_text('ration you gave him')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not network,(errors,network);c.close()
  print(engine,'actual survival outcomes',outcomes,'food spent/shared, odds and both endings persist, exact stats and composer, no API network',flush=True)
