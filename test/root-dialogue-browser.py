"""Guest WebKit regression for all four prism offers and an older pending offer."""
import os
import time
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
UPGRADE = os.getenv('VERIFY_UPGRADE') == '1'
ROOT_GUIDE = os.getenv('VERIFY_ROOT_GUIDE') == '1'
PATHS = [
    ('h', 'star-shaped fracture', 'first test cannot identify', 'rootless', 'Dark-silver motes', 'Two instruments drew in light'),
    ('h-fire', 'red-gold flame', 'Fire · High Grade', 'folded inward', 'warms the jade from within', 'storing the heat'),
    ('h-dual', 'Steam beads', 'Fire and Water · Normal Grade', 'One side for each element', 'bead of water', 'Both stay'),
    ('h-wood', 'green shoot', 'Wood · Normal Grade', 'no seed', 'leaf unfurls', 'nothing to sprout'),
]
proxy = urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if BASE.startswith('https:') else None
options = {}
if proxy and proxy.hostname:
    options['proxy'] = {'server': f'{proxy.scheme}://{proxy.hostname}:{proxy.port}'}
    if proxy.username:
        options['proxy'].update(username=unquote(proxy.username), password=unquote(proxy.password or ''))

with sync_playwright() as pw:
    browser = pw.webkit.launch(**options)
    for world, pillar, root, offer, prism, meaning in (PATHS[1:2] if UPGRADE else PATHS):
        guest = browser.new_context(ignore_https_errors=BASE.startswith('https:'), **pw.devices['iPhone 13'])
        page = guest.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'{BASE}/?play={world}')
        gm = page.locator('.gm').last
        field = page.get_by_role('textbox', name='Your message')

        def send(line, result, turn):
            expect(field).to_be_enabled(timeout=25000)
            field.fill(line)
            with page.expect_response(lambda r: r.url.endswith('/api/story') and r.request.method == 'POST', timeout=30000) as response:
                page.get_by_role('button', name='Send', exact=True).click()
            assert response.value.ok, (line, response.value.status)
            expect(gm).to_contain_text(result, timeout=25000)
            expect(page.locator('.sub')).to_contain_text(f'Turn {turn}')
            expect(field).to_have_value('')
            return response.value.json()['state']

        send('Investigate my spirit roots', pillar, 1)
        send('What is my spirit roots', root, 1)
        state = send('Go to him and ask about it', 'rootless' if UPGRADE else offer, 2)
        assert state['conversation']['offer'] == 'prism' and len(state['clues']) == 1
        if ROOT_GUIDE:
            hint = {'h':'root is not confirmed yet','h-fire':'Ember Thread',
                    'h-dual':'Steam Spiral','h-wood':'Vital Bloom'}[world]
            current = send('Ask Lin what does my spirit root do?', hint, 2)
            assert current['conversation']['offer'] == 'prism'
        if UPGRADE:
            print('BEFORE_READY: pending Fire prism offer saved on v0.9.26', flush=True)
            for _ in range(100):
                try:
                    health = guest.request.get(BASE + '/api/health', timeout=8000)
                    if health.ok and health.json().get('version') == '0.9.27':
                        break
                except Exception:
                    pass
                time.sleep(3)
            else:
                raise AssertionError('New version not served')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 2', timeout=30000)
        state = send('Yes', prism, 3)
        assert len(state['clues']) == 2 and 'offer' not in state['conversation']
        send('Ask Lin what it means', meaning, 3)
        assert not errors, errors
        guest.close()
        print(f'iPhone WebKit: {world} typed dialogue, reload, consent and follow-up passed', flush=True)
    browser.close()
