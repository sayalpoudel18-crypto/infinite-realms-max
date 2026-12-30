"""Same-origin older working save and exact 2,500-character draft survive upgrade."""
import os,tempfile,threading,functools,http.server,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview159-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview160/public'));engine=os.getenv('BROWSER','webkit')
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
   c=b.new_context(**cfg);p=c.new_page();p.goto(base+'/?play=h-fire',wait_until='commit',timeout=180000)
   expect(p.locator('.preview-banner')).to_contain_text('0.9.159-local.2',timeout=120000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000)
   f.fill('Cultivate');p.locator('#send').click();expect(sub).to_contain_text('Turn 1');expect(f).to_have_value('');old_reply=gm.text_content()
   draft='A'*2493+'THE END';assert len(draft)==2500;f.fill(draft);expect(f).to_have_value(draft)
   if stable:
    Path('/tmp/irm160-stable-ready').touch()
    for _ in range(1200):
     if Path('/tmp/irm160-stable-go').exists():break
     time.sleep(1)
    else:raise RuntimeError('Stable switch not signaled')
   else:
    tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);expect(p.locator('.preview-banner')).to_contain_text('0.9.160-local.2')
   expect(sub).to_contain_text('Turn 1');assert gm.text_content()==old_reply;expect(f).to_have_value(draft);expect(p.locator('#composer-length')).to_have_text('2,500 / 2,500 characters')
   f.focus();f.evaluate('e=>e.setSelectionRange(e.value.length,e.value.length)');p.keyboard.insert_text(' DO NOT SEND');expect(f).to_have_value(draft+' DO NOT SEND');expect(p.locator('#send')).to_be_disabled()
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);expect(f).to_have_value(draft+' DO NOT SEND');expect(p.locator('#send')).to_be_disabled();expect(sub).to_contain_text('Turn 1')
   f.fill('Cultivate');p.locator('#send').click();expect(sub).to_contain_text('Turn 2');expect(f).to_have_value('')
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);expect(sub).to_contain_text('Turn 2');expect(f).to_have_value('')
   print(engine,'old exact Turn1/draft retained, overlength tail preserved across reload, subsequent legitimate Turn2 cleared',flush=True);c.close()
 srv.shutdown()
