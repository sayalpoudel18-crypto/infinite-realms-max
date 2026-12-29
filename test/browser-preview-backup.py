"""Real r1-to-r2 origin upgrade, distinct root steps and encrypted local exports."""
import os,tempfile,threading,functools,http.server
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
OLD=Path(os.getenv('OLD_PREVIEW','/tmp/irm-preview125/public'))
NEW=Path(os.getenv('NEW_PREVIEW','/tmp/irm-preview126-r2/public'))
BASE=os.getenv('BASE_URL')
engine=os.getenv('BROWSER','webkit')
class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        return super().end_headers()
    def log_message(self,*args):pass
    def do_GET(self):
        if 'If-Modified-Since' in self.headers:del self.headers['If-Modified-Since']
        return super().do_GET()
with tempfile.TemporaryDirectory() as d:
    directory=Path(d)/'site'
    if not BASE:
        directory.symlink_to(OLD,target_is_directory=True)
        server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=directory))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        base='http://127.0.0.1:'+str(server.server_address[1])
    else:base=BASE.rstrip('/')
    with sync_playwright() as pw:
        kw={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
        if BASE and os.getenv('HTTPS_PROXY'):kw['proxy']={'server':os.environ['HTTPS_PROXY']}
        with getattr(pw,engine).launch(**kw) as browser:
            profile=dict(pw.devices['iPhone 13']) if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
            if BASE and os.getenv('HTTPS_PROXY'):profile['ignore_https_errors']=True
            ctx=browser.new_context(**profile,accept_downloads=True);p=ctx.new_page();errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(base+'/?play=h',wait_until='domcontentloaded');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled(timeout=30000)
            choice=p.get_by_role('button',name='Investigate my spirit roots',exact=True);expect(choice).to_be_visible();choice.click()
            expect(p.locator('.gm').last).to_contain_text('star-shaped fracture')
            expect(p.locator('.sub')).to_contain_text('Turn 1')
            if not BASE:
                # Old served files really used v.125 and the original duplicate suggestion.
                expect(p.get_by_text('Browser-only playtest · v0.9.125',exact=True)).to_be_visible();expect(choice).to_be_visible()
                tmp=Path(d)/'next';tmp.symlink_to(NEW,target_is_directory=True);os.replace(tmp,directory)
                p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000)
                expect(p.get_by_text('Browser-only playtest · v0.9.126-local.2',exact=True)).to_be_visible()
                expect(p.locator('.sub')).to_contain_text('Turn 1')
            else:expect(p.get_by_text('Browser-only playtest · v0.9.126-local.2',exact=True)).to_be_visible()
            next_choice=p.get_by_role('button',name='Inspect the prism',exact=True)
            expect(next_choice).to_be_visible();expect(choice).to_have_count(0);next_choice.click()
            expect(p.locator('.gm').last).to_contain_text('Dark-silver motes')
            expect(p.locator('.sub')).to_contain_text('Turn 2');expect(f).to_have_value('')
            expect(p.get_by_role('button',name='Go to Sect Archive',exact=True)).to_be_visible()
            if engine=='webkit':p.get_by_role('button',name='Game menu',exact=True).click()
            backup=p.locator('[data-panel="backup"]');backup.locator('summary').click()
            phrase='correct-horse-2026'
            def download(button,name):
                backup.get_by_label('New transfer passphrase').fill(phrase)
                with p.expect_download(timeout=30000) as dl:backup.get_by_role('button',name=button,exact=True).click()
                path=Path(d)/name;dl.value.save_as(path)
                assert 'star-shaped fracture' not in path.read_text()
                return path
            current=download('Download encrypted backup','current.json')
            if not BASE:previous=download('Download previous-version checkpoint','previous.json')
            # Same origin: restore prior copy without modifying the live run.
            if engine=='webkit':p.get_by_role('button',name='Close',exact=True).click()
            p.get_by_role('button',name='Worlds',exact=True).click()
            def restore(page,path,turn,bad=False):
                page.get_by_role('button',name='Restore local backup').click()
                form=page.locator('#restore-campaign')
                form.locator('input[type=file]').set_input_files(path)
                form.get_by_label('File passphrase').fill('incorrect-passphrase' if bad else phrase)
                form.get_by_role('button',name='Open playthrough').click()
                if bad:expect(form.locator('#restore-status')).to_contain_text('passphrase is wrong',timeout=30000);return
                expect(page.get_by_role('textbox',name='Your message')).to_be_enabled(timeout=30000)
                expect(page.locator('.sub')).to_contain_text('Turn '+str(turn))
            restore(p,previous if not BASE else current,1 if not BASE else 2)
            expect(p.locator('#story-heading')).to_contain_text('restored copy',ignore_case=True)
            p.get_by_role('button',name='Worlds',exact=True).click()
            p.goto(base+'/?play=h',wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000)
            expect(p.locator('.sub')).to_contain_text('Turn 2')
            # Fresh browser: bad passphrase must not import; correct passphrase recovers real state.
            fresh=browser.new_context(**profile);q=fresh.new_page();q.goto(base,wait_until='domcontentloaded')
            restore(q,current,2,bad=True)
            q.locator('#restore-campaign').get_by_label('File passphrase').fill(phrase)
            q.locator('#restore-campaign').get_by_role('button',name='Open playthrough').click()
            expect(q.get_by_role('textbox',name='Your message')).to_be_enabled(timeout=30000)
            expect(q.locator('.sub')).to_contain_text('Turn 2')
            expect(q.locator('.gm').last).to_contain_text('Dark-silver motes')
            assert not errors,errors
            fresh.close();ctx.close()
            print(engine,'previous working save migration, next-action fix, encrypted export, bad passphrase, separate-copy restore, persistent original passed',flush=True)
    if not BASE:server.shutdown()
