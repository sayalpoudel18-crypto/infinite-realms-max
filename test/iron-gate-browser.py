"""iPhone WebKit: questions cannot choose a duel; both Iron Gate endings work."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    for option in ('a', 'b'):
        guest = browser.new_context(**pw.devices['iPhone 13'])
        page = guest.new_page()
        page.goto(base + '/?play=p6')
        field = page.get_by_role('textbox', name='Your message')
        picks = page.locator('.sug button')

        def send(text=None, button=None):
            if button is None:
                field.fill(text)
                button = page.get_by_role('button', name='Send', exact=True)
            with page.expect_response(lambda r: r.url.endswith('/api/story') and r.request.method == 'POST') as received:
                button.click()
            assert received.value.ok
            expect(field).to_be_enabled()
            return received.value.json()['state']

        state = send(button=picks.filter(has_text='Ask Dex about my rank'))
        assert state['turn'] == 0
        for _ in range(8):
            if len(state['clues']) == 4:
                break
            state = send(button=picks.first)
        assert len(state['clues']) == 4
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Vault')
        expect(picks.first).to_have_attribute('aria-label', 'Go to Training Floor')
        for probe in ('Challenge Guild Master Drake to explain the ranking ledger',
                      'Challenge Guild Master Drake on the Training Floor'):
            rejected = send(probe)
            assert 'ending' not in rejected and rejected['turn'] == state['turn']
            assert rejected['location'] == 'Vault'
        expect(picks.filter(has_text='File the results with the council')).to_be_visible()
        if option == 'a':
            send(button=picks.first)
            expect(page.locator('.sub')).to_contain_text('Training Floor')
            final = send(button=picks.first)
        else:
            final = send(button=picks.filter(has_text='File the results with the council'))
        assert final['ending']['id'] == option
        page.reload()
        expect(page.locator('.gm').last).to_contain_text(final['ending']['title'])
        guest.close()
    print('iPhone WebKit: both Iron Gate endings persist; explanation and off-floor commands do not choose')
