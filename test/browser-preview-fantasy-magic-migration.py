"""Actual old Fantasy save at Old Library gains optional practice, not a free spell."""
import os,tempfile,threading,functools,http.server
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
old=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview149-base/public'));new=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview150/public'));engine=os.getenv('BROWSER','webkit')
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
   for k,v in {'title':'Old Vael','setting':'Vael','hero':'Iris','companion':'Ren','goal':'Learn magic'}.items():form.locator('[name='+k+']').fill(v)
   form.get_by_role('button',name='Create adventure').click()
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');expect(f).to_be_enabled(timeout=30000)
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 1')
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 2');old_scene=gm.text_content()
   tmp=Path(d)/'next';tmp.symlink_to(new,target_is_directory=True);os.replace(tmp,link)
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(sub).to_contain_text('Turn 2');assert gm.text_content()==old_scene
   f.fill('What magic can I use?');p.locator('#send').click();expect(gm).to_contain_text('not learned');expect(sub).to_contain_text('Turn 2')
   p.get_by_role('button',name='Practice Lantern Spark',exact=True).click();expect(sub).to_contain_text('Turn 3');expect(gm).to_contain_text('−3 energy')
   outcome='learned' if 'Lantern Spark learned' in gm.inner_text() else 'miss'
   p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000);expect(sub).to_contain_text('Turn 3')
   f.fill('Show my stats');p.locator('#send').click();expect(gm).to_contain_text('Energy: 97/100')
   f.fill('Recap the story');p.locator('#send').click();expect(gm).to_contain_text('1/3 practice attempts');expect(gm).to_contain_text('Strange coins')
   c.close();print(engine,'old scene exact and clue retained, no free spell, real practice',outcome,'persists',flush=True)
 srv.shutdown()
