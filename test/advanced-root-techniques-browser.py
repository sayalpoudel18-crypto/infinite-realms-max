"""Two real advanced root paths; mobile UI makes costs, unlocks and benefits visible."""
import os,secrets
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,name,cost,energy in [('h-wood','Jade Lattice',20,6),('h','Star Compression',18,4)]:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play='+world)
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        identity={'world':world,'key':page.evaluate("(id)=>localStorage.getItem('irm-v1-key-'+id)",world)}
        current=ctx.request.post(base+'/api/campaign',data=identity).json()
        def api(line):
            global current
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':current['revision'],'requestId':secrets.token_hex(16),'message':line})
            assert r.ok,line
            current=r.json()
        def ui(line=None,button=None):
            global current
            if button is None:
                field.fill(line); button=page.get_by_role('button',name='Send',exact=True)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                button.click()
            assert got.value.ok,line
            current=got.value.json()
            expect(field).to_have_value('')
            expect(field).to_be_enabled()
        def guide():
            menu=page.get_by_role('button',name='Game menu',exact=True)
            if menu.get_attribute('aria-expanded')!='true': menu.click()
            panel=page.locator('[data-panel="cultivation"]')
            if panel.get_attribute('open') is None: panel.locator('summary').click()
            return panel.locator('.technique').filter(has=page.get_by_text(name,exact=True))
        if world=='h':
            assert name not in [t['name'] for t in current['state']['cultivation']['techniques']]
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']:
            api(line)
        page.reload()
        expect(field).to_be_enabled()
        card=guide()
        expect(card).to_contain_text('Unlocks at Qi Condensation')
        expect(card.get_by_role('button',name='Use '+name,exact=True)).to_have_count(0)
        page.get_by_role('button',name='Close',exact=True).click()
        ui('Use '+name)
        assert 'unlocks at Qi Condensation' in current['narration']
        for _ in range(40):
            state=current['state']
            if state['progression']['level']==3 and state['stats']['qi']==100 and state['stats']['energy']>=4:
                break
            api('Rest' if state['stats']['energy']<state['cultivation']['training']['cost'] or state['progression']['level']==3 and state['stats']['qi']==100 else 'Train to the next stage')
        else: raise AssertionError('Could not prepare Prism Trial')
        api('Take the Prism Trial independently')
        assert current['state']['progression']['level']==4
        api('Rest')
        for _ in range(3): api('Use Still Breath')
        page.reload(); expect(field).to_be_enabled()
        card=guide()
        expect(card).to_contain_text(str(cost)+' Qi · '+str(energy)+' energy')
        button=card.get_by_role('button',name='Use '+name,exact=True)
        expect(button).to_be_enabled()
        before=current['state']['stats']
        ui(button=button)
        assert current['state']['stats']['qi']==before['qi']-cost
        assert current['state']['stats']['energy']==before['energy']-energy
        assert current['state']['stats']['xp']==before['xp']+3
        assert current['state']['stats']['hp']==before['hp']
        assert 'gain 3 XP' in current['narration']
        if world=='h-wood': assert 'recover 0 HP' in current['narration']
        page.reload()
        card=guide()
        expect(card).to_contain_text('2 more successful uses to reach Practiced')
        page.get_by_role('button',name='Close',exact=True).click()
        snapshot=current['state']
        ui('Use '+name+'; Rest')
        assert current['state']==snapshot
        ui('Ask Lin about '+name)
        assert 'No action taken' in current['narration']
        assert current['state']==snapshot
        assert not errors,errors
        ctx.close()
print('iPhone WebKit: both advanced root techniques unlock after Prism Trial, exact costs, typed safeguards and mastery reload passed')
