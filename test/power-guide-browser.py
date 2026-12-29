"""Power questions use the same actual rating as the mobile game menu."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world in ['h','h-fire','h-dual','h-wood']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page()
        page.goto(base+'/?play='+world)
        field=page.get_by_role('textbox',name='Your message')
        btn=lambda name:page.get_by_role('button',name=name,exact=True)
        def send(line):
            field.fill(line)
            with page.expect_response(lambda r:r.url.endswith('/api/story')) as response:btn('Send').click()
            assert response.value.ok
            expect(field).to_have_value('')
            return response.value.json()
        old=send('How strong am I?')
        def verify(result):
            state=result['state']
            rating=state['cultivation']['power']
            assert 'Power '+str(rating) in result['narration']
            assert 'not a guaranteed combat result' in result['narration']
            btn('Game menu').click()
            panel=page.locator('[data-panel="cultivation"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            expect(panel).to_contain_text('Power '+str(rating))
            btn('Close').click()
        assert old['state']['turn']==0
        verify(old)
        for _ in range(3):current=send('Cultivate')
        page.reload()
        newer=send('What does my power rating mean?')
        assert newer['state']==current['state']
        assert newer['state']['cultivation']['power']>old['state']['cultivation']['power']
        verify(newer)
        ctx.close()
print('iPhone WebKit: all four roots, power rating after paid training and reload; questions are free.')
