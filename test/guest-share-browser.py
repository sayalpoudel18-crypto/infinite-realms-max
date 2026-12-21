"""A public variant shares no private data, even during a slow copy attempt."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    owner = browser.new_context(**pw.devices['iPhone 13'])
    guest = browser.new_context(**pw.devices['iPhone 13'])
    page, other = owner.new_page(), guest.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("""
      window.clipboardAttempts = [];
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
        writeText: (text) => new Promise((resolve, reject) =>
          clipboardAttempts.push({text, resolve, reject}))
      }});
    """)
    attempts = []
    other.on('request', lambda r: attempts.append(r.post_data_json) if r.url.endswith('/api/campaign') else None)

    def button(surface, name):
        return surface.get_by_role('button', name=name, exact=True)

    def share(surface):
        button(surface, 'Game menu').click()
        pane = surface.locator('[data-panel="share"]')
        if pane.get_attribute('open') is None:
            pane.locator('summary').click()
        return pane.get_by_label('Guest link', exact=True)

    page.goto(base+'/?play=h')
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    link = share(page)
    expect(link).to_have_value(base+'/?play=h')
    button(page, 'Copy link').click()
    assert page.evaluate('clipboardAttempts[0].text') == base+'/?play=h'

    # Switching stories while an old copy is pending must not select the
    # new story's URL or announce that the new URL was copied.
    button(page, 'Close').click()
    button(page, 'Worlds').click()
    button(page, 'Play The Hundredth Floor').click()
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    link = share(page)
    expect(link).to_have_value(base+'/?play=t')
    page.evaluate("async () => { clipboardAttempts[0].reject(new Error('Permission denied')); await Promise.resolve(); }")
    expect(page.locator('#copy-status')).to_have_text('')
    expect(link).not_to_be_focused()

    button(page, 'Copy link').click()
    page.evaluate("clipboardAttempts[1].reject(new Error('Permission denied'))")
    expect(page.locator('#copy-status')).to_contain_text('copy the address')
    expect(link).to_be_focused()
    button(page, 'Copy link').click()
    page.evaluate("clipboardAttempts[2].resolve()")
    expect(page.locator('#copy-status')).to_contain_text('Link copied')

    page.goto(base+'/?play=t-full')
    expect(page.locator('#story-heading')).to_contain_text('(expanded)', timeout=5000)
    page.locator('.sug .pick').first.click()
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    link = share(page)
    expect(link).to_have_value(base+'/?play=t-full')
    other.goto(link.input_value())
    expect(other.locator('#story-heading')).to_contain_text('(expanded)')
    expect(other.locator('.sub')).to_contain_text('Turn 0')
    assert len(attempts)==1 and attempts[0]['world']=='t-full'
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    assert not errors, errors
    print('iPhone WebKit: stale clipboard results ignored, same-story copy fallback works, expanded guest progress is independent.')
