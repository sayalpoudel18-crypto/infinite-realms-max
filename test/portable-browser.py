"""Browser encryption and restoring to a second anonymous device or origin."""
import json
import os
import time
from pathlib import Path
from urllib.parse import urlsplit,unquote
from playwright.sync_api import expect,sync_playwright

BASE=os.getenv('BASE_URL','http://127.0.0.1:3131').rstrip('/')
OTHER=os.getenv('RESTORE_URL',BASE).rstrip('/')
UPGRADE=os.getenv('VERIFY_UPGRADE')=='1'
BROWSER=os.getenv('BROWSER','chromium')
expect.set_options(timeout=20_000)

def launch_options():
    u=urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if BASE.startswith('https://') else urlsplit('')
    if not u.hostname: return {}
    p={'server':f'{u.scheme}://{u.hostname}:{u.port}'}
    if u.username: p.update(username=unquote(u.username),password=unquote(u.password or ''))
    return {'proxy':p}

def test(browser, device):
    source=browser.new_context(ignore_https_errors=BASE.startswith('https:'),accept_downloads=True,**device)
    target=browser.new_context(ignore_https_errors=OTHER.startswith('https:'),**device)
    user=source.new_page()
    user.goto(BASE+'/?play=h')
    expect(user.locator('.sub')).to_contain_text('Turn 0')
    user.get_by_role('button',name='Investigate my spirit roots',exact=True).click()
    expect(user.locator('.gm').last).to_contain_text('star-shaped fracture')
    if device.get('is_mobile'): user.get_by_role('button',name='Game menu',exact=True).click()
    user.locator('[data-panel="backup"] summary').click()
    phrase='portable-browser-test only'
    user.get_by_label('New backup passphrase' if UPGRADE else 'New transfer passphrase').fill(phrase)
    with user.expect_download(timeout=30_000) as got:
        user.get_by_role('button',name='Download encrypted backup' if UPGRADE else 'Download encrypted transfer file',exact=True).click()
    backup=Path(got.value.path()).read_bytes()
    doc=json.loads(backup)
    assert len(doc['payload'])>16 and 'key' not in doc and phrase not in backup.decode()
    user.locator('[data-panel="notes"] summary').click()
    note='private note stays on this device' if UPGRADE else '\nprivate note stays on this device\n  <check the prism> & wait.'
    user.locator('#my-notes').fill(note)
    if device.get('is_mobile'): user.locator('#close-menu').click()
    if UPGRADE:
        print('BEFORE_READY: old guest progress, transfer file and local note saved',flush=True)
        for _ in range(100):
            try:
                health=source.request.get(BASE+'/api/health',timeout=8000)
                if health.ok and health.json()['version']=='0.9.29': break
            except Exception: pass
            time.sleep(3)
        else: raise AssertionError('New version not served')
        user.reload()
        expect(user.locator('.sub')).to_contain_text('Turn 1',timeout=30_000)

    def reopen(page,wrong=False):
        page.get_by_role('button',name='Open transferred save',exact=True).click()
        page.get_by_label('Encrypted save file').set_input_files({'name':'infinite-realms-save.json','mimeType':'application/json','buffer':backup})
        if wrong:
            page.get_by_label('File passphrase',exact=True).fill('wrong trial passphrase')
            page.get_by_role('button',name='Open playthrough',exact=True).click()
            expect(page.locator('#restore-status')).to_contain_text('passphrase is wrong')
        page.get_by_label('File passphrase',exact=True).fill(phrase)
        page.get_by_role('button',name='Open playthrough',exact=True).click()

    def panel(page,which):
        if device.get('is_mobile'): page.get_by_role('button',name='Game menu',exact=True).click()
        page.locator(f'[data-panel="{which}"] summary').click()

    user.get_by_role('button',name='Worlds',exact=True).click()
    reopen(user)
    expect(user.locator('.sub')).to_contain_text('Turn 1')
    expect(user.locator('.story-title')).not_to_contain_text('(linked save)')
    panel(user,'notes')
    expect(user.locator('#my-notes')).to_have_value(note)
    user.locator('[data-panel="journal"] summary').click()
    with user.expect_download(timeout=25_000) as got:
        user.get_by_role('button',name='Download story journal',exact=True).click()
    journal=Path(got.value.path()).read_text()
    assert 'Discovered clues:' in journal and 'star-shaped fracture' in journal and 'not the full story' in journal
    assert 'private note stays' not in journal and 'Confirmed root:' not in journal

    if not UPGRADE:
        # A browser storage refusal must not eat a note when reopening the scene.
        user.evaluate("""() => {
          window.nativeSetItem = Storage.prototype.setItem;
          Storage.prototype.setItem = function(key,value) {
            if (key.startsWith('irm-v1-notes-')) throw new DOMException('Full','QuotaExceededError');
            return window.nativeSetItem.call(this,key,value);
          };
        }""")
        if user.locator('[data-panel="notes"]').get_attribute('open') is None:
            user.locator('[data-panel="notes"] summary').click()
        unsaved = '\nThis line is only in the tab.'
        user.locator('#my-notes').fill(unsaved)
        expect(user.locator('#notes-status')).to_contain_text('could not be saved')
        if device.get('is_mobile'): user.locator('#close-menu').click()
        user.get_by_role('button',name='Worlds',exact=True).click()
        user.get_by_role('button',name='Continue Path of the Hollow Star',exact=True).click()
        expect(user.locator('.sub')).to_contain_text('Turn 1')
        if device.get('is_mobile') and user.locator('#game-menu').get_attribute('aria-expanded')=='false':
            user.get_by_role('button',name='Game menu',exact=True).click()
        if user.locator('[data-panel="notes"]').get_attribute('open') is None:
            user.locator('[data-panel="notes"] summary').click()
        expect(user.locator('#my-notes')).to_have_value(unsaved)
        user.evaluate('() => { Storage.prototype.setItem = window.nativeSetItem; }')
        user.locator('#my-notes').fill(note)
        expect(user.locator('#notes-status')).to_be_empty()

    receiver=target.new_page()
    receiver.goto(OTHER)
    if not UPGRADE:
        # Closing the transfer screen while the server checks the save is a cancel,
        # not permission to open that story after an unrelated navigation.
        held=[]
        receiver.route('**/api/campaign',lambda route: held.append(route))
        reopen(receiver)
        expect(receiver.locator('#restore-status')).to_contain_text('Opening save file')
        for _ in range(100):
            if held: break
            receiver.wait_for_timeout(25)
        assert len(held)==1 and held[0].request.post_data_json['resumeOnly']
        receiver.get_by_role('button',name='Cancel transfer',exact=True).click()
        expect(receiver.get_by_role('button',name='Open transferred save',exact=True)).to_be_focused()
        expect(receiver.locator('#restore-campaign')).to_have_count(0)
        with receiver.expect_response(lambda response: response.url.endswith('/api/campaign')) as checked:
            held[0].continue_()
        assert checked.value.ok
        receiver.wait_for_timeout(400)  # Let the delayed success handler try to render.
        assert len(held)==1, 'Cancelled transfer still tried to open the save'
        assert receiver.evaluate("localStorage.getItem('irm-v1-extra-runs') === null")
        expect(receiver.get_by_role('heading',name='Select a game')).to_be_visible()
        held.clear()
        reopen(receiver)
        for _ in range(100):
            if held: break
            receiver.wait_for_timeout(25)
        assert len(held)==1 and held[0].request.post_data_json['resumeOnly']
        # A player can change their mind by changing the file or passphrase,
        # even if they leave the transfer screen open.
        changed_phrase=receiver.get_by_label('File passphrase',exact=True)
        changed_phrase.fill('this is a new selection')
        with receiver.expect_response(lambda response: response.url.endswith('/api/campaign')) as checked:
            held[0].continue_()
        assert checked.value.ok
        receiver.wait_for_timeout(400)
        assert len(held)==1, 'An obsolete selection still tried to open the save'
        assert receiver.evaluate("localStorage.getItem('irm-v1-extra-runs') === null")
        expect(changed_phrase).to_have_value('this is a new selection')
        expect(receiver.locator('#restore-status')).to_contain_text('Selection changed')
        expect(receiver.get_by_role('button',name='Open playthrough',exact=True)).to_be_enabled()
        receiver.get_by_role('button',name='Cancel transfer',exact=True).click()
        receiver.unroute('**/api/campaign')
    reopen(receiver,True)
    expect(receiver.locator('.sub')).to_contain_text('Turn 1')
    expect(receiver.locator('.gm').last).to_contain_text('star-shaped fracture')
    receiver.get_by_role('button',name='Worlds',exact=True).click()
    reopen(receiver)
    expect(receiver.locator('.sub')).to_contain_text('Turn 1')
    receiver.get_by_role('button',name='Worlds',exact=True).click()
    expect(receiver.get_by_role('button',name='Continue Path of the Hollow Star (linked save)',exact=True)).to_have_count(1)
    if not UPGRADE:
        # Simulate an older linked card and a save that goes missing between visits.
        receiver.evaluate("""() => {
          const id = 'irm-v1-extra-runs';
          const cards = JSON.parse(localStorage.getItem(id));
          delete cards[0].linkedSave;
          localStorage.setItem(id,JSON.stringify(cards));
        }""")
        receiver.reload()
        requests = []
        def missing(route):
            body = route.request.post_data_json
            requests.append(body)
            route.fulfill(status=404,json={'error':'Campaign not found'})
        receiver.route('**/api/campaign',missing)
        receiver.get_by_role('button',name='Continue Path of the Hollow Star (linked save)',exact=True).click()
        expect(receiver.get_by_role('alert')).to_contain_text('Nothing was restarted')
        receiver.get_by_role('button',name='Retry loading',exact=True).click()
        expect(receiver.get_by_role('alert')).to_contain_text('Nothing was restarted')
        assert len(requests)==2 and all(r['resumeOnly'] is True for r in requests)
        assert requests[0]['key']==requests[1]['key']
        receiver.unroute('**/api/campaign',missing)
        receiver.get_by_role('button',name='Retry loading',exact=True).click()
        expect(receiver.locator('.sub')).to_contain_text('Turn 1')
        expect(receiver.locator('.gm').last).to_contain_text('star-shaped fracture')
        receiver.get_by_role('button',name='Worlds',exact=True).click()

    # A separate run of the same world stays intact.
    receiver.get_by_role('button',name='Play Path of the Hollow Star',exact=True).click()
    expect(receiver.locator('.sub')).to_contain_text('Turn 0')
    receiver.get_by_role('button',name='Worlds',exact=True).click()
    receiver.get_by_role('button',name='Continue Path of the Hollow Star (linked save)',exact=True).click()
    expect(receiver.locator('.sub')).to_contain_text('Turn 1')
    pending_note=receiver.get_by_role('textbox',name='Your message')
    pending_note.fill('A draft in the restored tab')
    # Another open copy advances the same save while the restored tab stays at Turn 1.
    if device.get('is_mobile'): user.locator('#close-menu').click()
    user.get_by_role('textbox',name='Your message').fill('Inspect the prism')
    user.get_by_role('button',name='Send',exact=True).click()
    expect(user.locator('.sub')).to_contain_text('Turn 2')
    panel(receiver,'delete')
    expect(receiver.locator('#delete-playthrough')).to_contain_text('on every device')
    delete_button=receiver.get_by_role('button',name='Delete playthrough',exact=True)
    confirm=receiver.get_by_label('Type DELETE to confirm')
    expect(delete_button).to_be_enabled()
    confirm.fill('DELETE')
    with receiver.expect_response(lambda r:r.url.endswith('/api/campaign') and r.request.method=='DELETE') as conflict:
        delete_button.click()
    assert conflict.value.status==409
    expect(receiver.locator('.sub')).to_contain_text('Turn 2')
    expect(confirm).to_have_value('')
    expect(pending_note).to_have_value('A draft in the restored tab')
    expect(receiver.locator('#delete-status')).to_contain_text('Nothing was deleted')
    expect(delete_button).to_be_enabled()
    confirm.fill('DELETE')
    with receiver.expect_response(lambda r:r.url.endswith('/api/campaign') and r.request.method=='DELETE') as deleted:
        delete_button.click()
    assert deleted.value.ok and deleted.value.json()['deleted']
    expect(receiver.locator('#storage-status')).to_contain_text('Playthrough deleted')
    receiver.get_by_role('button',name='Continue Path of the Hollow Star',exact=True).click()
    expect(receiver.locator('.sub')).to_contain_text('Turn 0')
    user.reload()
    if UPGRADE:  # The legacy target predates shelf resume.
        user.get_by_role('button',name='Continue Path of the Hollow Star',exact=True).click()
    expect(user.get_by_text('This playthrough was deleted.',exact=False).first).to_be_visible()
    if not UPGRADE:
        user.get_by_role('button',name='Start a fresh playthrough',exact=True).click()
        expect(user.locator('.sub')).to_contain_text('Turn 0')
        expect(user.locator('.gm').last).to_contain_text('You return seven years into the past')
        if device.get('is_mobile') and user.locator('#game-menu').get_attribute('aria-expanded')=='false':
            user.get_by_role('button',name='Game menu',exact=True).click()
        if user.locator('[data-panel="notes"]').get_attribute('open') is None:
            user.locator('[data-panel="notes"] summary').click()
        expect(user.locator('#my-notes')).to_have_value('')
    source.close()
    target.close()

with sync_playwright() as p:
    b=p.webkit.launch(**launch_options()) if BROWSER=='webkit' else p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None,**launch_options())
    try:
        test(b,p.devices['iPhone 13'] if BROWSER=='webkit' else {'viewport':{'width':1440,'height':900}})
        print(f'{BROWSER}: legacy-compatible transfer, same-card reopening, journal and shared-delete isolation passed')
    finally:
        b.close()
