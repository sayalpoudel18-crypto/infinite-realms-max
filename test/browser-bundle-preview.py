"""Local only: exercise bundled startup and same-origin saves across preview releases."""
import os, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect

roots=[os.environ['OLD_PREVIEW_ROOT'],os.environ['NEW_PREVIEW_ROOT']]
selected=[0]
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=roots[selected[0]],**kwargs)
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
base='http://127.0.0.1:'+str(server.server_port)
try:
    with sync_playwright() as pw:
        for cfg in [{'viewport':{'width':1440,'height':900}},{**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568}}]:
            selected[0]=0
            with pw.webkit.launch() as browser:
                c=browser.new_context(**cfg);p=c.new_page();errors=[];requests=[]
                p.on('pageerror',lambda e:errors.append(str(e)))
                p.goto(base+'/?play=p3',wait_until='domcontentloaded')
                expect(p.get_by_text('Browser-only playtest · v0.9.168-local.1')).to_be_visible()
                f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled(timeout=30000)
                def send(t,answer):
                    f.fill(t);p.get_by_role('button',name='Send',exact=True).click()
                    expect(f).to_have_value('');expect(f).to_be_enabled()
                    expect(p.locator('.gm').last).to_contain_text(answer)
                send('Inspect the summoning circle','One rune in the circle copies')
                f.fill('An unsent note')
                selected[0]=1
                p.on('request',lambda r:requests.append(r.url))
                p.route('**/game.js',lambda r:r.abort(),times=1)
                p.reload(wait_until='domcontentloaded')
                expect(p.locator('#startup-status')).to_contain_text('The game could not load')
                p.locator('#startup-retry').click()
                expect(p.get_by_text('Browser-only playtest · v0.9.168-local.2')).to_be_visible()
                expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('An unsent note')
                expect(p.locator('.gm').last).to_contain_text('One rune in the circle copies')
                send('Ask my companion where her sister is','sister is Petra')
                p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled(timeout=30000)
                expect(p.locator('.you').last).to_contain_text('Ask my companion where her sister is')
                assert not [u for u in requests if '/engine/' in u or u.endswith('/local-api.js')],requests
                assert not errors,errors
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
                print('Bundled startup, interrupted load, old save and draft passed',cfg['viewport'],flush=True)
                c.close()
finally:
    server.shutdown();server.server_close()
