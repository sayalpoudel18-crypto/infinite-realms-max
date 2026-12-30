"""Old Afterfall gift is not recreated; new self-meal uses remaining pack."""
import os,tempfile,threading,functools,http.server
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview150-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview151/public'));engine=os.getenv('BROWSER','webkit')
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
   p.goto(base+'/?play=a');f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 1')
   f.fill('Give Tomas a ration');p.locator('#send').click();expect(sub).to_contain_text('Turn 2');expect(gm).to_contain_text('1 ration pack left');gift=gm.text_content()
   tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(sub).to_contain_text('Turn 2');assert gm.text_content()==gift
   f.fill('Show my inventory');p.locator('#send').click();expect(gm).to_contain_text('Ration Pack ×1');expect(sub).to_contain_text('Turn 2')
   p.get_by_role('button',name='Eat a ration',exact=True).click();expect(sub).to_contain_text('Turn 3');expect(gm).to_contain_text('−1 Ration Pack');expect(gm).to_contain_text('0 ration packs left')
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(sub).to_contain_text('Turn 3')
   f.fill('Review my ration sharing');p.locator('#send').click();expect(gm).to_contain_text('Medic Tomas');expect(gm).to_contain_text('0 ration packs')
   f.fill('Review my meal preparation');p.locator('#send').click();expect(gm).to_contain_text('Rations eaten: 1');expect(gm).to_contain_text('Meal preparation available');expect(sub).to_contain_text('Turn 3')
   print(engine,'exact old gift and one remaining pack retained; new meal spends it once, gift and preparation persist')
   c.close()
 srv.shutdown()
