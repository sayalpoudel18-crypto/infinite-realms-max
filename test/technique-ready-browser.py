"""Show why a technique is disabled before the player leaves the mobile menu."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    page.goto(base + '/?play=h-fire')
    menu = page.get_by_role('button', name='Game menu', exact=True)
    panel = page.locator('[data-panel="cultivation"]')
    ember = panel.get_by_role('button', name='Use Ember Thread', exact=True)
    field = page.get_by_role('textbox', name='Your message')

    def open_tools():
        menu.click()
        if panel.get_attribute('open') is None:
            panel.locator('summary').click()

    def send(line=None, button=None):
        if button is None:
            field.fill(line)
            button = page.get_by_role('button', name='Send', exact=True)
        with page.expect_response(lambda r: r.url.endswith('/api/story')) as reply:
            button.click()
        assert reply.value.ok
        expect(field).to_have_value('')
        return reply.value.json()['state']

    open_tools()
    expect(ember).to_be_enabled()
    page.get_by_role('button', name='Close', exact=True).click()
    away = send('Go to Sect Archive')
    open_tools()
    expect(ember).to_be_disabled()
    expect(ember).to_have_accessible_description('Practice this at the Testing Plaza. No Qi or time spent.')
    expect(page.locator('.sub')).to_contain_text('Turn '+str(away['turn']))
    page.get_by_role('button', name='Close', exact=True).click()
    send('Go to Testing Plaza')
    trained = send('Train to the next stage')
    assert trained['stats']['qi']==0
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn '+str(trained['turn']))
    open_tools()
    expect(ember).to_be_disabled()
    expect(ember).to_have_accessible_description('You need 12 Qi and 2 energy. Cultivate first.')
    send(button=panel.get_by_role('button', name='Use Still Breath', exact=True))
    open_tools()
    expect(ember).to_be_disabled()
    send(button=panel.get_by_role('button', name='Use Still Breath', exact=True))
    open_tools()
    expect(ember).to_be_enabled()
    result=send(button=ember)
    assert result['stats']['qi']==8 and result['turn']==trained['turn']+3
    expect(page.locator('.gm').last).to_contain_text('Ember Thread')
    ctx.close()
    print('iPhone WebKit: location and low-Qi explanations, reload, and re-enabled action passed')
