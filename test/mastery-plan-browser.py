"""Actual mobile button and typed mastery plans; same-key .118 migration."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
target=os.getenv('TARGET_VERSION','0.9.119')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    sessions=[]
    for world,skill,actions in [('h-fire','Ember Thread',['Use Ember Thread','Use Ember Thread']),('h-dual','Stillwater Veil',['Use Stillwater Veil'])]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page()
        page.goto(base+'/?play='+world)
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        def send(text=None,button=None):
            if button is None:
                field.fill(text);button=page.get_by_role('button',name='Send',exact=True)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:button.click()
            assert got.value.ok
            expect(field).to_have_value('')
            return got.value.json()
        for action in actions:r=send(action);assert r['resolved']
        snapshot=r['state'];key=page.evaluate("(id)=>localStorage.getItem('irm-v1-key-'+id)",world)
        send('What is '+skill+'?');send('Show my stats')
        sessions.append((ctx,page,world,skill,key,snapshot))
    if upgrade:
        assert sessions[0][0].request.get(base+'/api/health').json()['version']=='0.9.118'
        print('BEFORE_READY: two played .118 saves with actual technique mastery and transcript',flush=True)
        for _ in range(120):
            try:
                if sessions[0][0].request.get(base+'/api/health',timeout=5000).json()['version']==target:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('Candidate not served')
    for ctx,page,world,skill,key,snapshot in sessions:
        page.reload();field=page.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        assert page.evaluate("(id)=>localStorage.getItem('irm-v1-key-'+id)",world)==key
        r=send('How much does it cost?');assert skill in r['narration'];assert r['state']==snapshot
        page.get_by_role('button',name='Game menu',exact=True).click()
        panel=page.locator('[data-panel="cultivation"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        plan=panel.get_by_role('button',name='Mastery plan for '+skill,exact=True);expect(plan).to_be_enabled()
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        r=send(button=plan);assert r['state']==snapshot and not r['resolved'];assert 'Nothing is queued' in r['narration']
        if world=='h-fire':
            assert '4 successful uses · 48 Qi spent · 5 energy spent' in r['narration']
        else:
            assert '0 of 5 remaining uses' in r['narration'] and 'shield is already up' in r['narration']
        page.reload();expect(field).to_be_enabled()
        r=send('How much does it cost?');assert r['state']==snapshot and skill in r['narration']
        ctx.close();print(world+': actual mastery, status follow-up, mobile mastery plan, reload and unchanged state passed',flush=True)
