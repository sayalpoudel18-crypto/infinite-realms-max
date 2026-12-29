"""Real guest trial offers protect optional training resources until postponed."""
import os,secrets
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,prism,chamber,skill in [('h-fire','Take the Prism Trial with Lin','Steady the practice seal','Ember Thread'),('h-dual','Take the Prism Trial independently','Redirect the surge','Steam Spiral')]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(base+'/?play='+world)
        f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        key=p.evaluate("w=>localStorage.getItem('irm-v1-key-'+w)",world)
        identity={'world':world,'key':key};d=ctx.request.post(base+'/api/campaign',data=identity).json()
        def api(line):
            global d
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':d['revision'],'requestId':secrets.token_hex(16),'message':line})
            assert r.ok,line;d=r.json();return d
        def btn(name,scope=p):return scope.get_by_role('button',name=name,exact=True)
        def send(line=None,button=None):
            global d
            expect(f).to_be_enabled()
            if button is None:f.fill(line);button=btn('Send')
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:button.click()
            assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
            d=got.value.json();return d
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']:api(line)
        for level,choice in [(3,prism),(6,chamber)]:
            for _ in range(40):
                a=d['state']['stats']
                if d['state']['progression']['level']==level and a['qi']==a['qiMax'] and a['xp']>=level*3:break
                api('Rest' if a['energy']<6 else 'Train to the next stage')
            assert d['state']['progression']['level']==level
            while d['state']['stats']['energy']<12:api('Rest')
            if not d['state'].get('trainingFocus'):api('Practice measured steps')
            p.reload();expect(f).to_be_enabled()
            send('Break through');snapshot=d['state'];assert snapshot['cultivation']['trialOffer']['ready']
            p.reload();expect(btn('Postpone the trial')).to_be_visible()
            btn('Game menu').click();panel=p.locator('[data-panel="cultivation"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            expect(panel).to_contain_text('choice waiting')
            for command in ['Spar with the training effigy','Practice measured steps','Use '+('Still Breath' if level==3 else skill)]:
                expect(btn(command,panel)).to_be_disabled()
            if level==6:expect(btn('Spar with Qi',panel)).to_be_disabled()
            btn('Close').click()
            for line in ['Spar','Spar with Qi','Practice measured steps','Use Still Breath','Postpone the trial?','Do not postpone the trial','Postpone the trial; Spar']:
                d=send(line);assert d['state']==snapshot and not d['resolved'],line
                if line in ['Spar','Spar with Qi','Practice measured steps','Use Still Breath']:assert 'Postpone the trial' in d['narration']
            d=send(button=btn('Postpone the trial'));assert not d['resolved'] and 'postponed' in d['narration']
            assert 'trialOffer' not in d['state']['cultivation']
            for field in ['turn','stats','progression','clues','trainingFocus','trainingShield','inventory','techniqueMastery']:
                assert d['state'].get(field)==snapshot.get(field),field
            p.reload();expect(f).to_be_enabled();expect(btn('Postpone the trial')).to_have_count(0)
            btn('Game menu').click();panel=p.locator('[data-panel="cultivation"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            expect(btn('Spar with the training effigy',panel)).to_be_enabled()
            btn('Close').click()
            send('Break through');expect(btn(choice)).to_be_visible()
            d=send(button=btn(choice));assert d['state']['progression']['level']==level+1
            assert d['state']['stats']['energy']==snapshot['stats']['energy']-4
            assert d['state']['trainingFocus']==snapshot['trainingFocus']
            assert d['state']['turn']==snapshot['turn']+1
        assert not errors,errors
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        ctx.close();print(world,'both trials, menu locks, typed read-only guards, postpone, reload and earned route passed',flush=True)
