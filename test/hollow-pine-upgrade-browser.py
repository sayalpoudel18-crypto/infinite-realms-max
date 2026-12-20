"""Keep a v0.9.31 boot-print statement verbatim after upgrading a guest save."""
import os
import time
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3137').rstrip('/')
old = os.getenv('OLD_VERSION', '0.9.31')
target = os.getenv('TARGET_VERSION', '0.9.51')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'])
    page = guest.new_page()
    page.goto(base + '/?play=p10')
    field = page.get_by_role('textbox', name='Your message')
    gm = page.locator('.gm').last

    def send(line=None):
        button = page.locator('.sug .pick').first
        if line:
            field.fill(line)
            button = page.get_by_role('button', name='Send', exact=True)
        with page.expect_response(lambda r: r.url.endswith('/api/story')) as result:
            button.click()
        assert result.value.ok
        expect(field).to_have_value('')
        return result.value.json()['state']

    assert guest.request.get(base + '/api/health').json()['version'] == old
    for _ in range(4):
        progress = send()
    assert len(progress['clues']) == 3 and progress['turn'] == 4
    assert 'wears boots like that' in progress['clues'][2]
    menu = page.get_by_role('button', name='Game menu', exact=True)
    menu.click()
    page.get_by_text('Private notes', exact=True).click()
    page.locator('#my-notes').fill('Check who made the boot prints')
    page.get_by_role('button', name='Close', exact=True).click()
    print('BEFORE_READY: older Hollow Pine guest has the original boot-print statement and a local note', flush=True)
    for _ in range(90):
        try:
            response = guest.request.get(base + '/api/health', timeout=2000)
            if response.ok and response.json()['version'] == target:
                break
        except Exception:
            pass
        time.sleep(1)
    else:
        raise AssertionError('new build did not become available')

    page.reload()
    expect(page.locator('.sub')).to_contain_text('Forest Path · Turn 4')
    menu.click()
    page.get_by_text('Private notes', exact=True).click()
    expect(page.locator('#my-notes')).to_have_value('Check who made the boot prints')
    page.get_by_role('button', name='Close', exact=True).click()
    remembered = send('Ask them why')
    assert remembered['clues'] == progress['clues']
    assert remembered['stats'] == progress['stats'] and remembered['turn'] == progress['turn']
    state = send()
    assert state['location'] == 'Bone Market'
    assert len(send()['clues']) == 4
    assert send('Free the guardian')['ending']['id'] == 'b'
    page.reload()
    expect(gm).to_contain_text('a head breaks the surface')
    guest.close()
    print('iPhone WebKit: exact older Hollow Pine witness clue and private note preserved; new guardian ending saved')
