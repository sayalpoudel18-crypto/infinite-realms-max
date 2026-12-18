"""Local iPhone WebKit guest: find practice, raise a shield, spar, and reload."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'])
    page = guest.new_page()
    page.goto(base+'/?play=h-dual')
    field=page.get_by_role('textbox',name='Your message')
    def send(text=None,button=None):
        if button is None:
            field.fill(text)
            button=page.get_by_role('button',name='Send',exact=True)
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
            button.click()
        assert got.value.ok
        expect(field).to_be_enabled()
        return got.value.json()
    advice=send('Can I spar with the training effigy?')
    assert advice['state']['turn']==0 and '4 energy' in advice['narration']
    before=send('Use Stillwater Veil')['state']
    page.reload()
    page.get_by_role('button',name='Game menu',exact=True).click()
    panel=page.locator('[data-panel="cultivation"]')
    panel.locator('summary').click()
    expect(panel).to_contain_text('Shield ready')
    result=send(button=panel.get_by_role('button',name='Spar with the training effigy',exact=True))
    assert result['state']['turn']==before['turn']+1
    assert result['state']['stats']['energy']==before['stats']['energy']-4
    assert result['state']['stats']['hp']==before['stats']['hp']
    assert 'clean hit' in result['narration'] or 'shield catches' in result['narration']
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 2')
    expect(page.locator('.gm').last).to_contain_text(result['narration'])
    guest.close()
    print('iPhone WebKit: optional effigy practice and Water shield persisted after reload')
