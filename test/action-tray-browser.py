"""Preserve a scrolled list of action choices during slow replies and safe retries."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for profile in [{**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568}},
                    {**pw.devices['iPhone 13'],'viewport':{'width':390,'height':568}}]:
        ctx=browser.new_context(**profile);p=ctx.new_page()
        p.goto(base+'/?play=h')
        field=p.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        tray=p.locator('#action-choices');hint=p.locator('#actions-scroll-hint')
        count=tray.locator('.pick').count()
        expect(p.get_by_role('region',name='Suggested actions · '+str(count))).to_be_visible()
        expect(hint).to_have_text('Scroll for more')
        expect(hint).to_be_visible()
        def scroll_bottom():
            value=tray.evaluate('el=>{el.scrollTop=el.scrollHeight;window.oldTray=el;return el.scrollTop}')
            assert value>0
            expect(hint).to_have_text('Scroll up for earlier actions')
            return value
        def check_scroll(value):
            assert tray.evaluate('el=>el===window.oldTray')
            assert tray.evaluate('el=>el.scrollTop')==value
        field.fill('Look around')
        before=scroll_bottom()
        old_options=tray.locator('.pick').evaluate_all('els=>els.map(e=>e.dataset.v)')
        requests=[];p.route('**/api/story',lambda route:requests.append(route))
        send=p.get_by_role('button',name='Send',exact=True)
        send.click()
        expect(p.get_by_role('button',name='Working…')).to_be_disabled()
        check_scroll(before)
        expect(tray.locator('.pick').last).to_be_disabled()
        for _ in range(100):
            if requests:break
            p.wait_for_timeout(20)
        assert len(requests)==1
        requests[0].abort()
        retry=p.get_by_role('button',name='Retry send',exact=True);expect(retry).to_be_enabled();check_scroll(before)
        retry.click()
        for _ in range(100):
            if len(requests)==2:break
            p.wait_for_timeout(20)
        assert len(requests)==2
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:requests[1].continue_()
        assert got.value.ok
        expect(send).to_be_enabled()
        expect(field).to_have_value('')
        check_scroll(before)
        expect(tray.locator('.pick').last).to_be_enabled()
        assert old_options==tray.locator('.pick').evaluate_all('els=>els.map(e=>e.dataset.v)')
        expect(p.locator('.you')).to_have_count(1)
        p.unroute('**/api/story')
        # Keyboard navigation can still bring the currently focused suggestion
        # into view; the scroll cue and action count remain outside the list.
        p.locator('#feed').focus();p.keyboard.press('Tab')
        first=tray.locator('.pick').first
        expect(first).to_be_focused()
        assert first.evaluate("""el=>{const a=el.getBoundingClientRect(),b=el.parentNode.getBoundingClientRect();
            return a.bottom>b.top && a.top<b.bottom}""")
        field.fill('Investigate my spirit roots')
        scroll_bottom()
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST'):send.click()
        expect(send).to_be_enabled()
        expect(p.locator('.gm').last).to_contain_text('star-shaped fracture')
        # The first two root tests can legitimately use the same command.
        if old_options==tray.locator('.pick').evaluate_all('els=>els.map(e=>e.dataset.v)'):
            check_scroll(tray.evaluate('el=>el.scrollTop'))
            field.fill('Inspect the prism')
            scroll_bottom()
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST'):send.click()
            expect(send).to_be_enabled()
            expect(p.locator('.gm').last).to_contain_text('folio seven')
        assert old_options!=tray.locator('.pick').evaluate_all('els=>els.map(e=>e.dataset.v)')
        assert tray.evaluate('el=>el!==window.oldTray && el.scrollTop===0')
        new_count=tray.locator('.pick').count()
        expect(p.get_by_role('region',name='Suggested actions · '+str(new_count))).to_be_visible()
        assert p.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth')
        ctx.close()
        print(str(profile['viewport'])+': visible count/cue, busy/retry scroll preserved and new choices reset',flush=True)
    desktop=browser.new_context(viewport={'width':1440,'height':900});p=desktop.new_page()
    p.goto(base+'/?play=h');expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
    expect(p.locator('#actions-scroll-hint')).to_be_hidden()
    expect(p.get_by_role('region',name='Suggested actions · 6')).to_be_visible()
    desktop.close()
    print('Desktop: cue hidden when all suggested actions already fit')
