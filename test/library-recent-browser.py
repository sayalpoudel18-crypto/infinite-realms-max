"""Real guest library: full catalog navigation, true custom labels and recency."""
import os
from playwright.sync_api import sync_playwright, expect
BASE=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','webkit')
expect.set_options(timeout=20000)
with sync_playwright() as pw:
    opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    if BASE.startswith('https://') and os.getenv('HTTPS_PROXY'):
        opts['proxy']={'server':os.environ['HTTPS_PROXY']}
    with getattr(pw,engine).launch(**opts) as browser:
        cfg=pw.devices['iPhone 13'] if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
        if BASE.startswith('https://') and os.getenv('HTTPS_PROXY'):cfg={**cfg,'ignore_https_errors':True}
        ctx=browser.new_context(**cfg)
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def goto(path=''):
            page.goto(BASE+'/'+path,wait_until='domcontentloaded',timeout=90000)
        def open_game(id):
            goto('?play='+id)
            expect(page.locator('#msg')).to_be_enabled()
        def saved():
            if page.locator('#msg').is_visible():
                page.get_by_role('button',name='Worlds',exact=True).click()
            else:
                goto()
            if page.get_by_role('button',name='Your games',exact=True).is_visible():
                page.get_by_role('button',name='Your games',exact=True).click()
            expect(page.locator('#library-heading')).to_have_text('Your games')
        def order(names):
            expect(page.locator('#world-list .card h3')).to_have_text(names)
        maple='Letters at Maple Academy';festival='The Festival Rival';farm='Farm and Fox'
        for game in ['p8','p1','p2']:open_game(game)
        saved()
        order([festival,maple,farm])
        expect(page.locator('#adventure-sort option:checked')).to_have_text('Recently opened')
        expect(page.locator('.card .tag').first).to_have_text('Romance · Built-in')
        page.locator('#genre-filter').select_option('Custom')
        expect(page.locator('#library-results')).to_have_text('0 adventures')
        page.get_by_role('button',name='Clear filters').click()
        page.get_by_role('button',name='Pin '+farm,exact=True).click()
        order([farm,festival,maple])
        page.get_by_role('button',name='Continue '+maple,exact=True).click()
        expect(page.locator('#msg')).to_be_enabled()
        page.locator('#msg').fill('Search the courtyard for dropped letters')
        page.locator('#send').click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        expect(page.locator('#msg')).to_have_value('')
        saved()
        order([farm,maple,festival])
        page.get_by_role('button',name='Unpin '+farm,exact=True).click()
        order([maple,festival,farm])
        page.get_by_role('button',name='All adventures',exact=True).click()
        expect(page.locator('#library-results')).to_have_text('20 adventures')
        page.locator('#adventure-sort').select_option('recent')
        expect(page.locator('#world-list .card h3').nth(0)).to_have_text(maple)
        expect(page.locator('#world-list .card h3').nth(1)).to_have_text(festival)
        page.locator('#genre-filter').select_option('Custom')
        expect(page.locator('#library-results')).to_have_text('0 adventures')
        # A real created adventure, not a seeded catalog object.
        page.get_by_role('button',name='New game',exact=True).click()
        form=page.locator('#create-adventure')
        form.locator('[name=title]').fill('Garden of Echoes')
        form.locator('[name=setting]').fill('Oak Garden')
        form.locator('[name=hero]').fill('Lina')
        form.get_by_role('button',name='Create adventure',exact=True).click()
        expect(page.locator('#msg')).to_be_enabled()
        saved()
        expect(page.locator('#world-list .card h3').first).to_have_text('Garden of Echoes')
        page.locator('#genre-filter').select_option('Custom')
        order(['Garden of Echoes'])
        page.get_by_role('button',name='Clear filters').click()
        page.get_by_role('button',name='Continue '+maple,exact=True).click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        expect(page.locator('#msg')).to_be_enabled()
        saved()
        expect(page.locator('#world-list .card h3').first).to_have_text(maple)
        # Another real browser tab reopens a different story; visible shelf updates.
        other=ctx.new_page()
        other.goto(BASE+'/?play=p2',wait_until='domcontentloaded',timeout=90000)
        expect(other.locator('#msg')).to_be_enabled()
        expect(page.locator('#world-list .card h3').first).to_have_text(festival)
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not errors, errors
        print(engine+': actual guest opening order, pinned priority, saved turn, 20 built-ins, true custom filter, cross-tab refresh, composer and no overflow passed')
