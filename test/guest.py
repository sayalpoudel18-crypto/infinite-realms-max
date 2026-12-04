"""Fresh anonymous browser acceptance: shared entry, isolation, Chapter II, and reload."""
import os
from urllib.parse import urlsplit, unquote
from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("BASE_URL", "http://127.0.0.1:3000").rstrip('/')
ENGINE = os.getenv("BROWSER", "chromium")
expect.set_options(timeout=20_000)

def launch_options():
    if not BASE.startswith("https://"):
        return {}
    p = urlsplit(os.getenv("HTTPS_PROXY") or os.getenv("https_proxy") or "")
    if not p.hostname:
        return {}
    proxy = {"server": f"{p.scheme}://{p.hostname}:{p.port}"}
    if p.username:
        proxy.update(username=unquote(p.username), password=unquote(p.password or ""))
    return {"proxy": proxy}

def run(browser, device):
    host = browser.new_context(ignore_https_errors=BASE.startswith("https:"), **device)
    guest = browser.new_context(ignore_https_errors=BASE.startswith("https:"), **device)
    owner_page = host.new_page()
    owner_page.goto(BASE)
    owner_page.get_by_role('button', name='Play Path of the Hollow Star', exact=True).click()
    expect(owner_page.locator('.sub')).to_contain_text('Turn 0')
    if device.get("is_mobile"): owner_page.get_by_role('button', name='Game menu', exact=True).click()
    owner_page.locator('[data-panel="share"] summary').click()
    guest_link = owner_page.get_by_label('Guest link').input_value()
    assert guest_link == BASE + '/?play=h', "share contains only the public world ID"

    page = guest.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(guest_link)
    expect(page.locator('.gm').last).to_contain_text('You return seven years into the past')
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    def send(text, fragment=None):
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        field.fill(text)
        page.get_by_role('button', name='Send', exact=True).click()
        if fragment: expect(page.locator('.gm').last).to_contain_text(fragment)
        expect(page.get_by_role('button', name='Send', exact=True)).to_be_enabled()

    page.get_by_role('button', name='Investigate my spirit roots', exact=True).click()
    expect(page.locator('.gm').last).to_contain_text('star-shaped fracture')
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    for text in ['Inspect the prism','Go to Sect Archive','Read folio seven',
                 'Go to the Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to the Testing Plaza']:
        send(text)
    send('Tell Examiner Lin about the murder plan','A sealed letter from Wen Ruo')
    send('Read the letter','Chapter II: The Bell Beneath the Rain')
    send('Go to Sect Archive')
    send('Compare the night ledger','12 people admitted')
    send('Go to Bell Tower')
    send('Tell Mei I promise to keep her safe','talk about the order first')
    send('Ask her what happened to the bell','I’m trusting what you said')
    send('Go to the Testing Plaza')
    send('Give Lin the evidence for a private inquiry','Witness Under Seal')

    page.reload()
    expect(page.locator('.gm').last).to_contain_text('Witness Under Seal')
    if device.get("is_mobile"): page.get_by_role('button', name='Game menu', exact=True).click()
    page.locator('[data-panel="journal"] summary').click()
    expect(page.locator('[data-panel="journal"]')).to_contain_text('12 people admitted')
    page.locator('[data-panel="timeline"] summary').click()
    expect(page.locator('[data-panel="timeline"]')).to_contain_text('Witness Under Seal')
    if device.get("is_mobile"): page.get_by_role('button', name='Close', exact=True).click()
    expect(owner_page.locator('.sub')).to_contain_text('Turn 0')
    owner_page.reload()
    owner_page.get_by_role('button', name='Continue Path of the Hollow Star', exact=True).click()
    expect(owner_page.locator('.sub')).to_contain_text('Turn 0')
    assert not errors, errors
    guest.close()
    host.close()

with sync_playwright() as play:
    browser = play.webkit.launch(**launch_options()) if ENGINE == 'webkit' else play.chromium.launch(
        executable_path=os.getenv('CHROMIUM_PATH') or None, **launch_options())
    try:
        run(browser, play.devices['iPhone 13'] if ENGINE == 'webkit' else {'viewport': {'width': 1440,'height': 900}})
        print(f'{ENGINE}: independent guest link, two chapters, choice, journal, timeline, and save/reload passed')
    finally:
        browser.close()
