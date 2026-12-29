"""Free guest mysteries have no eight-turn deadline; actual counts and endings persist."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for i,(genre,world,setting) in enumerate([('Fantasy',None,'Ashen Crossing'),('Mystery',None,'Paper Lantern'),(None,'p10','The Summoner’s Village')]):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        btn=lambda label:p.get_by_role('button',name=label,exact=True)
        p.goto(base+('/?play='+world if world else '/'))
        if genre:
            btn('New game').click()
            expect(p.locator('#create-adventure')).to_contain_text('no turn deadline')
            p.locator('#create-adventure select[name=genre]').select_option(genre)
            p.get_by_label('Setting',exact=True).fill(setting)
            p.get_by_label('Hero',exact=True).fill('Arin')
            p.get_by_label('Companion (optional)').fill('Tessa')
            p.get_by_label('Goal (optional)').fill('Learn a new skill')
            btn('Create adventure').click()
        f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        if not world:world=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        def send(line,tap=False):
            expect(f).to_be_enabled()
            if not tap:f.fill(line)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                btn(line if tap else 'Send').click()
            assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
            return got.value.json()
        def menu(phrase):
            btn('Game menu').click();panel=p.locator('[data-panel="story"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            expect(panel.locator('#story-time')).to_contain_text(phrase)
            btn('Close').click()
        def reload():
            p.reload();expect(f.or_(btn('Your games')).first).to_be_visible()
            if not f.is_visible():
                btn('Your games').click();btn('Continue '+setting).click()
            expect(f).to_be_enabled()
            assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)==key
        d=send('How much time do I have?')
        assert d['state']['turn']==0 and 'no turn limit' in d['narration']
        menu('0 story turns taken')
        for _ in range(9):
            line=d['director']['navigation']['destinations'][0]['command'];d=send(line)
        assert d['state']['turn']==9 and not d['state']['clues'] and not d['state'].get('ending')
        reload();old=d['state'];d=send('Did I run out of time?')
        assert d['state']==old and 'no turn limit' in d['narration']
        menu('9 story turns taken')
        d=send('Can I rest without missing the deadline?');assert d['state']==old and 'Nothing is queued' in d['narration']
        for _ in range(14):
            if d['state'].get('ending'):break
            d=send(d['director']['options'][0],tap=True)
        assert d['state'].get('ending') and len(d['state']['clues'])==4
        old=d['state'];reload();d=send('Show story time')
        assert d['state']==old and 'chapter is complete' in d['narration']
        menu('4/4 clues. This chapter is complete')
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not errors,errors
        ctx.close();print(genre or world,'fresh guest, nine extra moves, ending, same key and menu passed',flush=True)
