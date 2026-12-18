"""Reload a library-opened story without putting its key in the URL or spawning a replacement."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    for title, ident, action in [
        ('Path of the Hollow Star', 'h', 'Investigate my spirit roots'),
        ('The House Below', 'p14', 'Inspect the scratches on the Entrance Hall door'),
    ]:
        guest = browser.new_context(**pw.devices['iPhone 13'])
        page = guest.new_page()
        page.goto(base)
        if ident == 'p14':
            page.get_by_role('button', name='Search & discover', exact=True).click()
        page.get_by_role('button', name=f'Play {title}', exact=True).click()
        page.get_by_role('button', name=action, exact=True).click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        field = page.get_by_role('textbox', name='Your message')
        field.fill('Where did the sound come from?')
        # A refresh should stay in the story, not open a guest link or lose the draft.
        page.reload()
        expect(page.locator('#story-heading')).to_have_text(title, timeout=4000)
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        expect(field).to_have_value('Where did the sound come from?')
        assert page.url == base + '/'
        assert page.evaluate('history.state') == {'localResumeId': ident}
        page.get_by_role('button', name='Worlds', exact=True).click()
        page.reload()
        expect(page.locator('#library-heading')).to_be_visible()
        if ident == 'p14':
            page.get_by_role('button', name='Search & discover', exact=True).click()
        page.get_by_role('button', name=f'Continue {title}', exact=True).click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        # Simulate the system losing site storage but retaining tab history.
        key = 'irm-v1-key-' + ident
        page.evaluate('key => localStorage.removeItem(key)', key)
        page.reload()
        expect(page.get_by_role('alert')).to_contain_text('Nothing was restarted')
        assert page.evaluate('key => localStorage.getItem(key)', key) is None
        guest.close()
    print('iPhone WebKit: built-in and preset shelf stories resume on reload; missing keys do not start over')
