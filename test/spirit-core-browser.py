"""Anonymous iPhone WebKit: real cultivation route, cap guidance, and available techniques."""
import os
import secrets
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=12000)

with sync_playwright() as pw, pw.webkit.launch() as browser:
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    world=os.getenv('ROOT_WORLD','h-fire')
    prism=os.getenv('PRISM_CHOICE','independently')
    method=os.getenv('CHAMBER_CHOICE','Steady the practice seal')
    page.goto(base + '/?play='+world)
    box = page.get_by_role('textbox', name='Your message')
    expect(box).to_be_enabled()
    identity = {'world': world, 'key': page.evaluate("(id)=>localStorage.getItem('irm-v1-key-'+id)",world)}
    current = ctx.request.post(base + '/api/campaign', data=identity).json()

    def send(message):
        global current
        response = ctx.request.post(base + '/api/story', data={
            **identity, 'revision': current['revision'], 'requestId': secrets.token_hex(16), 'message': message})
        assert response.ok, (message, response.status)
        current = response.json()

    def train(level, ready=True):
        for _ in range(50):
            state = current['state']
            if state['progression']['level'] == level and (not ready or state['stats']['qi'] == 100):
                if state['stats']['energy'] < 4:
                    send('Rest')
                return
            send('Rest' if state['stats']['energy'] < state['cultivation']['training']['cost'] else 'Train to the next stage')
        raise AssertionError(f'Did not reach level {level}')

    for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
                 'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']:
        send(line)
    def trial(command, advance):
        global current
        page.reload()
        expect(box).to_be_enabled()
        before=current['state']
        for line in [command+' and then Rest',command+'; Show my stats',command]:
            box.fill(line)
            with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
                page.get_by_role('button',name='Send',exact=True).click()
            assert got.value.ok
            current=got.value.json()
            expect(box).to_have_value('')
            if line!=command:
                assert current['state']==before,line
                expect(page.locator('.gm').last).to_contain_text('by itself')
        assert current['state']['progression']['level']==advance
    def roadmap(level, current_text, next_text):
        page.reload()
        expect(box).to_be_enabled()
        menu=page.get_by_role('button',name='Game menu',exact=True)
        menu.click()
        panel=page.locator('[data-panel="realm-map"]')
        if panel.get_attribute('open') is None: panel.locator('summary').click()
        expect(panel).to_contain_text(str(level)+'/12 stages reached')
        expect(panel).to_contain_text(current_text)
        expect(panel).to_contain_text(next_text)
        if level>=4: expect(panel).to_contain_text('Prism Trial · Passed.')
        if level==12: expect(panel).to_contain_text('Silent Bell Trial · Passed.')
        page.get_by_role('button',name='Close',exact=True).click()
        box.fill('What is my next realm?')
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
            page.get_by_role('button',name='Send',exact=True).click()
        return got.value.json()
    current=roadmap(1,'Body Tempering — 1/3 stages reached · Current realm','Prism Trial')
    assert current['state']['progression']['level']==1 and 'Qi Condensation** is the next realm' in current['narration']
    train(3)
    trial('Take the Prism Trial '+prism,4)
    current=roadmap(4,'Qi Condensation — 1/3 stages reached · Current realm','Chamber Trial')
    assert 'Foundation Establishment** is the next realm' in current['narration']
    train(6)
    trial('Take the Chamber Trial',6)
    trial(method,7)
    train(9)
    for line in ['Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower',
                 'Tell Mei I promise to keep her safe','Ask her what happened to the bell','Go to the Testing Plaza',
                 'Give Lin the evidence for a private inquiry']:
        send(line)
    page.reload()
    ready = current['state']
    for command, words in (
        ('Try to take the Prism Trial', 'already passed the Prism Trial'),
        ('Attempt the Chamber Trial', 'already passed the Chamber Trial'),
        ('What is the Silent Bell Trial?', '4 energy'),
    ):
        expect(box).to_be_enabled()
        box.fill(command)
        with page.expect_response(lambda r: r.url.endswith('/api/story')) as got:
            page.get_by_role('button', name='Send', exact=True).click()
        current = got.value.json()
        assert got.value.ok and current['state']['stats'] == ready['stats']
        assert current['state']['progression'] == ready['progression']
        assert current['state']['turn'] == ready['turn']
        expect(page.locator('.gm').last).to_contain_text(words)
        expect(box).to_have_value('')
    trial('Attempt the Silent Bell Trial',10)
    train(12, ready=False)
    current=roadmap(12,'Spirit Core — 3/3 stages reached · Current realm','Highest playable stage reached.')
    assert 'no higher realm' in current['narration']
    page.reload()
    turn = current['state']['turn']
    expect(page.locator('.sub')).to_contain_text(f'Turn {turn}')
    expect(page.locator('.sug').get_by_role('button', name='Cultivate', exact=True)).to_have_count(0)
    expect(page.locator('.sug').get_by_role('button', name='Show my techniques', exact=True)).to_be_visible()
    box.fill('Cultivate')
    page.get_by_role('button', name='Send', exact=True).click()
    expect(page.locator('.gm').last).to_contain_text('highest playable stage')
    expect(box).to_have_value('')
    expect(page.locator('.sub')).to_contain_text(f'Turn {turn}')
    page.get_by_role('button', name='Game menu', exact=True).click()
    panel = page.locator('[data-panel="cultivation"]')
    panel.locator('summary').click()
    expect(panel).to_contain_text('Spirit Core')
    expect(panel).to_contain_text('Techniques and story choices are still available')
    expect(panel.get_by_role('button', name='Train to the next stage', exact=True)).to_have_count(0)
    expect(panel.get_by_role('button', name='Still Breath', exact=False)).to_be_enabled()
    if os.getenv('VERIFY_SEAL_PAYOFF')=='1':
        page.get_by_role('button',name='Close',exact=True).click()
        page.get_by_role('button',name='Continue to Chapter III',exact=True).click()
        expect(page.locator('.gm').last).to_contain_text('Seal Room')
        page.get_by_role('button',name='Check Lin’s second seal',exact=True).click()
        expect(page.locator('.gm').last).to_contain_text('hold the tracing paper flat')
        page.reload()
        expect(page.locator('.gm').last).to_contain_text('hold the tracing paper flat')
        page.get_by_role('button',name='Review the gate record',exact=True).click()
        expect(page.locator('.gm').last).to_contain_text('hold the tracing paper flat')
        print('iPhone WebKit: the earlier Chamber Trial method affects the third chapter and persists after reload')
    assert not errors, errors
    ctx.close()
    print('iPhone WebKit: all trials, cap after reload, no lost turns, and accessible technique controls passed')
