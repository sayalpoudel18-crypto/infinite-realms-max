"""Phone/desktop guest follows a root clue, reloads, and uses it at the hearing."""
import os
from urllib.parse import urlsplit, unquote
from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
ENGINE = os.getenv('BROWSER', 'chromium')
expect.set_options(timeout=20000)
proxy = urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if BASE.startswith('https:') else None
launch = {}
if proxy and proxy.hostname:
    launch['proxy'] = {'server': f'{proxy.scheme}://{proxy.hostname}:{proxy.port}'}
    if proxy.username:
        launch['proxy'].update(username=unquote(proxy.username), password=unquote(proxy.password or ''))
if ENGINE == 'chromium' and os.getenv('CHROMIUM_PATH'):
    launch['executable_path'] = os.environ['CHROMIUM_PATH']

with sync_playwright() as pw:
    browser = getattr(pw, ENGINE).launch(**launch)
    device = pw.devices['iPhone 13'] if ENGINE == 'webkit' else {'viewport': {'width': 1440, 'height': 900}}
    guest = browser.new_context(ignore_https_errors=BASE.startswith('https:'), **device)
    page = guest.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    def button(label):
        return page.get_by_role('button', name=label, exact=True)
    def say(line):
        field = page.get_by_role('textbox', name='Your message')
        field.fill(line)
        with page.expect_response(lambda r: r.url.endswith('/api/story') and r.request.method == 'POST') as got:
            button('Send').click()
        assert got.value.ok, line
        expect(page.locator('.you').last).to_contain_text(line)
        expect(field).to_be_enabled()
    gm = page.locator('.gm').last
    page.goto(BASE)
    button('Choose a spirit root').click()
    button('Start: Fire and Water · Normal Grade').click()
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    for line in ['Inspect the pillar', 'Inspect the prism', 'Go to Sect Archive', 'Read folio seven',
                 'Go to the Testing Plaza', 'Enter the Sealed Chamber', 'Inspect the chamber seal',
                 'Go to the Testing Plaza', 'Tell Examiner Lin about the murder plan', 'Rest',
                 'Use Still Breath', 'Read Wen Ruo’s sealed letter', 'Go to the Bell Tower']:
        say(line)
    command = 'Use Stillwater Veil on the bell mark'
    say(command + '?')
    expect(gm).to_contain_text('Asking does not spend Qi or time')
    say(command + ' without spending Qi')
    expect(gm).to_contain_text('No Qi or time spent')
    button(command).click()
    expect(gm).to_contain_text('chalk mark for holding the bell')
    page.reload()
    expect(page.locator('#story-heading')).to_have_text('Path of the Twin Current')
    expect(gm).to_contain_text('chalk mark for holding the bell')
    say('Review the chapter evidence')
    expect(gm).to_contain_text('chalk mark for holding the bell')
    say('Go to the Sect Archive')
    say('Compare the night ledger')
    say('Go to Rain Court')
    button('Publish the evidence in Rain Court').click()
    expect(gm).to_contain_text('A Bell for Everyone')
    expect(gm).to_contain_text('technique’s finding')
    assert not errors, errors
    guest.close()
    browser.close()
    print(f'{ENGINE}: root shortcut, no accidental action, reload, and hearing passed')
