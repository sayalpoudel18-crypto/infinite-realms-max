"""Old Orion guest already past the shudder retains exact clue and turn, with no retroactive report."""
import os,tempfile,threading,functools,http.server,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview156-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview157/public'));engine=os.getenv('BROWSER','webkit')
stable=os.getenv('STABLE_URL')
class Handler(http.server.SimpleHTTPRequestHandler):
 def end_headers(self):self.send_header('Cache-Control','no-store');return super().end_headers()
 def log_message(self,*args):pass
with tempfile.TemporaryDirectory() as d:
 link=Path(d)/'site';link.symlink_to(old,target_is_directory=True)
 srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=link));threading.Thread(target=srv.serve_forever,daemon=True).start()
 base=stable or 'http://127.0.0.1:'+str(srv.server_address[1])
 with sync_playwright() as pw:
  opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
  if stable:opts['proxy']={'server':os.environ['HTTPS_PROXY']}
  with getattr(pw,engine).launch(**opts) as b:
   cfg=pw.devices['iPhone 13'] if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
   if stable:cfg={**cfg,'ignore_https_errors':True}
   c=b.new_context(**cfg);p=c.new_page()
   p.goto(base+'/?play=s',wait_until='commit',timeout=180000)
   expect(p.locator('.preview-banner')).to_contain_text('0.9.156-local.2',timeout=120000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000)
   turn=0
   def send(line,expected_turn,answer=None):
    f.fill(line);p.locator('#send').click();expect(f).to_have_value('');expect(f).to_be_enabled(timeout=120000);expect(sub).to_contain_text('Turn '+str(expected_turn))
    if answer:expect(gm).to_contain_text(answer)
   for line in ['Analyze the signal','Go to Signal Lab','Run a voiceprint analysis in the lab','Go to bridge','Check the navigation chart','Go to Cargo Hold','Examine the survey beacons in the cargo hold','Go to bridge']:
    turn+=1;send(line,turn)
   expect(gm).to_contain_text('shudders')
   old_reply=gm.text_content()
   if stable:
    Path('/tmp/irm157-stable-ready').touch()
    for _ in range(1200):
     if Path('/tmp/irm157-stable-go').exists():break
     time.sleep(1)
    else:raise RuntimeError('Stable switch not signaled')
   else:
    tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000)
   expect(p.locator('.preview-banner')).to_contain_text('0.9.157-local.2')
   expect(sub).to_contain_text('Turn 8');assert gm.text_content()==old_reply
   send('Review the ship systems report',8,'No ship systems report has been recorded')
   send('Can I check oxygen?',8,'post-pull')
   send('Check life support',9,'after the shudder')
   result=gm.text_content()
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);expect(sub).to_contain_text('Turn 9');assert gm.text_content()==result
   send('Review the ship systems report',9,'after the shudder');assert 'initial check' not in gm.text_content()
   send('Can I use my survey tablet?',9,'4/4')
   print(engine,'older exact Turn8 shudder, no retroactive report, genuine Turn9 diagnostic, four clues and reload passed',flush=True)
   c.close()
 srv.shutdown()
