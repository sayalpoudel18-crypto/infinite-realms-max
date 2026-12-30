"""Old court story retains exact witness decision; no free copy appears."""
import os,tempfile,threading,functools,http.server
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview151-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview152/public'));engine=os.getenv('BROWSER','webkit')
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
   p.goto(base+'/?play=v');f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 1')
   f.fill('Keep Odile out of it');p.locator('#send').click();expect(sub).to_contain_text('Turn 2');expect(gm).to_contain_text('my name stays in this room');old_reply=gm.text_content()
   tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(sub).to_contain_text('Turn 2');assert gm.text_content()==old_reply
   f.fill('Show my inventory');p.locator('#send').click();expect(gm).to_contain_text('Engagement Contract ×1');expect(gm).not_to_contain_text('Marked contract copy')
   p.get_by_role('button',name='Copy the contract',exact=True).click();expect(sub).to_contain_text('Turn 3');expect(gm).to_contain_text('−2 in-game gold')
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(sub).to_contain_text('Turn 3')
   f.fill('Did Odile testify?');p.locator('#send').click();expect(gm).to_contain_text('her name stays private')
   f.fill('Show my stats');p.locator('#send').click();expect(gm).to_contain_text('Gold: 48')
   f.fill('Review my contract copy');p.locator('#send').click();expect(gm).to_contain_text('kept privately');expect(gm).to_contain_text('ink comparison was not recorded');expect(sub).to_contain_text('Turn 3')
   c.close();print(engine,'old exact private witness retained, no free copy, actual gold and item after upgrade')
 srv.shutdown()
