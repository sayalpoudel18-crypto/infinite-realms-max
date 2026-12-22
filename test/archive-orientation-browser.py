"""Hollow Star: a guest gets directions and keeps Wen as the active speaker."""
import os

from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'])
    page = guest.new_page()
    page.goto(base+'/?play=h')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def send(line):
        message = page.get_by_role('textbox', name='Your message')
        expect(message).to_be_enabled()
        message.fill(line)
        with page.expect_response(lambda r: r.url.endswith('/api/story')) as reply:
            page.get_by_role('button', name='Send', exact=True).click()
        assert reply.value.ok
        expect(message).to_have_value('')
        return reply.value.json()

    prelude = send('Where is Wen Ruo?')
    assert 'Sect Archive' not in prelude['narration'] and prelude['state']['turn']==0
    send('Inspect the pillar')
    plaza = send('Inspect the prism')['state']
    direction = send('Where is Wen Ruo?')
    assert 'Go to Sect Archive' in direction['narration']
    assert direction['state']==plaza
    send('Go to Sect Archive')
    addressed = send('Ask Wen about folio seven')['state']
    assert addressed['conversation']['person']=='Wen Ruo'
    assert 'here at the desk' in send('Where is Wen?')['narration']
    root = send('What is my sprit root?')
    assert 'Spirit root' in root['narration']
    assert root['state']==addressed
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Sect Archive')
    follow = send('Ask him what it means')
    assert 'Wen Ruo turns the folio toward you' in follow['narration']
    assert follow['state']==addressed
    assert not errors, errors
    print('iPhone WebKit: Archive directions, spoiler guard, typo handling, and Wen follow-up after reload passed.')
