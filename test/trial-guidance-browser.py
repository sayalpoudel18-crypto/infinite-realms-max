"""Exercise the Prism Trial's readiness guidance from an iPhone-profile guest."""
import os
import secrets
import time
from urllib.parse import unquote, urlsplit
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
upgrade = os.getenv('VERIFY_UPGRADE') == '1'
proxy = urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if base.startswith('https:') else None
opts = {}
if proxy and proxy.hostname:
    opts['proxy'] = {'server': f'{proxy.scheme}://{proxy.hostname}:{proxy.port}'}
    if proxy.username:
        opts['proxy'].update(username=unquote(proxy.username), password=unquote(proxy.password or ''))

with sync_playwright() as pw:
    browser = pw.webkit.launch(**opts)
    ctx = browser.new_context(ignore_https_errors=base.startswith('https:'), **pw.devices['iPhone 13'])
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.goto(base + '/?play=h-fire')
    field = page.get_by_role('textbox', name='Your message')
    gm = page.locator('.gm').last
    actions = page.locator('.sug')
    panel = page.locator('[data-panel="cultivation"]')
    expect(field).to_be_enabled(timeout=25000)
    key = page.evaluate("localStorage.getItem('irm-v1-key-h-fire')")
    assert key and len(key) == 64
    identity = {'world': 'h-fire', 'key': key}
    response = ctx.request.post(base + '/api/campaign', data=identity)
    assert response.ok, response.status
    current = response.json()
    # Use normal authenticated guest commands to reach the trial gate quickly.
    for message in ['Cultivate'] * 23 + ['Investigate my spirit roots', 'Inspect the prism']:
        response = ctx.request.post(base + '/api/story', data={**identity, 'revision': current['revision'],
            'message': message, 'requestId': secrets.token_hex(16)})
        assert response.ok, (message, response.status)
        current = response.json()
    assert current['state']['stats']['energy'] == 8
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 25', timeout=25000)
    if upgrade:
        expect(actions.get_by_role('button', name='Cultivate', exact=True)).to_be_visible()
        print('BEFORE_READY: v0.9.27 guest with full Qi and prism evidence', flush=True)
        for _ in range(110):
            try:
                health = ctx.request.get(base + '/api/health', timeout=7000)
                if health.ok and health.json().get('version') == '0.9.28':
                    break
            except Exception:
                pass
            time.sleep(3)
        else:
            raise AssertionError('New version not served')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 25', timeout=25000)
    expect(actions.get_by_role('button', name='Break through', exact=True)).to_be_visible()
    expect(actions.get_by_role('button', name='Cultivate', exact=True)).to_have_count(0)

    def send(line=None, button=None):
        expect(field).to_be_enabled(timeout=25000)
        if button is None:
            field.fill(line)
            button = page.get_by_role('button', name='Send', exact=True)
        with page.expect_response(lambda r: r.url.endswith('/api/story') and r.request.method == 'POST', timeout=30000) as got:
            button.click()
        assert got.value.ok, (line, got.value.status)
        expect(field).to_be_enabled(timeout=25000)
        expect(field).to_have_value('')
        return got.value.json()

    if not upgrade:
        info = send('Can I break through now?')
        assert 'ready for the Prism Trial' in info['narration']
        assert info['state']['turn']==25 and not info['state'].get('prismOffer')
    current = send('Cultivate')
    assert not current['resolved'] and current['state']['stats']['energy'] == 8
    expect(gm).to_contain_text('ready for the Prism Trial')
    for line in ['Use Ember Thread', 'Use Still Breath', 'Use Still Breath']:
        current = send(line)
    assert current['state']['stats']['qi'] == 100 and current['state']['stats']['energy'] == 0
    if not upgrade:
        blocked = send('Break through?')
        assert 'Rest to reach 4 energy' in blocked['narration']
        assert blocked['state']==current['state']
    expect(actions.get_by_role('button', name='Rest', exact=True)).to_be_visible()
    expect(actions.get_by_role('button', name='Break through', exact=True)).to_have_count(0)
    page.get_by_role('button', name='Game menu', exact=True).click()
    panel.locator('summary').click()
    expect(panel).to_contain_text('Rest to reach 4 energy')
    expect(panel.get_by_role('button', name='Break through', exact=True)).to_have_count(0)
    send(button=panel.get_by_role('button', name='Rest', exact=True))
    current = send(button=actions.get_by_role('button', name='Break through', exact=True))
    assert not current['resolved']
    expect(gm).to_contain_text('Both routes lead to Qi Condensation')
    page.reload()
    expect(actions.get_by_role('button', name='Take the Prism Trial with Lin', exact=True)).to_be_visible()
    current = send(button=actions.get_by_role('button', name='Take the Prism Trial independently', exact=True))
    assert current['state']['progression']['level'] == 4
    assert not errors, errors
    print('iPhone WebKit: trial and rest controls, saved choice and advancement passed', flush=True)
    ctx.close()
    browser.close()
