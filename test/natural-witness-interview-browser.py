"""Natural interviews on iPhone WebKit, including a real legacy-save migration."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ.get('BASE_URL','http://127.0.0.1:3134').rstrip('/')
target=os.getenv('TARGET_VERSION')
genres=['Fantasy','Sci-Fi','Mystery','Horror','Romance','Isekai','Action','Slice of Life','Historical','Supernatural']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(genre):
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base)
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        btn('New game').click()
        p.locator('#create-adventure select[name=genre]').select_option(genre)
        setting='Silver Orchard '+genre
        p.get_by_label('Setting',exact=True).fill(setting)
        p.get_by_label('Hero',exact=True).fill('Ren')
        p.get_by_label('Companion (optional)').fill('Tess')
        btn('Create adventure').click()
        expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        world=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        def send(line=None):
            field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
            control=p.locator('.sug .pick').first
            if line is not None:field.fill(line);control=btn('Send')
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
            assert got.value.ok,(line,got.value.status)
            expect(field).to_have_value('')
            return got.value.json()
        for _ in range(8):
            d=send()
            if len(d['state']['clues'])==2:break
        assert len(d['state']['clues'])==2
        if d['director']['options'][0].startswith('Go to '):d=send()
        prompt=d['director']['options'][0]
        assert prompt.startswith('Ask '),prompt
        # The director can identify the witness by role in its current location.
        field=p.get_by_role('textbox',name='Your message')
        def resume():
            p.goto(base)
            expect(field.or_(btn('Your games')).first).to_be_visible()
            if not field.is_visible():
                btn('Your games').click();btn('Continue '+setting).click()
            expect(field).to_be_enabled()
            assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)==key
        # NPC names are supplied by the read-only scene question, not the hidden clue.
        roster=send('Who can I talk to?')
        presenters=[line.split(', ')[0] for line in roster['narration'].splitlines() if line and line.split(', ')[0]!='Tess']
        witness=next(n for n in presenters if prompt.startswith('Ask '+n+' '))
        send('Greet '+witness)
        saved=send('Show my stats')['state']
        return ctx,p,send,resume,witness,saved
    runs=[start(g) for g in ['Mystery','Isekai']] if target else (start(g) for g in genres)
    if target:
        print('BEFORE_READY',flush=True)
        for _ in range(120):
            try:
                if runs[0][0].request.get(base+'/api/health',timeout=2000).json()['version']==target:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('No upgrade')
    for i,(ctx,p,send,resume,witness,saved) in enumerate(runs):
        resume()
        d=send('Ask '+witness+' what they know' if i%2==0 or target else 'What did you see?')
        assert len(d['state']['clues'])==3 and d['state']['turn']==saved['turn']+1,d
        assert d['state']['stats']['xp']==saved['stats']['xp']+2
        assert d['state']['clues'][:2]==saved['clues']
        after=d['state']
        resume()
        d=send('Ask '+witness+' what happened')
        assert after['clues'][2] in d['narration'] and d['state']==after,d
        ctx.close()
        print(witness+': current interview and repeat after reload passed',flush=True)
print('iPhone WebKit: '+('actual old saves upgraded' if target else 'all 10 genres')+' passed')
