"""Two actual .31 guest saves retain state and preferences across the .68 upgrade."""
import os,secrets,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3137').rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    saves=[]
    for world in ['p14','h-wood']:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        page=ctx.new_page()
        assert ctx.request.get(base+'/api/health').json()['version']=='0.9.31'
        page.goto(base+'/?play='+world)
        expect(page.get_by_role('textbox',name='Your message')).to_be_enabled()
        identity={'world':world,'key':page.evaluate("(id)=>localStorage.getItem('irm-v1-key-'+id)",world)}
        current=ctx.request.post(base+'/api/campaign',data=identity).json()
        def send(line):
            global current
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':current['revision'],'requestId':secrets.token_hex(16),'message':line})
            assert r.ok,line
            current=r.json()
        if world=='p14':
            for _ in range(5):
                if len(current['state']['clues'])==2:break
                send(current['director']['options'][0])
            assert current['state']['location']=='l2'
            assert len(current['state']['clues'])==2
        else:
            for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']:send(line)
            for _ in range(50):
                state=current['state']
                if state['progression']['level']==3 and state['stats']['qi']==100 and state['stats']['energy']>=4:break
                send('Rest' if state['stats']['energy']<state['cultivation']['training']['cost'] or state['progression']['level']==3 and state['stats']['qi']==100 else 'Train to the next stage')
            else:raise AssertionError('Trial not ready')
            send('Take the Prism Trial independently');send('Rest')
            for _ in range(3):send('Use Still Breath')
            send('Tell Jae my name is Sprig')
            assert current['state']['techniqueMastery']['Still Breath']==3
        page.reload()
        page.get_by_role('button',name='Game menu',exact=True).click()
        panel=page.locator('[data-panel="reading"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        panel.get_by_label('When I tap a choice').select_option('draft')
        page.get_by_role('button',name='Close',exact=True).click()
        saves.append((ctx,page,identity,current['state']))
    print('BEFORE_READY: .31 Blackwood and Wood guests, draft mode saved',flush=True)
    for _ in range(90):
        try:
            if saves[0][0].request.get(base+'/api/health',timeout=10000).json()['version']==target:break
        except Exception:pass
        time.sleep(2)
    else:raise AssertionError('Target missing')
    for ctx,page,identity,before in saves:
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn '+str(before['turn']))
        current=ctx.request.post(base+'/api/campaign',data={**identity,'resumeOnly':True}).json()
        for key in ['stats','progression','clues','turn','characterMemory','techniqueMastery']:
            assert current['state'].get(key)==before.get(key),key
        assert current['state']['location']==('Cellar' if identity['world']=='p14' else before['location'])
        field=page.get_by_role('textbox',name='Your message')
        if identity['world']=='p14':
            command='Count the steps with Wynn'
            choice=page.get_by_role('button',name=command,exact=True)
            key,value='wynnSupport','count'
        else:
            profile=current['state']['cultivation']
            assert [r['reached'] for r in profile['roadmap']]==[3,1,0,0] and profile['roadmap'][1]['entryCleared']
            page.get_by_role('button',name='Game menu',exact=True).click()
            panel=page.locator('[data-panel="realm-map"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            expect(panel).to_contain_text('4/12 stages reached')
            expect(panel).to_contain_text('Prism Trial · Passed.')
            panel=page.locator('[data-panel="lantern-lesson"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            command='Teach Jae steady breathing'
            choice=panel.get_by_role('button',name=command,exact=True)
            key,value='lanternLesson','teach'
        choice.click()
        expect(field).to_have_value(command)
        actual=ctx.request.post(base+'/api/campaign',data={**identity,'resumeOnly':True}).json()['state']
        assert actual==current['state'], 'drafting must not mutate the saved campaign'
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            page.get_by_role('button',name='Send',exact=True).click()
        result=got.value.json()['state']
        assert result[key]==value and result['turn']==before['turn']+1
        assert result['stats']['xp']==before['stats']['xp'] and result['clues']==before['clues']
        page.reload()
        expect(field).to_have_value('')
        expect(page.locator('.sub')).to_contain_text('Turn '+str(result['turn']))
        actual=ctx.request.post(base+'/api/campaign',data={**identity,'resumeOnly':True}).json()['state']
        assert actual[key]==value and actual['stats']==result['stats']
        ctx.close()
print('iPhone WebKit: actual .31 Blackwood and Wood progress and preference preserved; roadmap and side story choice draft safely')
