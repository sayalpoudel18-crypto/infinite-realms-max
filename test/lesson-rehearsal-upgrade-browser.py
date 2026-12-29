"""Verify old public .31 Maple and Hollow Star saves gain optional scenes safely."""
import os,secrets,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3137').rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    saves=[]
    for world in ['p1','h-wood']:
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
        if world=='p1':
            send('Search the courtyard for dropped letters')
            send('Go to Music Room')
            assert current['state']['location']=='l2'
            assert len(current['state']['clues'])==1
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
        saves.append((ctx,page,identity,current['state']))
    print('BEFORE_READY: old .31 Maple and Wood saves',flush=True)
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
        assert current['state']['location']==('Music Room' if identity['world']=='p1' else before['location'])
        if identity['world']=='p1':
            choice=page.get_by_role('button',name='Keep time for Mina’s rehearsal',exact=True)
            key,value='minaSupport','practice'
        else:
            page.get_by_role('button',name='Game menu',exact=True).click()
            panel=page.locator('[data-panel="lantern-lesson"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            choice=panel.get_by_role('button',name='Teach Jae steady breathing',exact=True)
            key,value='lanternLesson','teach'
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:choice.click()
        result=got.value.json()['state']
        assert result[key]==value and result['turn']==before['turn']+1
        assert result['stats']['xp']==before['stats']['xp'] and result['clues']==before['clues']
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn '+str(result['turn']))
        actual=ctx.request.post(base+'/api/campaign',data={**identity,'resumeOnly':True}).json()['state']
        assert actual[key]==value and actual['stats']==result['stats']
        ctx.close()
print('iPhone WebKit: two real .31 saves preserve progress and unlock new optional choices')
