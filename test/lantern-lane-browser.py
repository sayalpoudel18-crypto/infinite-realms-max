"""iPhone WebKit: Haru's advice follows the evidence and both choices save."""
import os
import time
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
upgrade = os.getenv('VERIFY_UPGRADE') == '1'
target = os.getenv('TARGET_VERSION', '0.9.45')
branches = (
    ('a', 'Offer to share the festival stall', 'Half the stall money'),
    ('b', 'Enter the festival cooking contest', 'pot has been scraped clean'),
)
with sync_playwright() as pw, pw.webkit.launch() as browser:
    for option, command, cost in branches[:1] if upgrade else branches:
        ctx = browser.new_context(**pw.devices['iPhone 13'])
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(base + '/?play=p7')
        box = page.get_by_role('textbox', name='Your message')
        gm = page.locator('.gm').last
        if not upgrade:
            expect(gm).to_contain_text('forty bowls')

        def send(message=None):
            expect(box).to_be_enabled()
            if message:
                box.fill(message)
                button = page.get_by_role('button', name='Send', exact=True)
            else:
                button = page.locator('.sug .pick').first
            with page.expect_response(lambda response: response.url.endswith('/api/story')) as got:
                button.click()
            assert got.value.ok
            expect(box).to_have_value('')
            return got.value.json()['state']

        if upgrade:
            assert ctx.request.get(base + '/api/health').json()['version'] == '0.9.31'
            state = send()
            assert len(state['clues']) == 1
            old_clue = state['clues'][0]
            print('BEFORE_READY: Lantern Lane has an older saved clue', flush=True)
            for _ in range(100):
                try:
                    health = ctx.request.get(base + '/api/health', timeout=2000)
                    if health.ok and health.json()['version'] == target:
                        break
                except Exception:
                    pass
                time.sleep(1)
            else:
                raise AssertionError('New version not served')
            page.reload()
            expect(page.locator('.sub')).to_contain_text('Turn 1')
            state = send('Ask Haru about the festival')
            expect(gm).to_contain_text('knew the recipe')
            assert state['clues'] == [old_clue] and state['turn'] == 1
        else:
            state = send('Ask Haru about the first bowl')
            expect(gm).to_contain_text('never charged the lantern lighter')
            assert state['turn'] == 0
        for _ in range(8):
            if len(state['clues']) == 4:
                break
            state = send()
        assert len(state['clues']) == 4
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Storeroom')
        before = send('Ask Haru about the festival')
        expect(gm).to_contain_text('share the stall and the money')
        assert before == send(command + '?')
        final = send(command)
        assert final['ending']['id'] == option
        expect(gm).to_contain_text(cost)
        page.reload()
        expect(gm).to_contain_text(cost)
        assert not errors, errors
        ctx.close()
    print('iPhone WebKit: old Lantern Lane clue retained and new festival ending saved' if upgrade else
          'iPhone WebKit: Haru advice, discovery, noncommitting questions, and both festival endings passed')
