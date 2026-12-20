"""A missing save must never loop retries, recreate the save, or swallow a draft."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134')
missing = os.getenv('EMPTY_BASE_URL', 'http://127.0.0.1:3135')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    for has_draft in (False, True):
        ctx = browser.new_context(**pw.devices['iPhone 13'])
        page = ctx.new_page()
        button = lambda label: page.get_by_role('button', name=label, exact=True)
        field = page.get_by_role('textbox', name='Your message', exact=True)
        page.goto(base + '/?play=h')
        page.locator('.sug .pick').first.click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        held = []
        page.route('**/api/story', lambda route: held.append(route))
        field.fill('Cultivate')
        button('Send').click()
        expect(page.locator('.pending-preview')).to_contain_text('Cultivate')
        if has_draft:
            field.fill('Ask Lin about the prism')
        response = held[0].fetch(url=missing + '/api/story')
        assert response.status == 404
        held[0].fulfill(response=response)
        expect(page.get_by_role('alert')).to_contain_text('Nothing was restarted')
        expect(button('Retry send')).to_have_count(0)
        expect(button('Retry loading')).to_be_enabled()
        expect(page.get_by_role('textbox', name='Unsent text', exact=True).first).to_have_value(
            'Ask Lin about the prism' if has_draft else 'Cultivate')
        if has_draft:
            expect(page.get_by_role('textbox', name='Unsent text', exact=True).last).to_have_value('Cultivate')
        requests = []
        def empty(route):
            requests.append(route.request.post_data_json)
            route.fulfill(response=route.fetch(url=missing + '/api/campaign'))
        page.route('**/api/campaign', empty)
        page.reload()
        expect(page.get_by_role('alert')).to_contain_text('Nothing was restarted')
        assert len(requests) == 1 and requests[0]['resumeOnly'] is True
        assert len(held) == 1
        expect(page.get_by_role('textbox', name='Unsent text', exact=True).last).to_have_value('Cultivate')
        page.unroute('**/api/campaign')
        page.unroute('**/api/story')
        button('Retry loading').click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        expect(field).to_have_value('Ask Lin about the prism' if has_draft else 'Cultivate')
        if has_draft:
            button('Clear message').click()
            button('Restore unsent text (1)').click()
            expect(field).to_have_value('Cultivate')
        button('Send').click()
        expect(page.locator('.sub')).to_contain_text('Turn 2')
        expect(field).to_have_value('')
        ctx.close()
    print('iPhone WebKit: missing save never recreated; both drafts retained across reload; no replay until explicit Send')
