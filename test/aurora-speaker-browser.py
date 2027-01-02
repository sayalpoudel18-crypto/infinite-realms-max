"""Exercise the optional Aurora line after a same-origin older-save upgrade."""
import functools,http.server,os,tempfile,threading
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
old=Path(os.environ.get('OLD_PREVIEW','/tmp/irm-prev164/public'))
new=Path(os.environ.get('NEW_PREVIEW','/tmp/irm-preview166/public'))
class Handler(http.server.SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Cache-Control','no-store');super().end_headers()
 def log_message(self,*args):pass
with tempfile.TemporaryDirectory() as d:
 link=Path(d)/'site';link.symlink_to(old,target_is_directory=True)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=link))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 base='http://127.0.0.1:'+str(server.server_address[1])
 try:
  with sync_playwright() as pw:
   with pw.webkit.launch() as browser:
    for cfg in [pw.devices['iPhone 13'],{'viewport':{'width':1440,'height':900}}]:
     tmp=Path(d)/'old';tmp.symlink_to(old,target_is_directory=True);os.replace(tmp,link)
     ctx=browser.new_context(**cfg);p=ctx.new_page();p.goto(base+'/?play=p12')
     f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
     expect(f).to_be_enabled(timeout=30000)
     for _ in range(16):
      if p.get_by_role('button',name='Call the station tug for a private rescue',exact=True).count():break
      p.locator('#action-choices .pick').first.click();expect(f).to_be_enabled()
     else:raise AssertionError('Rescue choice not reached')
     before=sub.text_content()
     tmp=Path(d)/'new';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
     p.reload();expect(f).to_be_enabled(timeout=30000);expect(p.locator('.preview-banner')).to_contain_text('0.9.165-local.2')
     assert sub.text_content()==before
     p.get_by_role('button',name='Keep the speaker open',exact=True).click()
     expect(gm).to_contain_text('No names were broadcast')
     f.fill('Keep the speaker open');p.locator('#send').click();expect(gm).to_contain_text('No extra turn spent')
     p.reload();expect(f).to_be_enabled(timeout=30000)
     p.get_by_role('button',name='Call the station tug for a private rescue',exact=True).click()
     expect(gm).to_contain_text('Kai keeps the private line open')
     ctx.close();print('PASS old save, private line, repeat guard and ending',cfg.get('viewport'),flush=True)
 finally:server.shutdown()
