"""Old saved cards remain visible/unchanged when the new library has no history."""
import os,tempfile,threading,functools,http.server
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview147-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview148/public'))
engine=os.getenv('BROWSER','webkit')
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
   for id in ['p8','p1']:
    p.goto(base+'/?play='+id);expect(p.locator('#msg')).to_be_enabled()
   p.locator('#msg').fill('Search the courtyard for dropped letters');p.locator('#send').click();expect(p.locator('.sub')).to_contain_text('Turn 1')
   clue=p.locator('.gm').last.text_content()
   p.get_by_role('button',name='Worlds',exact=True).click()
   p.get_by_role('button',name='Your games',exact=True).click()
   expect(p.locator('#world-list .card')).to_have_count(2)
   p.get_by_role('button',name='Pin Farm and Fox',exact=True).click()
   tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='domcontentloaded')
   p.get_by_role('button',name='Your games',exact=True).click()
   expect(p.locator('#world-list .card h3')).to_have_text(['Farm and Fox','Letters at Maple Academy'])
   expect(p.get_by_role('button',name='Unpin Farm and Fox',exact=True)).to_be_visible()
   p.get_by_role('button',name='Continue Letters at Maple Academy',exact=True).click()
   expect(p.locator('#msg')).to_be_enabled();expect(p.locator('.sub')).to_contain_text('Turn 1');assert p.locator('.gm').last.text_content()==clue
   p.get_by_role('button',name='Worlds',exact=True).click()
   p.get_by_role('button',name='Unpin Farm and Fox',exact=True).click()
   expect(p.locator('#world-list .card h3')).to_have_text(['Letters at Maple Academy','Farm and Fox'])
   p.get_by_role('button',name='Continue Farm and Fox',exact=True).click();expect(p.locator('#msg')).to_be_enabled();expect(p.locator('.sub')).to_contain_text('Turn 0')
   c.close();print(engine,'old two saves/pin retained, exact Turn 1 evidence, new recency only after actual successful reopen',flush=True)
 srv.shutdown()
