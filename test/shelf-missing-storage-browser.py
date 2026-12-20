"""A Continue card must never seed an empty backend or replace its key."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134')
empty = os.getenv('EMPTY_BASE_URL', 'http://127.0.0.1:3135')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    for ident, title in [('h','Path of the Hollow Star'), ('p14','The House Below')]:
        ctx = browser.new_context(**pw.devices['iPhone 13'])
        opener = ctx.new_page()
        opener.goto(base + '/?play=' + ident)
        opener.locator('.sug .pick').first.click()
        expect(opener.locator('.sub')).to_contain_text('Turn 1')
        key = opener.evaluate('id => localStorage.getItem("irm-v1-key-" + id)', ident)
        opener.close()

        page = ctx.new_page()
        requests = []
        def missing(route):
            requests.append(route.request.post_data_json)
            route.fulfill(response=route.fetch(url=empty + '/api/campaign'))
        page.route('**/api/campaign', missing)
        page.goto(base)
        page.get_by_role('button', name='Your games', exact=True).click()
        card = page.get_by_role('button', name='Continue ' + title, exact=True)
        card.click()
        expect(page.get_by_role('alert')).to_contain_text('Nothing was restarted')
        assert len(requests)==1 and requests[0]['key']==key and requests[0]['resumeOnly'] is True
        page.get_by_role('button', name='Start a separate playthrough', exact=True).click()
        expect(page.locator('.sub')).to_contain_text('Turn 0')
        assert requests[-1]['key']!=key and requests[-1]['resumeOnly'] is False
        assert page.evaluate('id => localStorage.getItem("irm-v1-key-" + id)', ident)==key
        page.unroute('**/api/campaign')
        page.get_by_role('button', name='Worlds', exact=True).click()
        card.click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')

        # If storage changes after a rendered Continue card, the click cannot create.
        another = ctx.new_page()
        another.goto(base)
        another.get_by_role('button', name='Your games', exact=True).click()
        stale_card = another.get_by_role('button', name='Continue ' + title, exact=True)
        expect(stale_card).to_be_visible()
        another.evaluate('id => localStorage.removeItem("irm-v1-key-" + id)', ident)
        another.route('**/api/campaign', missing)
        before=len(requests)
        stale_card.click()
        expect(another.get_by_role('alert')).to_contain_text('Nothing was restarted')
        assert len(requests)==before
        ctx.close()
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    calls = []
    def lose_first_open(route):
        body = route.request.post_data_json
        calls.append(body)
        if len(calls) == 1:
            original = route.fetch()
            assert original.ok and body['resumeOnly'] is False
            route.abort()
        else:
            route.continue_()
    page.route('**/api/campaign', lose_first_open)
    page.goto(base + '/?play=h')
    page.get_by_role('button', name='Retry loading', exact=True).click()
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    assert len(calls) == 2 and calls[1]['resumeOnly'] is True and calls[0]['key'] == calls[1]['key']
    ctx.close()
    print('iPhone WebKit: Continue never recreated missing saves; separate run was explicit; lost first reply read the existing save')
