"""iPhone WebKit: recovery estimates are accurate and never queue actions."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/?play=h-fire')
    box = page.get_by_role('textbox', name='Your message')
    gm = page.locator('.gm').last

    def send(message, fragment=None):
        expect(box).to_be_enabled()
        box.fill(message)
        with page.expect_response(lambda r: r.url.endswith('/api/story')) as got:
            page.get_by_role('button', name='Send', exact=True).click()
        assert got.value.ok
        expect(box).to_have_value('')
        if fragment:
            expect(gm).to_contain_text(fragment)
        return got.value.json()['state']

    for _ in range(7):
        tired = send('Cultivate')
    assert tired['stats']['energy'] == 72
    page.reload()
    assert send('How many rests to fully recover?', '2 rests') == tired
    assert send('Rest until fully recovered', 'nothing is queued') == tired
    assert send('Rest until my energy is full', '2 rests') == tired
    assert send('Sleep until my HP is full', 'HP is already full') == tired
    assert send('Rest until my Qi is full', 'Rest does not restore Qi') == tired
    assert send('Rest until the bell rings', 'doesn’t queue repeated rests') == tired
    assert send('Sleep overnight', 'Rest uses story turns') == tired
    assert send('Rest for five minutes', 'No time passed') == tired
    assert send('Rest without spending a turn', 'Rest always takes 1 story turn') == tired
    assert send('How long does resting take?', 'Rest takes 1 turn') == tired
    assert send('Take a break for 3 turns', 'No time spent') == tired
    assert send('Take a rest after I speak to Lin', 'No action taken') == tired
    first = send('Catch my breath', 'recover 24 energy')
    assert first['stats']['energy'] == 96 and first['turn'] == tired['turn'] + 1
    assert send('How many turns of rest do I need to recover?', '1 rest') == first
    second = send('Take a rest', 'recover 4 energy')
    assert second['stats']['energy'] == 100 and second['turn'] == first['turn'] + 1
    assert second['stats']['qi'] == tired['stats']['qi']
    assert not errors, errors
    print('iPhone WebKit: predicted two rests, no queue, exact recovery and saved turn count passed')
