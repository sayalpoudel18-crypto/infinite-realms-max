"""Same-origin save resume with stale unversioned JS after a preview switch.
Run after building old/new previews; use BROWSER=chromium with CHROMIUM_PATH
or the default iPhone-profile WebKit. No hosted traffic.
"""
import functools,http.server,os,threading
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect

old=Path(os.environ.get('OLD_PREVIEW','/tmp/irm-preview162/public'))
new=Path(os.environ.get('NEW_PREVIEW','/tmp/irm-preview164/public'))
class Handler(http.server.SimpleHTTPRequestHandler):
    switched=False
    def translate_path(self,path):
        url=urlsplit(path).path
        # Simulate a cache that still serves all legacy JavaScript from .162.
        root=old if self.switched and not url.startswith('/releases/') and url.endswith('.js') else new if self.switched else old
        self.directory=str(root)
        return super().translate_path(path)
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()
    def log_message(self,*args):pass

server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
base='http://127.0.0.1:'+str(server.server_address[1])
try:
    with sync_playwright() as pw:
        engine=os.environ.get('BROWSER','webkit')
        opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
        with getattr(pw,engine).launch(**opts) as browser:
            config=pw.devices['iPhone 13'] if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
            ctx=browser.new_context(**config);page=ctx.new_page()
            page.goto(base);expect(page.locator('.preview-banner')).to_contain_text('0.9.162-local.2')
            page.locator('#show-creator').click()
            form=page.locator('#create-adventure');form.locator('[name=genre]').select_option('Horror')
            for k,v in {'title':'Old Lantern','setting':'Ash House','hero':'Ari','companion':'Kai','goal':'Survive the night'}.items():
                form.locator('[name='+k+']').fill(v)
            form.get_by_role('button',name='Create adventure').click()
            field=page.locator('#msg');gm=page.locator('.gm').last;sub=page.locator('.sub')
            expect(field).to_be_enabled()
            def send(text,turn,answer):
                field.fill(text);page.locator('#send').click()
                expect(field).to_have_value('');expect(sub).to_contain_text('Turn '+str(turn))
                expect(gm).to_contain_text(answer)
            send('Inspect the scratches on the Entrance Hall door',1,'Scratches from the inside')
            saved=gm.text_content();Handler.switched=True
            page.goto(base+'/?upgrade=1')
            expect(page.locator('.preview-banner')).to_contain_text('0.9.163-local.3')
            page.get_by_role('button',name='Your games',exact=True).click()
            page.get_by_role('button',name='Continue Old Lantern',exact=True).click()
            expect(field).to_be_enabled();expect(sub).to_contain_text('Turn 1');assert gm.text_content()==saved
            send('What is my goal?',1,'Current objective')
            send('Test the entrance door',2,'Entrance check')
            page.reload();expect(field).to_be_enabled();expect(sub).to_contain_text('Turn 2')
            send('Show my stats',2,'Energy: 98/100')
            ctx.close()
            print(engine,'stale legacy modules, saved story resume, continuation and reload passed')
finally:
    server.shutdown()
