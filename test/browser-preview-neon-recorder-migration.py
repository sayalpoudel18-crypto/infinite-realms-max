"""Old signed camera report stays exactly; optional new private memo starts empty."""
import os,tempfile,threading,functools,http.server
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview152-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview153/public'));engine=os.getenv('BROWSER','webkit')
class Handler(http.server.SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Cache-Control','no-store');return super().end_headers()
 def log_message(self,*args):pass
with tempfile.TemporaryDirectory() as d:
 link=Path(d)/'site';link.symlink_to(old,target_is_directory=True)
 srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=link));threading.Thread(target=srv.serve_forever,daemon=True).start()
 base='http://127.0.0.1:'+str(srv.server_address[1])
 with sync_playwright() as pw:
  opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
  with getattr(pw,engine).launch(**opts) as browser:
   c=browser.new_context(**(pw.devices['iPhone 13'] if engine=='webkit' else {'viewport':{'width':1440,'height':900}}));p=c.new_page()
   p.goto(base+'/?play=n');f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 1')
   f.fill('Sign the camera discrepancy report');p.locator('#send').click();expect(sub).to_contain_text('Turn 2');expect(gm).to_contain_text('dispatch');old_reply=gm.text_content()
   tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(sub).to_contain_text('Turn 2');assert gm.text_content()==old_reply
   f.fill('Show my inventory');p.locator('#send').click();expect(gm).to_contain_text('Pocket Recorder ×1');expect(gm).not_to_contain_text('Recorded case memo')
   p.get_by_role('button',name='Record case memo',exact=True).click();expect(sub).to_contain_text('Turn 3');expect(gm).to_contain_text('1 finding')
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(sub).to_contain_text('Turn 3')
   f.fill('Play back case memo');p.locator('#send').click();expect(gm).to_contain_text('forty minutes');expect(gm).to_contain_text('1 of 1')
   f.fill('Does Pike trust me?');p.locator('#send').click();expect(gm).to_contain_text('He signed the clock comparison with you')
   f.fill('Show my inventory');p.locator('#send').click();expect(gm).to_contain_text('Recorded case memo ×1');expect(sub).to_contain_text('Turn 3')
   c.close();print(engine,'exact old signed report retained, no free memo, new private recorded finding and trust persist')
 srv.shutdown()
