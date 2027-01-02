"""Real guest: use a carried Pocket Recorder for earned private evidence, both endings."""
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
  for ending in ['police','confront']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];network=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:network.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=n',wait_until='domcontentloaded',timeout=90000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   turn=0
   def ask(line,answer):
    f.fill(line);p.locator('#send').click();expect(gm).to_contain_text(answer,timeout=30000);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
   def action(line,answer):
    global turn
    f.fill(line);p.locator('#send').click();turn+=1;expect(sub).to_contain_text('Turn '+str(turn),timeout=30000);expect(gm).to_contain_text(answer);expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('')
   ask('Who is the victim?','Ivo Senn')
   ask('Can I take fingerprints?','no medical cause of death or fingerprint result')
   ask('Use my recorder','spoken copy')
   ask('Can I record a copy of the footage?','not video footage')
   ask('Does Pike trust me?','recorded trust: 0')
   ask('Record case memo','Inspect the camera footage first')
   action('Inspect the camera footage','The feed drifts forty minutes')
   action('Sign the camera discrepancy report' if ending=='police' else 'Keep the camera discrepancy private','dispatch' if ending=='police' else 'Only you have the clock comparison')
   action('Record case memo','Private case memo recorded: 1 finding')
   ask('Show my inventory','Recorded case memo ×1')
   ask('Record case memo','already contains every finding')
   ask('Play back case memo','forty minutes')
   action('Examine the ceiling duct','Fresh scratches on the duct hatch')
   ask('Play back case memo','1 of 2')
   ask('Is my case memo up to date?','out of date')
   ask('What is missing from my case memo?','not yet recorded these earned findings')
   ask("What's on my case memo?",'1 of 2')
   expect(gm).not_to_contain_text('lab-grade disinfectant')
   action('Update my case memo','2 findings')
   ask('Is my case memo complete?','contains every earned finding')
   action('Go to Tower Lobby','Tower Lobby')
   action('Check the elevator access logs','Quill’s badge on Elevator 2')
   action('Go to Crime Scene 14','Crime Scene 14')
   action('Share the badge log with Pike' if ending=='police' else 'Keep the badge log private','22:10' if ending=='police' else 'earlier camera report is unchanged')
   action('Go to Service Roof','Service Roof')
   action('Search the service roof','The loop recorder')
   expect(p.get_by_role('button',name='Record case memo',exact=True)).to_be_visible()
   action('Record case memo','4 findings')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Play back case memo','4 of 4')
   expect(gm).to_contain_text('Quill’s fingerprints')
   ask('Recap the story','Private Pocket Recorder memo')
   action('Go to Crime Scene 14' if ending=='police' else 'Go to Tower Lobby','Crime Scene 14' if ending=='police' else 'Tower Lobby')
   action('Hand the evidence to Officer Pike' if ending=='police' else 'Confront Dr. Quill with the recorder','private spoken account of 4 earned findings')
   expect(gm).to_contain_text('dispatch copy')
   expect(p.get_by_role('button',name='Play back case memo',exact=True)).to_be_visible()
   ask('Play back case memo','4 of 4')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not network,(errors,network);c.close()
  print(engine,'actual private memo snapshots and updates, held item, camera/badge privacy, both endings, composer; zero network API',flush=True)
