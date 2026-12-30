"""Real old custom game with a scene prop remains unchanged on upgrade."""
import os,tempfile,threading,functools,http.server
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview148-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview149/public'));engine=os.getenv('BROWSER','webkit')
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
   p.goto(base);p.locator('#show-creator').click();form=p.locator('#create-adventure')
   for k,v in {'title':'Old Moonfall','setting':'Moonfall Academy','hero':'Ari','companion':'Kai','opening':'Kai hands me a sealed envelope.'}.items():form.locator('[name='+k+']').fill(v)
   form.get_by_role('button',name='Create adventure').click()
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
   expect(f).to_be_enabled(timeout=30000);p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 1');clue=gm.text_content()
   tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(sub).to_contain_text('Turn 1');assert gm.text_content()==clue
   f.fill('Ask Kai about the envelope');p.locator('#send').click();expect(gm).to_contain_text('does not track it as a carried item');expect(sub).to_contain_text('Turn 1')
   f.fill('Show my inventory');p.locator('#send').click();expect(gm).to_contain_text('Traveller’s Kit');expect(gm).not_to_contain_text('Keepsake:');expect(sub).to_contain_text('Turn 1')
   c.close();print(engine,'old exact clue, opening scene and inventory retained; no invented keepsake or turn',flush=True)
 srv.shutdown()
