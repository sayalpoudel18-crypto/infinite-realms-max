"""iPhone WebKit: resume an in-progress festival run after a same-origin server upgrade."""
import os
import time
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3137').rstrip('/')
old_version = os.getenv('OLD_VERSION', '0.9.31')
target_version = os.getenv('TARGET_VERSION', '0.9.48')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'])
    page = guest.new_page()
    page.goto(base+'/?play=p2')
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
    assert send()['location'] in ('l2','Music Room')
    page.get_by_role('button',name='Game menu',exact=True).click()
    page.get_by_text('Private notes',exact=True).click()
    page.locator('#my-notes').fill('Ask Noor after the update')
    print('BEFORE_READY: older Festival Rival save is in the Music Room with one clue and a note',flush=True)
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
    expect(page.locator('.sub')).to_contain_text('Music Room · Turn 2')
    page.get_by_role('button',name='Game menu',exact=True).click()
    page.get_by_text('Private notes',exact=True).click()
    expect(page.locator('#my-notes')).to_have_value('Ask Noor after the update')
    page.get_by_role('button',name='Close',exact=True).click()
    state=send('Ask Theo about the letter')
    assert state['clues']==[older_clue] and state['turn']==2
    expect(gm).to_contain_text('same line they sent me')
    for _ in range(6):
        if len(state['clues'])==4: break
        state=send()
    assert len(state['clues'])==4
    final=send('Request a fair redraw')
    assert final['ending']['id']=='b'
    page.reload()
    expect(gm).to_contain_text('Nobody keeps score')
    guest.close()
    print('iPhone WebKit: old Music Room location, clue and private note kept; new redraw ending saved')
