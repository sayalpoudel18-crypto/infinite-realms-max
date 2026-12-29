"""Third-party guest link review, private data isolation and independent playthrough."""
import json,os
from urllib.parse import urlsplit,unquote,quote
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','chromium')
with sync_playwright() as pw:
    opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    if base.startswith('https://') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
    with getattr(pw,engine).launch(**opts) as browser:
        cfg={**pw.devices['iPhone 13']} if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
        if 'proxy' in opts:cfg['ignore_https_errors']=True
        sender=browser.new_context(**cfg);p=sender.new_page()
        def create(page,title):
            page.locator('#show-creator').click()
            f=page.locator('#create-adventure')
            for k,v in {'title':title,'setting':'Vael & the moonlit garden','hero':'Ren','companion':'Iris','goal':'Rescue the birds'}.items():f.locator('[name='+k+']').fill(v)
            f.get_by_role('button',name='Create adventure').click()
            expect(page.locator('#story-heading')).to_contain_text(title,timeout=30000)
            expect(page.locator('#msg')).to_be_enabled(timeout=30000)
        def advance(page):
            page.locator('#action-choices .pick').first.click()
            expect(page.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
            expect(page.locator('#msg')).to_be_enabled(timeout=30000)
        p.goto(base,wait_until='domcontentloaded',timeout=60000)
        create(p,'The Glass Garden')
        advance(p)
        p.locator('#msg').fill('PRIVATE UNSENT DRAFT')
        if engine=='webkit':p.locator('#game-menu').click()
        p.locator('[data-panel=notes] summary').click()
        p.locator('#my-notes').fill('PRIVATE NOTE')
        p.locator('[data-panel=share] summary').click()
        expect(p.locator('#custom-link-box')).to_be_hidden()
        p.locator('#generate-custom-link').click()
        expect(p.locator('#guest-link')).not_to_have_value('')
        link=p.locator('#guest-link').input_value()
        data=json.loads(unquote(urlsplit(link).fragment.split('=',1)[1]))
        assert set(data)=={'title','genre','setting','hero','companion','goal'},data
        assert 'PRIVATE' not in unquote(link)
        recipient=browser.new_context(**cfg);q=recipient.new_page();errors=[];api=[]
        q.on('pageerror',lambda e:errors.append(str(e)))
        q.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
        q.goto(base,wait_until='domcontentloaded',timeout=60000)
        q.locator('#show-creator').click()
        q.locator('#create-adventure [name=setting]').fill('Never overwrite my draft')
        q.goto(link,wait_until='domcontentloaded',timeout=60000)
        expect(q.locator('#shared-title')).to_have_text('The Glass Garden',timeout=30000)
        expect(q.locator('#msg')).to_have_count(0)
        q.locator('#start-shared').click()
        expect(q.locator('#story-heading')).to_have_text('The Glass Garden',timeout=30000)
        expect(q.locator('.sub')).to_contain_text('Turn 0',timeout=30000)
        expect(q.locator('#msg')).to_be_enabled(timeout=30000)
        assert not urlsplit(q.url).fragment
        advance(q)
        q.reload(wait_until='domcontentloaded',timeout=90000)
        expect(q.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
        # Reopening same link, even as a hash-only navigation, is deliberate and independent.
        q.goto(link,wait_until='domcontentloaded',timeout=60000)
        expect(q.locator('#shared-title')).to_have_text('The Glass Garden',timeout=30000)
        q.locator('#start-shared').click()
        expect(q.locator('.sub')).to_contain_text('Turn 0',timeout=30000)
        expect(q.locator('#msg')).to_be_enabled(timeout=30000)
        q.locator('#worlds').click()
        if not q.locator('#create-adventure').is_visible():q.locator('#show-creator').click()
        expect(q.locator('#create-adventure [name=setting]')).to_have_value('Never overwrite my draft')
        q.goto(base+'/#adventure='+quote(json.dumps({**data,'key':'abc'})),wait_until='domcontentloaded')
        expect(q.get_by_role('alert').filter(has_text='invalid or incomplete')).to_be_visible()
        expect(q.locator('#start-shared')).to_have_count(0)
        q.locator('#dismiss-shared').click()
        assert not urlsplit(q.url).fragment
        assert not errors and not api,(errors,api)
        assert q.evaluate('document.documentElement.scrollWidth<=innerWidth')
        expect(p.locator('.sub')).to_contain_text('Turn 1')
        sender.close();recipient.close()
        print(engine,'explicit share, no private data, fresh recipient, reload, independent second run, preserved draft, invalid link rejected, no API traffic',flush=True)
