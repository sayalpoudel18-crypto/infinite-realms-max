"""Actual guest task switching and compact library layout across phone and desktop."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3140').rstrip('/')
engine=os.getenv('BROWSER','webkit')
with sync_playwright() as pw:
    kwargs={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    if os.getenv('HOSTED')=='1':kwargs['proxy']={'server':os.environ['HTTPS_PROXY']}
    with getattr(pw,engine).launch(**kwargs) as browser:
        for size in (320,390,1440):
            cfg={**pw.devices['iPhone 13'],'viewport':{'width':size,'height':568 if size==320 else 844},'screen':{'width':size,'height':568 if size==320 else 844}} if size<600 else {'viewport':{'width':1440,'height':900}}
            if os.getenv('HOSTED')=='1':cfg['ignore_https_errors']=True
            ctx=browser.new_context(**cfg);page=ctx.new_page();errors=[]
            page.on('pageerror',lambda err:errors.append(str(err)))
            page.goto(base,wait_until='domcontentloaded',timeout=90000)
            expect(page.locator('#world-list .card')).to_have_count(6,timeout=60000)
            def click(id):page.locator('#'+id).click()
            def only(id=None):
                panels=page.locator('#root-options, #restore-campaign, #create-adventure')
                expect(panels).to_have_count(1 if id else 0)
                if id:expect(page.locator('#'+id)).to_be_visible()
            # Keep controls legible and sufficiently large, including light mode.
            for theme in ('dark','light'):
                if theme=='light':click('theme-toggle')
                expect(page.locator('html')).to_have_attribute('data-theme',theme)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                assert page.locator('.discover-actions .btn').evaluate_all('els=>els.every(e=>{let r=e.getBoundingClientRect();return r.height>=44&&r.width>=44&&e.scrollWidth<=e.clientWidth+2})')
                card=page.locator('#world-list .card').first.bounding_box()
                heading=page.locator('#world-list .card h3').first.bounding_box()
                if size<600:
                    assert card['y']+40<cfg['viewport']['height'],(size,theme,card)
                    assert heading['y']<cfg['viewport']['height'],(size,theme,heading)
                print(engine,size,theme,'first card',int(card['y']),'first title',int(heading['y']))
                page.screenshot(path=f'/tmp/irm154-{engine}-{size}-{theme}.png')
            click('show-creator');only('create-adventure')
            page.locator('[name=setting]').fill('Trial city')
            page.locator('[name=hero]').fill('Ari')
            click('saved-view');only()
            expect(page.locator('#library-heading')).to_have_text('Your games')
            expect(page.locator('#library-results')).to_have_text('0 adventures')
            click('open-library');only()
            expect(page.locator('#filter')).to_be_focused()
            expect(page.locator('#library-results')).to_have_text('20 adventures')
            page.locator('#filter').fill('Hundredth')
            expect(page.locator('#library-results')).to_have_text('1 adventure')
            click('show-roots');only('root-options')
            click('show-creator');only('create-adventure')
            expect(page.locator('[name=setting]')).to_have_value('Trial city')
            expect(page.locator('[name=hero]')).to_have_value('Ari')
            click('show-restore');only('restore-campaign')
            page.locator('[name=passphrase]').fill('unsubmitted private passphrase')
            click('show-roots');only('root-options')
            click('show-restore');only('restore-campaign')
            expect(page.locator('[name=passphrase]')).to_have_value('')
            click('open-library');only()
            expect(page.locator('#filter')).to_have_value('Hundredth')
            click('clear-filters')
            expect(page.locator('#library-results')).to_have_text('20 adventures')
            click('browse');only()
            expect(page.locator('#world-list .card')).to_have_count(6)
            click('browse');only()
            expect(page.locator('#world-list .card')).to_have_count(20)
            click('show-creator');only('create-adventure')
            click('worlds');only()
            click('show-creator');only('create-adventure')
            expect(page.locator('[name=setting]')).to_have_value('Trial city')
            click('open-library');only()
            page.locator('#filter').fill('Hundredth')
            page.get_by_role('button',name='Play The Hundredth Floor',exact=True).click()
            f=page.locator('#msg');expect(f).to_be_enabled(timeout=60000)
            f.fill('Check my attempt log')
            click('send');expect(f).to_have_value('');expect(page.locator('.sub')).to_contain_text('Turn 1')
            old=page.locator('.gm').last.text_content()
            click('worlds');only()
            expect(page.locator('#filter')).to_have_value('Hundredth')
            click('saved-view');only()
            page.get_by_role('button',name='Continue The Hundredth Floor',exact=True).click()
            expect(f).to_be_enabled(timeout=60000)
            expect(page.locator('.sub')).to_contain_text('Turn 1')
            assert page.locator('.gm').last.text_content()==old
            page.reload(wait_until='commit',timeout=90000)
            expect(f).to_be_enabled(timeout=60000)
            expect(page.locator('.sub')).to_contain_text('Turn 1')
            assert page.locator('.gm').last.text_content()==old
            assert not errors,errors
            ctx.close()
            print(engine,size,'exclusive navigation, draft, search, backup privacy, typed turn, resume and reload passed',flush=True)
