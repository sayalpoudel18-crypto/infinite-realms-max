import os,tempfile,threading,functools,http.server
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview146-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview147-final/public'))
engine=os.getenv('BROWSER','chromium')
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
   p.goto(base+'/?play=p8');f=p.locator('#msg');g=p.locator('.gm').last;s=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   f.fill('Show my inventory');p.locator('#send').click();expect(g).to_contain_text('Traveller’s Kit');expect(g).not_to_contain_text('Warm apple seed')
   p.locator('#action-choices .pick').first.click();expect(s).to_contain_text('Turn 1');expect(g).to_contain_text('Only the old pear tree is warm')
   old_clue=g.text_content();tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(s).to_contain_text('Turn 1');assert g.text_content()==old_clue
   f.fill('Show my inventory');p.locator('#send').click();expect(g).to_contain_text('Warm apple seed ×1');expect(s).to_contain_text('Turn 1')
   p.get_by_role('button',name='Try warming a frozen pear',exact=True).click();expect(g).to_contain_text('pear cannot be saved');expect(s).to_contain_text('Turn 2')
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(s).to_contain_text('Turn 2')
   f.fill('Show my inventory');p.locator('#send').click();expect(g).to_contain_text('Warm apple seed ×1');expect(g).not_to_contain_text('Warm apple seed ×2')
   c.close();print(engine,'actual old opening retained after first clue, seed restored exactly once and failure survives reload',flush=True)
 srv.shutdown()
