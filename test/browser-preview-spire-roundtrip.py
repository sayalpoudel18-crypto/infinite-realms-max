"""Isolated same-origin rollback: .144 checkpoint -> .145 gear -> .144 restored copy -> .145 resumed gear.
No public alias changes. Private notes are deliberately separate from encrypted backup.
"""
import os,tempfile,threading,functools,http.server
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
OLD=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview144-rollback/public'));NEW=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview145-rollback/public'))
engine=os.getenv('BROWSER','webkit')
class Handler(http.server.SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Cache-Control','no-store');return super().end_headers()
 def log_message(self,*args):pass
 def do_GET(self):
  if 'If-Modified-Since' in self.headers:del self.headers['If-Modified-Since']
  return super().do_GET()
with tempfile.TemporaryDirectory() as d:
 directory=Path(d)/'site';directory.symlink_to(OLD,target_is_directory=True)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=directory))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 base='http://127.0.0.1:'+str(server.server_address[1])
 def switch(target):
  tmp=Path(d)/'next';tmp.symlink_to(target,target_is_directory=True);os.replace(tmp,directory)
 with sync_playwright() as pw:
  kw={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
  with getattr(pw,engine).launch(**kw) as browser:
   profile={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}} if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
   errors=[];api=[]
   def page():
    c=browser.new_context(**profile,accept_downloads=True);p=c.new_page()
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
    return c,p
   ctx,p=page()
   def ready(page,version,turn):
    expect(page.locator('#msg')).to_be_enabled(timeout=30000)
    expect(page.locator('.preview-banner')).to_contain_text('0.9.'+version+'-local.2')
    expect(page.locator('.sub')).to_contain_text('Turn '+str(turn))
   def ask(page,text,content,turn):
    n=page.locator('.gm').count();page.locator('#msg').fill(text);page.locator('#send').click()
    expect(page.locator('.gm')).to_have_count(n+1,timeout=30000)
    expect(page.locator('.gm').last).to_contain_text(content,timeout=30000);expect(page.locator('.sub')).to_contain_text('Turn '+str(turn));expect(page.locator('#msg')).to_have_value('')
   def menu(page,open=True):
    if engine=='webkit':page.locator('#game-menu' if open else '#close-menu').click()
   def panel(page,name):
    el=page.locator('[data-panel='+name+']')
    if not el.evaluate('(x)=>x.open'):el.locator('summary').click()
    return el
   note='Synthetic pre-release route note: keep the stretcher rope.'
   phrase='rollback-checkpoint-test-only'
   def download(page,which,name):
    backup=panel(page,'backup');backup.get_by_label('New transfer passphrase').fill(phrase)
    with page.expect_download(timeout=30000) as dl:backup.get_by_role('button',name=which,exact=True).click()
    path=Path(d)/name;dl.value.save_as(path)
    contents=path.read_text();assert note not in contents and 'Spare rescue sling' not in contents
    return path
   def restore(page,path,version,turn,bad=False):
    page.get_by_role('button',name='Restore local backup',exact=True).click()
    form=page.locator('#restore-campaign');form.locator('input[type=file]').set_input_files(path)
    form.get_by_label('File passphrase').fill('incorrect-passphrase' if bad else phrase)
    form.get_by_role('button',name='Open playthrough').click()
    if bad:expect(form.locator('#restore-status')).to_contain_text('passphrase is wrong',timeout=30000);return
    ready(page,version,turn);expect(page.locator('#story-heading')).to_contain_text('restored copy',ignore_case=True)
   p.goto(base+'/?play=p5');ready(p,'144',0)
   p.locator('#action-choices .pick').first.click();ready(p,'144',1)
   clue=p.locator('.gm').last.text_content();assert 'Your score lost the points' in clue
   ask(p,'Show my stats','Gold: 50',1);expect(p.locator('.gm').last).to_contain_text('Energy: 100/100')
   ask(p,'Show my inventory','Traveller’s Kit',1);expect(p.locator('.gm').last).not_to_contain_text('Spare rescue sling')
   menu(p);notes=panel(p,'notes');notes.locator('#my-notes').fill(note);notes.locator('#my-notes').blur()
   expect(notes.locator('#notes-download')).to_be_enabled(timeout=30000)
   with p.expect_download(timeout=30000) as dl:notes.locator('#notes-download').click()
   note_file=Path(d)/'private-notes.txt';dl.value.save_as(note_file);assert note in note_file.read_text()
   pre=download(p,'Download encrypted backup','pre.json')
   menu(p,False)
   switch(NEW);p.reload(wait_until='domcontentloaded');ready(p,'145',1)
   menu(p);expect(panel(p,'notes').locator('#my-notes')).to_have_value(note);menu(p,False)
   p.get_by_role('button',name='Buy a spare rescue sling',exact=True).click();ready(p,'145',2)
   expect(p.locator('.gm').last).to_contain_text('Spare rescue sling ×1')
   p.reload(wait_until='domcontentloaded');ready(p,'145',2)
   ask(p,'Show my stats','Gold: 47',2);expect(p.locator('.gm').last).to_contain_text('Energy: 98/100')
   ask(p,'Show my inventory','Spare rescue sling',2)
   menu(p);expect(panel(p,'notes').locator('#my-notes')).to_have_value(note)
   post=download(p,'Download encrypted backup','post.json');auto=download(p,'Download previous-version checkpoint','auto.json')
   menu(p,False)
   # Revert only the isolated local harness. Restore an older file into a separate run.
   switch(OLD);p.goto(base+'/?rollback=1');expect(p.locator('.preview-banner')).to_contain_text('0.9.144-local.2')
   restore(p,pre,'144',1,bad=True)
   form=p.locator('#restore-campaign');form.get_by_label('File passphrase').fill(phrase);form.get_by_role('button',name='Open playthrough').click();ready(p,'144',1)
   expect(p.locator('#story-heading')).to_contain_text('restored copy',ignore_case=True)
   ask(p,'Show my stats','Gold: 50',1);expect(p.locator('.gm').last).to_contain_text('Energy: 100/100')
   ask(p,'Show my inventory','Traveller’s Kit',1);expect(p.locator('.gm').last).not_to_contain_text('Spare rescue sling')
   ask(p,'Show my clues','Your score lost the points',1)
   menu(p);expect(panel(p,'notes').locator('#my-notes')).to_have_value('');menu(p,False)
   p.locator('#action-choices .pick').first.click();ready(p,'144',2);expect(p.locator('.sub')).to_contain_text('Training Floor')
   # Test automatic prior-version snapshot independently in old build.
   qctx,q=page();q.goto(base);restore(q,auto,'144',1)
   ask(q,'Show my stats','Gold: 50',1);expect(q.locator('.gm').last).to_contain_text('Energy: 100/100')
   ask(q,'Show my inventory','Traveller’s Kit',1);expect(q.locator('.gm').last).not_to_contain_text('Spare rescue sling')
   ask(q,'Show my clues','Your score lost the points',1);qctx.close()
   # Restore the newer file only in the newer build, stay separate from old restored run.
   switch(NEW);rctx,r=page();r.goto(base);restore(r,post,'145',2)
   ask(r,'Show my stats','Gold: 47',2);expect(r.locator('.gm').last).to_contain_text('Energy: 98/100')
   ask(r,'Did we buy a spare rescue sling?','in your inventory',2);menu(r);expect(panel(r,'notes').locator('#my-notes')).to_have_value('');menu(r,False);rctx.close()
   # The original newer run still exists in its original browser and owns its private note.
   p.goto(base+'/?play=p5');ready(p,'145',2);ask(p,'Show my inventory','Spare rescue sling',2);menu(p);expect(panel(p,'notes').locator('#my-notes')).to_have_value(note)
   assert not errors and not api,(errors,api)
   ctx.close()
   print(engine,'manual pre-upgrade and automatic prior checkpoint restored in actual predecessor; old turn/gear/resources verified, older copy continued; newer file restored in new build and original private note intact; no public alias/API traffic',flush=True)
 server.shutdown()
