"""Verify chapter and personal aim stay separate for fresh and actual older iPhone saves."""
import os,time,pathlib
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(setting):
        ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page();page.goto(base)
        btn=lambda name:page.get_by_role('button',name=name,exact=True)
        btn('New game').click()
        page.locator('#create-adventure select[name=genre]').select_option('Fantasy')
        page.get_by_label('Setting',exact=True).fill(setting)
        page.get_by_label('Hero',exact=True).fill('Ren')
        page.get_by_label('Companion (optional)').fill('Iris')
        page.get_by_label('Goal (optional)',exact=True).fill('become an immortal')
        btn('Create adventure').click()
        expect(page.get_by_role('textbox',name='Your message')).to_be_enabled()
        world=page.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        key=page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        return {'ctx':ctx,'page':page,'btn':btn,'setting':setting,'world':world,'key':key}
    def send(s,line=None,control=None):
        p=s['page'];field=p.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        if control is None:
            if line is None:control=p.locator('.sug .pick').first
            else:field.fill(line);control=s['btn']('Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,(line,got.value.status)
        expect(field).to_have_value('')
        return got.value.json()
    def resume(s):
        p=s['page'];p.goto(base);s['btn']('Your games').click();s['btn']('Continue '+s['setting']).click()
        expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",s['world'])==s['key']
    def menu(s,status):
        p=s['page'];s['btn']('Game menu').click();panel=p.locator('[data-panel="story"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text('Chapter goal:')
        expect(panel).to_contain_text('Personal aim: become an immortal')
        expect(panel).to_contain_text(status)
        assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        s['btn']('Close').click()
    a=start('The Crimson Gate')
    if upgrade:
        old=send(a)['state'];assert len(old['clues'])==1 and 'become an immortal' in old['clues'][0]
        b=start('The Amber Gate')
        for _ in range(10):
            result=send(b)
            if result['state'].get('ending'):break
        finished=result['state'];assert finished['ending']['id']=='a'
        assert 'become an immortal' in finished['quests'][0]['description']
        print('BEFORE_READY',flush=True)
        for i in range(120):
            try:
                if a['ctx'].request.get(base+'/api/health',timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('No upgrade')
        resume(a);resume(b)
        d=send(a,'What is my goal?')
        for key in ['stats','clues','turn','progression','quests','memory']:
            assert d['state'][key]==old[key],key
        done=send(b,'What did I achieve?')
        for key in ['stats','clues','turn','progression','quests','memory','ending']:
            assert done['state'][key]==finished[key],key
        assert 'Chapter completed' in done['narration'] and 'not tracked' in done['narration']
        menu(b,'Chapter completed')
        b['ctx'].close()
    else:
        d=send(a,'What is my goal?');assert d['state']['turn']==0
    assert 'Personal aim' in d['narration'] and 'become an immortal' in d['narration']
    menu(a,'Gather evidence')
    for _ in range(10):
        if len(d['state']['clues'])==4:break
        d=send(a)
    assert len(d['state']['clues'])==4
    before=d['state'];reply=send(a,'Did I achieve my goal?')
    assert 'not tracked' in reply['narration'] and reply['state']==before
    assert 'become an immortal' not in send(a,'What is the truth?')['narration']
    menu(a,'Evidence collected')
    d=send(a,control=a['page'].locator('.sug .pick').nth(1))
    assert d['state']['ending']['id']=='b'
    assert 'Chapter complete' in d['narration'] and 'not tracked' in d['narration']
    after=d['state'];a['page'].reload()
    d=send(a,'What did I achieve?');assert d['state']==after
    assert 'Chapter completed' in d['narration'] and 'Justice by the Book' in d['narration']
    menu(a,'Chapter completed')
    a['btn']('Game menu').click()
    journal=a['page'].locator('[data-panel="journal"]')
    if journal.get_attribute('open') is None:journal.locator('summary').click()
    with a['page'].expect_download() as dl:a['btn']('Download story journal').click()
    content=pathlib.Path(dl.value.path()).read_text()
    assert 'Chapter goal:' in content and 'Personal aim: become an immortal' in content
    assert 'not tracked' in content
    a['ctx'].close()
print('iPhone WebKit: chapter progress and separate personal aim, truthful ending, reload and journal passed'+(' with active and completed .31 saves' if upgrade else ''),flush=True)
