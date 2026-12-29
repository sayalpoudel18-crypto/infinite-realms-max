"""Actual generated finale advice and irreversible-choice guards in iPhone WebKit."""
import os,secrets,itertools
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
probes={
    'Fantasy':'Give my own ledger to the authorities about taxes',
    'Sci-Fi':'Alert the whole crew about dinner',
    'Mystery':'Send a joke about the file to the newspapers',
    'Horror':'Burn a copy of the journal',
    'Romance':'Read my own letters aloud at the festival',
    'Isekai':'Break the seal on my luggage',
    'Action':'File the council schedule results in my bag',
    'Slice of Life':'Cook dinner for my friend at the festival',
    'Historical':'Present my shopping register to the Emperor',
    'Supernatural':'Calm the monster with food',
}
destinations={
    'Fantasy':('Watchtower','Market Square'),'Sci-Fi':('Command Deck','Command Deck'),
    'Mystery':('Records Office','Records Office'),'Horror':('Entrance Hall','Entrance Hall'),
    'Romance':('Rooftop','Courtyard'),'Isekai':('Sealed Gate','Sealed Gate'),
    'Action':('Training Floor','Gate Lobby'),'Slice of Life':('Morning Market','Morning Market'),
    'Historical':('Palace Gallery','Garden Pavilion'),'Supernatural':('Village Shrine','Forest Path'),
}
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for (genre,probe),index in itertools.product(probes.items(),range(2)):
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        p=ctx.new_page();p.goto(base)
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        btn('New game').click()
        p.locator('#create-adventure select[name=genre]').select_option(genre)
        p.get_by_label('Setting',exact=True).fill('Amber Gate')
        p.get_by_label('Hero',exact=True).fill('Arin')
        p.get_by_label('Companion (optional)').fill('Tess')
        btn('Create adventure').click()
        field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        world=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        custom={'genre':genre,'setting':'Amber Gate','hero':'Arin','companion':'Tess','goal':''}
        # Progress genuine saved playthrough via HTTP; test the critical decisions through UI.
        identity={'world':world,'key':key,'custom':custom}
        d=ctx.request.post(base+'/api/campaign',data=identity).json()
        assert 'Ask your companion about the ending' not in d['director']['options']
        for _ in range(10):
            if len(d['state']['clues'])==4:break
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':d['revision'],'requestId':secrets.token_hex(16),'message':d['director']['options'][0]})
            assert r.ok;d=r.json()
        assert len(d['state']['clues'])==4
        p.reload();expect(field).to_be_enabled()
        before=d['state'];options=d['director']['options'][:2]
        def send(line=None,control=None):
            expect(field).to_be_enabled()
            if control is None:field.fill(line);control=btn('Send')
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
            assert got.value.ok;expect(field).to_have_value('')
            return got.value.json()
        d=send(probe);assert d['state']==before,(genre,d['narration'])
        d=send(control=btn('Ask your companion about the ending'));assert d['state']['turn']==before['turn'] and 'Tess says' in d['narration']
        assert all(o in d['narration'] for o in options)
        snapshot=d['state'];first=d['narration']
        p.reload();expect(field).to_be_enabled()
        d=send('Why?');assert d['state']==snapshot and d['narration']!=first and 'Tess says' in d['narration']
        destination=destinations[genre][index]
        if d['state']['location']==destination:
            other=d['director']['navigation']['destinations'][0]
            d=send(other['command'])
        origin=d['state']['location'];assert origin!=destination
        snapshot=d['state']
        ending=options[index]
        d=send(ending+'?');assert d['state']==snapshot
        d=send(control=btn(ending));assert d['state']['ending']['id']==('a' if index%2==0 else 'b')
        assert d['state']['turn']==snapshot['turn']+1
        assert d['state']['location']==destination
        assert d['director']['navigation']['current']==destination
        assert d['director']['navigation']['previous']==origin
        assert d['state']['clues']==snapshot['clues'] and d['state']['stats']==snapshot['stats']
        p.reload();expect(field).to_be_enabled()
        expect(p.locator('.gm').last).to_contain_text(d['state']['ending']['title'])
        assert not btn('Ask your companion about the ending').is_visible()
        expect(p.locator('.story-title .sub')).to_contain_text(destination)
        btn('Game menu').click()
        locations=p.locator('[data-panel="locations"]')
        if locations.get_attribute('open') is None:locations.locator('summary').click()
        expect(locations).to_contain_text('You are here: '+destination)
        expect(locations).to_contain_text('Previous stop: '+origin)
        assert all(b.is_disabled() for b in locations.get_by_role('button').all())
        ctx.close();print(genre+' '+str(index)+': advice, reload, ending and map passed',flush=True)
