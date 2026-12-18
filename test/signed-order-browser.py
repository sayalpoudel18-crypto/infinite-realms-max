"""An iPhone WebKit guest sees only useful signed-order follow-ups after reload."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'])
    page = guest.new_page()
    page.goto(base + '/?play=h')
    field = page.get_by_role('textbox', name='Your message')

    def pick(name):
        return page.locator('.sug').get_by_role('button', name=name, exact=True)

    def send(text=None, button=None):
        if button is None:
            field.fill(text)
            button = page.get_by_role('button', name='Send', exact=True)
        with page.expect_response(lambda r: r.url.endswith('/api/story') and r.request.method == 'POST') as result:
            button.click()
        assert result.value.ok, (text, result.value.status)
        expect(field).to_be_enabled()
        return result.value.json()

    for action in ['Inspect the pillar', 'Inspect the prism', 'Go to the Sect Archive', 'Read folio seven',
                   'Go to the Testing Plaza', 'Enter the Sealed Chamber', 'Inspect the chamber seal']:
        send(action)
    archive = 'Go to Sect Archive'
    plaza = 'Go to Azure Sect — Testing Plaza'
    warning = 'Warn Wen Ruo about the signed order'
    report = 'Tell Examiner Lin about the murder plan'
    send(button=pick(archive))
    expect(page.locator('.sug button').first).to_have_attribute('aria-label', warning)
    send(button=pick(warning))
    page.reload()
    expect(pick(warning)).to_have_count(0)
    expect(page.locator('.sug button').first).to_have_attribute('aria-label', plaza)
    send(button=pick(plaza))
    expect(pick(archive)).to_have_count(0)
    expect(page.locator('.sug button').first).to_have_attribute('aria-label', report)
    send(button=pick(report))
    expect(page.locator('.gm').last).to_contain_text('Wen Ruo is already waiting')
    guest.close()
    print('iPhone WebKit: completed warning stays off the action list after reload; ending still remembers it')
