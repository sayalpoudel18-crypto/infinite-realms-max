"""An older Wood save gains the optional story without losing its journal."""
import os
import time
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3137').rstrip('/')
old = os.getenv('OLD_VERSION', '0.9.31')
target = os.environ['TARGET_VERSION']
assert old != target

with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'])
    page = guest.new_page()
    assert guest.request.get(base+'/api/health').json()['version']==old
    page.goto(base+'/?play=h-wood')
    note='Private: courier journal check for the existing save.'

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def panel(name):
        button('Game menu').click()
        part = page.locator(f'[data-panel="{name}"]')
        if part.get_attribute('open') is None:
            part.locator('summary').click()
        return part

    def send(line):
        field=page.get_by_role('textbox', name='Your message')
        expect(field).to_be_enabled()
        field.fill(line)
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
            button('Send').click()
        assert got.value.ok
        expect(field).to_have_value('')
        return got.value.json()

    def journal():
        part=panel('journal')
        with page.expect_download() as download:
            part.get_by_role('button', name='Download story journal', exact=True).click()
        text=Path(download.value.path()).read_text()
        button('Close').click()
        assert note not in text
        return text

    send('Inspect the pillar')
    old_run=send('Inspect the prism')
    for _ in range(36):
        if old_run['state']['progression']['level']>=4:
            break
        if 'Break through' in old_run['director']['options']:
            old_run=send('Take the Prism Trial with Lin')
        else:
            old_run=send('Rest' if old_run['state']['stats']['energy']<5 else 'Train to the next stage')
    prior=old_run['state']
    assert prior['progression']['level']==4 and prior['prismTrialPath']=='guided'
    panel('notes').locator('#my-notes').fill(note)
    button('Close').click()
    print('BEFORE_READY: original Wood path reached Qi Condensation and wrote private notes',flush=True)
    for _ in range(90):
        try:
            health=guest.request.get(base+'/api/health',timeout=2000)
            if health.ok and health.json()['version']==target:
                break
        except Exception:
            pass
        time.sleep(1)
    else:
        raise AssertionError('staged build never became available')
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn '+str(prior['turn']))
    expect(panel('notes').locator('#my-notes')).to_have_value(note)
    button('Close').click()
    current=send('Show my stats')['state']
    for key in ('clues','stats','turn','location','progression','prismTrialPath'):
        assert current[key]==prior[key],key
    assert 'Side story: The Second Signal' not in journal()
    send('Ask Jae about the second signal')
    found=send('Inspect the signal plate')
    assert 'crushed vine' in found['narration']
    text=journal()
    assert 'Side story: The Second Signal' in text and 'A worn notch shows' in text
    assert 'Wen finds a duty sheet' not in text and 'You traced the source' not in text
    final=send('Follow the second signal')['state']
    assert final['secondSignal']['choice']=='echo'
    page.reload()
    view=panel('journal')
    expect(view).to_contain_text('You traced the source')
    expect(view).to_contain_text('A worn notch shows')
    button('Close').click()
    text=journal()
    assert 'You traced the source while Jae took the couriers the long way.' in text
    assert 'Discovered clues:' in text and 'Confirmed root: Wood' in text
    assert 'Wen finds a duty sheet' not in text
    assert 'remembers you followed' in send('Ask Jae about the second signal')['narration']
    print('iPhone WebKit: old Wood save preserved; offline journal contains earned side clues and final choice, not private notes.')
