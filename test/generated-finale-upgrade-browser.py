"""Actual .31 generated saves retain progress and get safer ending discussions."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/');target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(genre,setting):
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True);p=ctx.new_page();p.goto(base)
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        btn('New game').click();p.locator('#create-adventure select[name=genre]').select_option(genre)
        p.get_by_label('Setting',exact=True).fill(setting)
        p.get_by_label('Hero',exact=True).fill('Arin');p.get_by_label('Companion (optional)').fill('Tess')
        btn('Create adventure').click();expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        world=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        return {'ctx':ctx,'p':p,'btn':btn,'setting':setting,'world':world,'key':key}
    def send(g,line=None,control=None):
        p=g['p'];f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        if control is None:
            if line is None:control=p.locator('.sug .pick').first
            else:f.fill(line);control=g['btn']('Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok;expect(f).to_have_value('');return got.value.json()
    def resume(g):
        p=g['p'];p.goto(base);f=p.get_by_role('textbox',name='Your message')
        expect(f.or_(g['btn']('Your games')).first).to_be_visible()
        if not f.is_visible():g['btn']('Your games').click();g['btn']('Continue '+g['setting']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
    sessions=[]
    for genre,setting,completed in [('Sci-Fi','Old Amber Station',False),('Isekai','Old Jade Gate',False),('Fantasy','Old Silver Hall',True)]:
        g=start(genre,setting)
        for _ in range(10):
            d=send(g)
            if completed and d['state'].get('ending') or not completed and len(d['state']['clues'])==4:break
        assert bool(d['state'].get('ending'))==completed
        sessions.append((g,d['state'],completed))
    print('BEFORE_READY',flush=True)
    for _ in range(120):
        try:
            if sessions[0][0]['ctx'].request.get(base+'/api/health',timeout=2000).json()['version']==target:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('upgrade not started')
    for g,before,completed in sessions:
        resume(g)
        # .31 exposed internal custom location IDs; the current API displays labels.
        old_places={'Old Amber Station':{'l1':'Command Deck','l2':'Engineering Bay','l3':'Airlock Gallery'},
                    'Old Jade Gate':{'l1':'Summoning Hall','l2':'Guild Hall','l3':'Sealed Gate'},
                    'Old Silver Hall':{'l1':'Market Square','l2':'Old Library','l3':'Watchtower'}}
        expected_location=old_places[g['setting']][before['location']]
        if completed:
            assert not g['btn']('Ask your companion about the ending').is_visible()
            d=send(g,'Show my clues')
            assert d['state']==before or all(d['state'].get(f)==before.get(f) for f in ['stats','turn','clues','quests','ending','memory','progression'])
            assert d['state']['location']==expected_location
        else:
            probe='Alert the whole crew about dinner' if g['setting']=='Old Amber Station' else 'Break the seal on my luggage'
            d=send(g,probe)
            assert not d['state'].get('ending') and d['state']['turn']==before['turn']
            for f in ['stats','clues','quests','memory','inventory','progression']:assert d['state'].get(f)==before.get(f),f
            assert d['state']['location']==expected_location
            d=send(g,control=g['btn']('Ask your companion about the ending'))
            assert 'Tess says' in d['narration'] and d['state']['turn']==before['turn']
            g['p'].reload();expect(g['p'].get_by_role('textbox',name='Your message')).to_be_enabled()
            d=send(g,'Why?');assert 'No ending chosen' in d['narration']
            d=send(g,control=g['btn'](d['director']['options'][1]))
            assert d['state']['ending']['id']=='b' and d['state']['turn']==before['turn']+1
            destination='Command Deck' if g['setting']=='Old Amber Station' else 'Sealed Gate'
            assert d['state']['location']==destination
            assert d['director']['navigation']['current']==destination
            expected_location=destination
        g['p'].reload();expect(g['p'].get_by_role('textbox',name='Your message')).to_be_enabled()
        expect(g['p'].locator('.story-title .sub')).to_contain_text(expected_location)
        g['btn']('Game menu').click()
        journal_panel=g['p'].locator('[data-panel="journal"]')
        if journal_panel.get_attribute('open') is None:journal_panel.locator('summary').click()
        with g['p'].expect_download() as got:g['btn']('Download story journal').click()
        journal=open(got.value.path(),encoding='utf-8').read()
        assert ' · '+expected_location in journal and d['state']['ending']['title'] in journal
        g['ctx'].close();print(g['setting']+': genuine .31 save preserved and correct ending behavior',flush=True)
