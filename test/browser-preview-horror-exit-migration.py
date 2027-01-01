"""Old custom Horror guest after first clue; preserve exact saved dialogue."""
import os,tempfile,threading,functools,http.server,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview161-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview162/public'));engine=os.getenv('BROWSER','webkit')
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
   c=b.new_context(**cfg);p=c.new_page()
   p.goto(base,wait_until='commit',timeout=180000);expect(p.locator('.preview-banner')).to_contain_text('0.9.161-local.2',timeout=120000);expect(p.locator('#show-creator')).to_be_enabled(timeout=120000)
   p.locator('#show-creator').click();form=p.locator('#create-adventure');form.locator('[name=genre]').select_option('Horror')
   for k,v in {'title':'Old Lantern','setting':'Ash House','hero':'Ari','companion':'Kai','goal':'Survive the night'}.items():form.locator('[name='+k+']').fill(v)
   form.get_by_role('button',name='Create adventure').click()
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=120000)
   def send(line,expected_turn,answer=None):
    f.fill(line);p.locator('#send').click();expect(f).to_have_value('');expect(f).to_be_enabled(timeout=120000);expect(sub).to_contain_text('Turn '+str(expected_turn))
    if answer:expect(gm).to_contain_text(answer)
   send('Inspect the scratches on the Entrance Hall door',1,'Scratches from the inside')
   old_reply=gm.text_content()
   if stable:
    Path('/tmp/irm162-stable-ready').touch()
    for _ in range(1200):
     if Path('/tmp/irm162-stable-go').exists():break
     time.sleep(1)
    else:raise RuntimeError('Stable switch not signaled')
   else:
    tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);expect(p.locator('.preview-banner')).to_contain_text('0.9.162-local.2')
   expect(sub).to_contain_text('Turn 1');assert gm.text_content()==old_reply
   send('Show my stats',1,'Energy: 100/100')
   send('Review the exit check',1,'No exit check is recorded')
   send('Test the entrance door',2,'Entrance check')
   result=gm.text_content()
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);expect(sub).to_contain_text('Turn 2');assert gm.text_content()==result
   send('Show my stats',2,'Energy: 98/100')
   send('Recap the story',2,'Scratches from the inside');expect(gm).to_contain_text('Entrance check')
   send('Test the entrance door',2,'already tested')
   print(engine,'exact old Turn1 scratches, no retroactive exit test, genuine paid Turn2 check and reload passed',flush=True);c.close()
 srv.shutdown()
