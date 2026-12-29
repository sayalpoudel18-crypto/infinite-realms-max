"""First-time Blackwood playthrough with meaningful fear and escape questions."""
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
            p.goto(base+'/?play=p14',wait_until='domcontentloaded',timeout=60000)
            f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
            expect(gm).to_contain_text('Wynn asked you to come',timeout=30000);expect(f).to_be_enabled()
            turn=0
            def ask(line,expected):
                f.fill(line);p.locator('#send').click()
                expect(gm).to_contain_text(expected,timeout=30000);expect(f).to_have_value('');expect(f).to_be_enabled()
                expect(sub).to_contain_text('Turn '+str(turn))
            def act(line=None):
                global turn
                old=gm.inner_text()
                if line:
                    f.fill(line);p.locator('#send').click()
                else:p.locator('#action-choices .pick').first.click()
                turn+=1;expect(sub).to_contain_text('Turn '+str(turn),timeout=30000)
                expect(f).to_be_enabled();expect(gm).not_to_have_text(old)
            ask('What is in the house?','do not know what is in the house')
            ask('Try opening the front door','will not open')
            ask('Ask Wynn why they are scared','miss the third note')
            p.reload(wait_until='domcontentloaded',timeout=90000)
            ask('Ask them why','sounded like a memory')
            ask('What happens if I whistle back?','one turn and 2 energy')
            if ending=='a':
                act('Whistle back');expect(gm).to_contain_text('−2 energy')
                ask('Did I whistle back?','repeated your own note')
                ask('Whistle back','No time or energy spent')
                if engine=='webkit':p.locator('#game-menu').click()
                p.locator('[data-panel=journal] summary').click()
                expect(p.get_by_text('Whistle test',exact=True)).to_be_visible()
                if engine=='webkit':p.locator('#close-menu').click()
            else:ask('Did I whistle back?','not whistled back')
            act();act();act()
            ask('What is in the cellar?','warm chains')
            act();act();act()
            ask('Can we leave the house?','two deliberate ways out')
            ask('What happens if I burn the journal?','destroys the physical proof')
            act('Burn the journal and seal the cellar' if ending=='a' else 'Confront Father Aldous at the cellar door')
            expect(gm).to_contain_text('wish we still had the journal' if ending=='a' else 'outside as proof')
            ask('Can I go outside?','journal was burned' if ending=='a' else 'immediate escape succeeded')
            p.reload(wait_until='domcontentloaded',timeout=90000)
            expect(sub).to_contain_text('Turn '+str(turn));expect(gm).to_contain_text('journal was burned' if ending=='a' else 'immediate escape succeeded')
            assert not errors and not api,(errors,api)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            c.close()
            print(engine,ending,'motive, locked door, optional echo, two endings and reload verified',flush=True)
