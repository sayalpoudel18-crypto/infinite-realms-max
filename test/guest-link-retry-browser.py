"""A linked preset explains and retries a library outage without replacing a save."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=7000)

with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'])
    page = guest.new_page()
    calls = []
    page.on('request', lambda r: calls.append(r.post_data_json) if r.url.endswith('/api/campaign') else None)
    blocked = True

    def library(route):
        if blocked:
            route.fulfill(status=503, json={'error': 'Unavailable for this test'})
        else:
            route.continue_()

    page.route('**/api/adventures', library)
    page.goto(base+'/?play=p1')
    retry = page.get_by_role('button', name='Retry guest link', exact=True)
    expect(page.locator('#guest-preset-status')).to_have_text('The adventure library couldn’t load. Retry this link, or pick another story below.')
    assert calls == []
    blocked = False
    retry.click()
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    assert len(calls)==1 and calls[0]['world']=='p1'
    page.locator('.sug .pick').first.click()
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    assert len(calls)==2 and calls[0]['key']==calls[1]['key']
    guest.close()
    print('iPhone WebKit: linked preset catalog retry opens the selected story, and reload resumes the same save')
