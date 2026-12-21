"""The low-energy training choice works on a new iPhone guest and after reload."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    page = browser.new_context(**pw.devices['iPhone 13']).new_page()
    page.goto(base+'/?play=h-dual')

    def panel():
        page.get_by_role('button', name='Game menu', exact=True).click()
        panel = page.locator('[data-panel="cultivation"]')
        if panel.get_attribute('open') is None:
            panel.locator('summary').click()
        return panel

    menu = panel()
    drill = menu.get_by_role('button', name='Practice footwork', exact=True)
    expect(drill).to_be_enabled()
    expect(page.locator('#footwork-info')).to_contain_text('1 XP · 2 energy')
    for i in range(3):
        if not menu.is_visible():
            menu=panel()
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
            drill.click()
        data=got.value.json()
        assert data['state']['turn']==i+1
        assert data['state']['stats']['xp']==i+1
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 3')
    panel()
    expect(drill).to_be_disabled()
    expect(page.locator('#footwork-info')).to_contain_text('already have enough XP')
    expect(page.locator('#stage-requirements')).to_contain_text('XP 3/3')
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    print('iPhone WebKit: footwork cost, saved XP, and useful disabled state passed.')
