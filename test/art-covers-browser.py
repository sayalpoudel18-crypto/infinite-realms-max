"""World art renders, stays proportional, and falls back without a broken image."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3140').rstrip('/')
engine=os.getenv('BROWSER','webkit')
with sync_playwright() as pw:
    kwargs={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    with getattr(pw,engine).launch(**kwargs) as browser:
        for idx,cfg in enumerate([{'viewport':{'width':1440,'height':900}},{**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}}]):
            ctx=browser.new_context(**cfg);p=ctx.new_page();errors=[]
            p.on('pageerror',lambda error:errors.append(str(error)))
            p.goto(base);p.get_by_role('button',name='Search & discover').click()
            expect(p.locator('.card')).to_have_count(20)
            cards=p.locator('.card');assets=[]
            for j in range(20):
                card=cards.nth(j);card.scroll_into_view_if_needed()
                art=card.locator('img.world-art')
                expect(art).to_be_visible()
                expect(art).to_have_js_property('complete',True)
                assert art.evaluate('el=>el.naturalWidth>0 && el.naturalHeight>0 && getComputedStyle(el).objectFit==="cover"')
                assets.append(art.get_attribute('src'))
                assert card.locator('.cover').evaluate('el=>Math.abs(el.clientWidth/el.clientHeight-1.6)<.03')
            assert len(set(assets))==20
            q=p.get_by_role('searchbox')
            if not q.count():q=p.locator('#filter')
            q.fill('missing ingredients through Lantern Lane')
            expect(p.locator('.card')).to_have_count(1)
            expect(p.locator('.card h3')).to_have_text('The Noodle Shop on Lantern Lane')
            q.fill('');expect(p.locator('.card')).to_have_count(20)
            assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
            for card in p.locator('.card').all():
                card.scroll_into_view_if_needed();expect(card.locator('img.world-art')).to_have_js_property('complete',True)
            p.evaluate('window.scrollTo(0,0)');p.screenshot(path='/tmp/art-after-'+engine+'-'+str(idx)+'.png',full_page=True)
            p.locator('#theme-toggle').click()
            expect(p.locator('html')).to_have_attribute('data-theme','light')
            assert p.locator('.card img.world-art').evaluate_all('els=>els.map(e=>e.getAttribute("src"))')==assets
            assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
            p.screenshot(path='/tmp/art-light-'+engine+'-'+str(idx)+'.png',full_page=True)
            p.locator('#theme-toggle').click()
            # Deliberate failed image still has a visible vector fallback.
            p.route('**/art/cover-h.svg',lambda route:route.abort())
            p.reload();expect(p.locator('.card')).to_have_count(6)
            fallback=p.locator('.card').first.locator('.cover')
            expect(fallback).to_have_class('cover has-art art-failed')
            expect(fallback.locator('img')).to_be_hidden()
            expect(fallback.locator('svg')).to_be_visible()
            p.unroute('**/art/cover-h.svg')
            p.goto(base+'/?play=h')
            field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
            if cfg.get('is_mobile'):p.get_by_role('button',name='Game menu',exact=True).click()
            banner=p.locator('.world-banner')
            expect(banner).to_be_visible()
            expect(banner.locator('img')).to_have_js_property('complete',True)
            assert banner.locator('img').evaluate('el=>el.naturalWidth>0')
            locations=p.locator('[data-panel="locations"]')
            if locations.get_attribute('open') is None:locations.locator('summary').click()
            contacts=locations.locator('#local-contacts')
            for person,asset in [('Examiner Lin','lin'),('Guard Jae','jae')]:
                row=contacts.locator('.contact-art').filter(has_text=person)
                expect(row).to_be_visible();pic=row.locator('img')
                expect(pic).to_have_attribute('src','/art/portrait-'+asset+'.svg')
                pic.scroll_into_view_if_needed();expect(pic).to_have_js_property('complete',True)
                assert pic.evaluate('el=>el.naturalWidth>0 && getComputedStyle(el).objectFit==="cover"')
            expect(contacts.get_by_text('Wen Ruo',exact=True)).to_have_count(0)
            p.screenshot(path='/tmp/art-portraits-'+engine+'-'+str(idx)+'.png')
            if cfg.get('is_mobile'):p.get_by_role('button',name='Close',exact=True).click()
            field.fill('What is my spirit root?')
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:p.get_by_role('button',name='Send',exact=True).click()
            assert response.value.ok;expect(field).to_have_value('')
            assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not errors,errors
            # Verify the five root-specific assets and same world banners, rather
            # than mapping every root back to the Hollow Star artwork.
            for root in ['h-dual','h-fire','h-wood','h-earth','h-metal']:
                p.goto(base+'/?play='+root);expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
                if cfg.get('is_mobile'):p.get_by_role('button',name='Game menu',exact=True).click()
                art=p.locator('.world-banner img')
                expect(art).to_have_attribute('src','/art/cover-'+root+'.svg')
                expect(art).to_have_js_property('complete',True)
                assert art.evaluate('el=>el.naturalWidth>0')
            ctx.close();print(engine,cfg['viewport'],'20 distinct covers + five root banners, portraits, ratio, decode, fallback and composer passed',flush=True)
