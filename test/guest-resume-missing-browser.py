"""A guest refresh is a resume, never a new run if the saved key has vanished."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=6500)
with sync_playwright() as pw, pw.webkit.launch() as browser:
    for ident in ('h', 'p14'):
        ctx = browser.new_context(**pw.devices['iPhone 13'])
        page = ctx.new_page()
        page.goto(base + '/?play=' + ident)
        page.locator('.sug .pick').first.click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        field = page.get_by_role('textbox', name='Your message')
        field.fill('Where did that come from?')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        expect(field).to_have_value('Where did that come from?')
        key = 'irm-v1-key-' + ident
        page.evaluate('key => localStorage.removeItem(key)', key)
        attempted = []
        page.on('request', lambda request: attempted.append(request.url) if request.url.endswith('/api/campaign') else None)
        page.reload()
        expect(page.get_by_role('alert')).to_contain_text('Nothing was restarted')
        assert page.evaluate('key => localStorage.getItem(key)', key) is None
        assert not attempted
        assert page.url == base + '/?play=' + ident
        ctx.close()

    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    page.goto(base + '/?play=h')
    field = page.get_by_role('textbox', name='Your message')
    field.fill('Restart the story')
    page.get_by_role('button', name='Send', exact=True).click()
    page.get_by_role('button', name='Start a separate run', exact=True).click()
    expect(page.locator('#story-heading')).to_contain_text('(new run)')
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    assert page.url == base + '/'
    page.reload()
    expect(page.locator('#story-heading')).to_contain_text('(new run)')
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    # Simulate an old tab whose separate-run card index is unavailable.
    page.evaluate("""() => {
      history.replaceState({localResumeId:'run-00000000000000000000000000000000'}, '', '/?play=h');
    }""")
    page.reload()
    expect(page.get_by_role('alert')).to_contain_text('Nothing was restarted')
    expect(page.locator('#library-heading')).to_be_visible()
    expect(page.locator('#story-heading')).to_have_count(0)
    ctx.close()
    print('iPhone WebKit: known guest links and separate runs no longer fall back to a new or different save')
