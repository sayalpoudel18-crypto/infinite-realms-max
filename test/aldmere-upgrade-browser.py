"""iPhone WebKit: resume an in-progress Aldmere run after a same-origin server upgrade."""
import os
import time
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3137').rstrip('/')
old_version = os.getenv('OLD_VERSION', '0.9.31')
target_version = os.getenv('TARGET_VERSION', '0.9.49')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'])
    page = guest.new_page()
    page.goto(base+'/?play=p4')
    field = page.get_by_role('textbox', name='Your message')
    gm = page.locator('.gm').last

    def send(line=None):
        button=page.locator('.sug .pick').first
        if line:
            field.fill(line)
            button=page.get_by_role('button',name='Send',exact=True)
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as result:
            button.click()
        assert result.value.ok
        expect(field).to_have_value('')
        return result.value.json()['state']

    assert guest.request.get(base+'/api/health').json()['version']==old_version
    state=send()
    assert len(state['clues'])==1
    older_clue=state['clues'][0]
    assert send()['location'] in ('l2','Guild Hall')
    page.get_by_role('button',name='Game menu',exact=True).click()
    page.get_by_text('Private notes',exact=True).click()
    page.locator('#my-notes').fill('Ask Quill after the update')
    print('BEFORE_READY: older Aldmere save is in the Guild Hall with one clue and a note',flush=True)
    for _ in range(90):
        try:
            reply=guest.request.get(base+'/api/health',timeout=2000)
            if reply.ok and reply.json()['version']==target_version:
                break
        except Exception:
            pass
        time.sleep(1)
    else:
        raise AssertionError('new build did not become available')
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Guild Hall · Turn 2')
    page.get_by_role('button',name='Game menu',exact=True).click()
    page.get_by_text('Private notes',exact=True).click()
    expect(page.locator('#my-notes')).to_have_value('Ask Quill after the update')
    page.get_by_role('button',name='Close',exact=True).click()
    state=send('Ask Quill about the key')
    assert state['clues']==[older_clue] and state['turn']==2
    expect(gm).to_contain_text('old quest notices')
    for _ in range(6):
        if len(state['clues'])==4: break
        state=send()
    assert len(state['clues'])==4
    final=send('Free the heroes from the gate')
    assert final['ending']['id']=='b'
    page.reload()
    expect(gm).to_contain_text('The seam goes dark')
    guest.close()
    print('iPhone WebKit: old Guild Hall location, clue and private note kept; new rescue ending saved')
