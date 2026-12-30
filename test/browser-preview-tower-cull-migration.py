"""Old private-log Tower run already past the cull stays exact; no retroactive calibration."""
import os,tempfile,threading,functools,http.server,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview155-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview156/public'));engine=os.getenv('BROWSER','webkit')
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
   p.goto(base+'/?play=t',wait_until='commit',timeout=180000)
   expect(p.locator('.preview-banner')).to_contain_text('0.9.155-local.2',timeout=120000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000)
   turn=0
   def send(line,expected_turn,answer=None):
    f.fill(line);p.locator('#send').click();expect(f).to_have_value('');expect(f).to_be_enabled(timeout=120000);expect(sub).to_contain_text('Turn '+str(expected_turn))
    if answer:expect(gm).to_contain_text(answer)
   for line in ['Read the interface log','Keep the log to yourself','Go upstairs','Inspect the stairwell wall','Go to Tower Lobby','Question Warden Iri','Go to Stairwell Landing','Go to Tower Lobby']:
    turn+=1;send(line,turn)
   expect(gm).to_contain_text('first cull begins')
   old_reply=gm.text_content()
   if stable:
    Path('/tmp/irm156-stable-ready').touch()
    for _ in range(1200):
     if Path('/tmp/irm156-stable-go').exists():break
     time.sleep(1)
    else:raise RuntimeError('Stable switch not signaled')
   else:
    tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000)
   expect(p.locator('.preview-banner')).to_contain_text('0.9.156-local.2')
   expect(sub).to_contain_text('Turn 8');assert gm.text_content()==old_reply
   send('Can I check my status window?',8,'not calibrated')
   send('Calibrate wristband',8,'first cull has already begun')
   send('Can I help Kade rescue the recruits?',8,'55%')
   send('Help Kade guide the recruits to safety',9,'Cull rescue')
   result=gm.text_content();assert 'succeeded' in result or 'failed' in result
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);expect(sub).to_contain_text('Turn 9');assert gm.text_content()==result
   send('Review the cull response',9,'Cull rescue')
   send('Can I show Kade the log?',9,'missed the chance')
   print(engine,'older private log and exact Turn8 cull retained, no free calibration, actual rescue Turn9 and reload passed',flush=True)
   c.close()
 srv.shutdown()
