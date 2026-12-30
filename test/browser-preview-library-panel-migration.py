"""Old same-origin library draft and playing save remain independent after UI upgrade."""
import os,tempfile,threading,functools,http.server,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview153-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview154/public'));engine=os.getenv('BROWSER','webkit')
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
  with getattr(pw,engine).launch(**opts) as browser:
   cfg=pw.devices['iPhone 13'] if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
   if stable:cfg={**cfg,'ignore_https_errors':True}
   c=browser.new_context(**cfg);p=c.new_page()
   p.goto(base,wait_until='commit',timeout=180000)
   expect(p.locator('.preview-banner')).to_contain_text('0.9.153-local.2',timeout=120000)
   expect(p.locator('#world-list .card')).to_have_count(6,timeout=120000)
   def click(id):p.locator('#'+id).click(timeout=60000)
   click('theme-toggle');expect(p.locator('html')).to_have_attribute('data-theme','light')
   click('show-creator');expect(p.locator('#create-adventure')).to_be_visible()
   p.locator('[name=setting]').fill('A preserved draft');p.locator('[name=hero]').fill('Lee')
   click('open-library');p.locator('#filter').fill('Hundredth')
   p.get_by_role('button',name='Play The Hundredth Floor',exact=True).click()
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000)
   f.fill('Check my attempt log');click('send');expect(sub).to_contain_text('Turn 1');old_reply=gm.text_content()
   if stable:
    Path('/tmp/irm154-stable-ready').touch()
    for _ in range(900):
     if Path('/tmp/irm154-stable-go').exists():break
     time.sleep(1)
    else:raise RuntimeError('Stable switch not signaled')
   else:
    tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000)
   expect(p.locator('.preview-banner')).to_contain_text('0.9.154-local.2')
   expect(p.locator('html')).to_have_attribute('data-theme','light');expect(sub).to_contain_text('Turn 1');assert gm.text_content()==old_reply
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 2')
   new_reply=gm.text_content()
   click('worlds');click('show-creator');expect(p.locator('[name=setting]')).to_have_value('A preserved draft');expect(p.locator('[name=hero]')).to_have_value('Lee')
   click('saved-view');expect(p.locator('#create-adventure')).to_have_count(0)
   p.get_by_role('button',name='Continue The Hundredth Floor',exact=True).click()
   expect(f).to_be_enabled(timeout=120000);expect(sub).to_contain_text('Turn 2');assert gm.text_content()==new_reply
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);expect(sub).to_contain_text('Turn 2');assert gm.text_content()==new_reply
   print(engine,'exact old reply and theme, creator draft, later turn and resumed story retained',flush=True)
   c.close()
 srv.shutdown()
