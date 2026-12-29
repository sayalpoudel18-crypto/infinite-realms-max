"""The keyboard must never retry an earlier action when typing the next draft."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for mode,device in [('not-saved',pw.devices['iPhone 13']),('saved',pw.devices['iPhone 13']),
                        ('saved',{'viewport':{'width':1440,'height':900}})]:
        ctx=browser.new_context(**device);p=ctx.new_page()
        p.goto(base+'/?play=h');field=p.get_by_role('textbox',name='Your message')
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        expect(field).to_be_enabled()
        key=p.evaluate("localStorage.getItem('irm-v1-key-h')")
        def campaign():return ctx.request.post(base+'/api/campaign',data={'world':'h','key':key,'resumeOnly':True}).json()
        calls=[];holds=[]
        p.on('request',lambda r:calls.append(r.post_data_json) if r.url.endswith('/api/story') else None)
        p.route('**/api/story',lambda r:holds.append(r))
        field.fill('Cultivate');btn('Send').click()
        for _ in range(100):
            if holds:break
            p.wait_for_timeout(20)
        assert len(holds)==1
        expect(btn('Working…')).to_be_disabled()
        # Player begins their next thought while the network is still busy.
        field.fill('Inspect the pillar')
        field.press('Enter')
        assert len(calls)==1
        expect(field).to_have_value('Inspect the pillar')
        # A failed connection may occur before OR after the server commits.
        if mode=='saved':assert holds[0].fetch().ok
        holds[0].abort()
        expect(btn('Retry send')).to_be_enabled()
        assert campaign()['state']['turn']==(1 if mode=='saved' else 0)
        field.press('Enter')
        p.wait_for_timeout(200)
        assert len(calls)==1,"Enter retried the earlier action while I was typing the next draft"
        expect(field).to_have_value('Inspect the pillar')
        expect(p.locator('#choice-notice')).to_contain_text('Retry send')
        field.press('End');field.press('Shift+Enter')
        expect(field).to_have_value('Inspect the pillar\n')
        assert len(calls)==1
        field.fill('');field.press('Enter');p.wait_for_timeout(100)
        assert len(calls)==1 and btn('Retry send').is_enabled()
        field.fill('Inspect the pillar')
        # An explicit retry is still available and uses the exact same receipt.
        p.unroute('**/api/story')
        with p.expect_response(lambda r:r.url.endswith('/api/story')) as got:
            if device.get('is_mobile'):btn('Retry send').click()
            else:btn('Retry send').press('Enter')
        assert got.value.ok and len(calls)==2 and calls[0]==calls[1]
        assert bool(got.value.json().get('duplicate'))==(mode=='saved')
        expect(btn('Send')).to_be_enabled();expect(field).to_have_value('Inspect the pillar')
        expect(p.locator('.sub')).to_contain_text('Turn 1')
        # Now Enter sends the next actual draft, not the previous action again.
        with p.expect_response(lambda r:r.url.endswith('/api/story')) as got:field.press('Enter')
        assert got.value.ok and len(calls)==3 and calls[2]['message']=='Inspect the pillar'
        expect(btn('Send')).to_be_enabled();expect(field).to_have_value('')
        expect(p.locator('.sub')).to_contain_text('Turn 2')
        assert campaign()['state']['turn']==2
        assert p.locator('.you').filter(has_text='Cultivate').count()==1
        assert p.locator('.you').filter(has_text='Inspect the pillar').count()==1
        ctx.close();print(mode+'/'+str(device.get('is_mobile',False))+': draft, explicit retry and exact once turns passed',flush=True)
