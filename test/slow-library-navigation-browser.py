"""An old library reply must not close a story or undo a newer library choice."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    for late_button in ('Search & discover', 'Your games', 'New game'):
        ctx = browser.new_context(**pw.devices['iPhone 13'])
        page = ctx.new_page()
        pending = []
        page.route('**/api/adventures', lambda route: pending.append(route))
        page.goto(base)
        page.get_by_role('button', name=late_button, exact=True).click()
        page.get_by_role('button', name='Play Path of the Hollow Star', exact=True).click()
        expect(page.locator('.sub')).to_contain_text('Turn 0')
        page.locator('.sug .pick').first.click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        draft = page.get_by_role('textbox',name='Your message')
        draft.fill('Ask Lin what the pillar means')
        assert len(pending) == 1
        with page.expect_response(lambda r:r.url.endswith('/api/adventures')):
            pending[0].fulfill(response=pending[0].fetch())
        # Drain the completed fetch and render tasks before reading the page.
        page.evaluate('() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
        expect(page.get_by_role('heading',name='Path of the Hollow Star',exact=True)).to_be_visible()
        expect(draft).to_have_value('Ask Lin what the pillar means')
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        ctx.close()

    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    pending = []
    page.route('**/api/adventures', lambda route: pending.append(route))
    page.goto(base)
    page.get_by_role('button',name='Search & discover',exact=True).click()
    page.get_by_role('button',name='New game',exact=True).click()
    assert len(pending)==1
    with page.expect_response(lambda r:r.url.endswith('/api/adventures')):
        pending[0].fulfill(response=pending[0].fetch())
    expect(page.get_by_role('heading',name='Custom adventure',exact=True)).to_be_visible()
    expect(page.locator('#create-adventure select[name=genre]')).to_be_focused()
    ctx.close()
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    pending = []
    page.route('**/api/adventures', lambda route: pending.append(route))
    page.goto(base + '/?play=p1')
    page.get_by_role('button',name='Search & discover',exact=True).click()
    assert len(pending)==1
    with page.expect_response(lambda r:r.url.endswith('/api/adventures')):
        pending[0].fulfill(response=pending[0].fetch())
    expect(page.get_by_role('searchbox',name='Search')).to_be_focused()
    expect(page.locator('#story-heading')).to_have_count(0)
    page.get_by_role('button',name='Play The House Below',exact=True).click()
    expect(page.locator('#story-heading')).to_have_text('The House Below')
    ctx.close()
    print('iPhone WebKit: slow catalog replies preserved current story, draft and latest library choice')
