"""Preserve an actual older save and unsent draft through the startup entry change."""
import os,tempfile,threading,functools,http.server,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview154-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview155/public'));engine=os.getenv('BROWSER','webkit')
stable=os.getenv('STABLE_URL')
class Handler(http.server.SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Cache-Control','no-store');return super().end_headers()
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
   p.goto(base+'/?play=a',wait_until='commit',timeout=180000)
   expect(p.locator('.preview-banner')).to_contain_text('0.9.154-local.2',timeout=120000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000)
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 1')
   old_reply=gm.text_content();f.fill('Go to the Sealed Gate')
   if stable:
    Path('/tmp/irm155-stable-ready').touch()
    for _ in range(1200):
     if Path('/tmp/irm155-stable-go').exists():break
     time.sleep(1)
    else:raise RuntimeError('Stable switch not signaled')
   else:
    tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000)
   expect(p.locator('.preview-banner')).to_contain_text('0.9.155-local.2')
   expect(p.locator('#startup')).to_be_hidden();expect(p.locator('#worlds')).to_be_enabled()
   expect(sub).to_contain_text('Turn 1');assert gm.text_content()==old_reply
   expect(f).to_have_value('Go to the Sealed Gate')
   p.locator('#send').click();expect(f).to_have_value('');expect(sub).to_contain_text('Turn 2')
   next_reply=gm.text_content()
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000)
   expect(sub).to_contain_text('Turn 2');assert gm.text_content()==next_reply;expect(f).to_have_value('')
   print(engine,'exact older Afterfall narration and draft survived; actual movement once, cleared composer and reloaded Turn2',flush=True)
   c.close()
 srv.shutdown()
