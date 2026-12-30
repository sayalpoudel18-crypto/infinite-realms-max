"""Fresh browser Orion: previously ignored natural questions and phase reports."""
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
  for ending in ('turn','beacon'):
   c=b.new_context(**cfg);p=c.new_page();errors=[];network=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:network.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=s',wait_until='commit',timeout=180000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000)
   turn=0
   def submit(line,answer,delta=0,tap=False):
    global turn
    if tap:p.get_by_role('button',name=line,exact=True).click()
    else:f.fill(line);p.locator('#send').click()
    turn+=delta;expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   submit('What equipment do I have?','Survey Tablet ×1')
   submit('Can I check life support?','1 energy')
   submit('Can I use my survey tablet?','0/4')
   submit('Can I contact home?','Nothing was sent')
   submit('Can I repair the ship?','No mechanical fault')
   submit('What supplies are left?','does not track oxygen')
   submit('Can I check oxigen?','No numeric oxygen')
   submit('What happened to our crew?','No crew casualty')
   submit('Check life support?','No action taken')
   submit('Check life support and then Rest','one instruction')
   submit('Check life support','initial check',1,True)
   submit('Check oxygen','saved reading')
   submit('Analyze the signal','signature',1)
   submit('Go to Signal Lab','Signal Lab',1)
   submit('Run a voiceprint analysis in the lab','99.8%',1)
   submit('Go to bridge','Bridge',1)
   submit('Check the navigation chart','with no thruster burn',1)
   submit('Go to Cargo Hold','Cargo Hold',1)
   submit('Examine the survey beacons in the cargo hold','shudders',1)
   submit('Check oxygen','Return to the bridge')
   submit('Go to bridge','Bridge',1)
   submit('Can I check oxygen?','post-pull')
   submit('Check oxygen','after the shudder',1)
   submit('What supplies are left?','Energy: 98/100')
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000)
   submit('Review the ship systems report','after the shudder');expect(gm).to_contain_text('initial check')
   submit('Recap the story','Ship systems report')
   if ending=='beacon':submit('Go to Cargo Hold','Cargo Hold',1)
   submit('Change course away from Orion' if ending=='turn' else 'Destroy the Orion beacon','systems report remains',1)
   submit('Review the ship systems report','after the shudder')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not network,(errors,network)
   c.close();print(engine,ending,'eight natural queries, two reports, costs, reload, recap, ending, composer passed',flush=True)
