"""Real guest playtest: Rank Zero is a clearance, not zero power."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','chromium')
with sync_playwright() as pw:
    opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    if base.startswith('https://') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
    with getattr(pw,engine).launch(**opts) as b:
        for ending in ['a','b']:
            cfg={**pw.devices['iPhone 13']} if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
            if 'proxy' in opts:cfg['ignore_https_errors']=True
            c=b.new_context(**cfg);p=c.new_page();errors=[];api=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
            p.goto(base+'/?play=p6',wait_until='domcontentloaded',timeout=60000)
            f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
            expect(gm).to_contain_text('Rank 0. No field clearance.',timeout=30000)
            expect(f).to_be_enabled();turn=0
            def ask(line,expected):
                f.fill(line);p.locator('#send').click()
                expect(gm).to_contain_text(expected,timeout=30000)
                expect(f).to_have_value('');expect(f).to_be_enabled()
                expect(sub).to_contain_text('Turn '+str(turn))
            def act(line=None):
                global turn
                old=gm.inner_text()
                if line:
                    f.fill(line);p.locator('#send').click()
                else:p.locator('#action-choices .pick').first.click()
                turn+=1;expect(sub).to_contain_text('Turn '+str(turn),timeout=30000)
                expect(f).to_be_enabled();expect(gm).not_to_have_text(old)
            ask('Why am I rank zero?','not zero strength')
            ask('Who is Dex?','hunting partner')
            ask('Ask Dex why he is helping me','wrong number can cost')
            p.reload(wait_until='domcontentloaded',timeout=90000)
            ask('Ask him why','brother')
            ask('Can I challenge the council?','cannot settle the case yet')
            act()
            ask('Why is my rank so low?','not verified your actual strength')
            act();act()
            ask('What does my test prove?','not the exact rank')
            act();act();act()
            ask('What is my power?','Verified rank: Rank 3')
            ask('What happens if I file the results with the council?','Neither decision has been made')
            if ending=='a':
                act('Go to Training Floor');act('Challenge Guild Master Drake on the Training Floor')
                expect(gm).to_contain_text('A Place on the Roster')
                ask('What is my power?','Public rank: Rank 0')
            else:
                act('File the results with the council');expect(gm).to_contain_text('The Corrected Record')
                ask('What is my power?','Public rank: Rank 3')
            p.reload(wait_until='domcontentloaded',timeout=90000)
            expect(sub).to_contain_text('Turn '+str(turn))
            expect(gm).to_contain_text('Verified rank: Rank 3')
            assert not errors and not api,(errors,api)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            c.close()
            print(engine,ending,'rank uncertainty, partner motive, reload, distinct actions and ending verified',flush=True)
