"""Browser encryption and restoring to a second anonymous device or origin."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit,unquote
from playwright.sync_api import expect,sync_playwright

BASE=os.getenv('BASE_URL','http://127.0.0.1:3131').rstrip('/')
OTHER=os.getenv('RESTORE_URL',BASE).rstrip('/')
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
    user.get_by_label('New backup passphrase').fill(phrase)
    with user.expect_download(timeout=25_000) as got:
        user.get_by_role('button',name='Download encrypted backup').click()
    backup=Path(got.value.path()).read_bytes()
    doc=json.loads(backup)
    assert len(doc['payload'])>16 and 'key' not in doc and phrase not in backup.decode()
    receiver=target.new_page()
    receiver.goto(OTHER)
    receiver.get_by_role('button',name='Restore save',exact=True).click()
    receiver.get_by_label('Save backup file').set_input_files({'name':'infinite-realms-save.json','mimeType':'application/json','buffer':backup})
    receiver.get_by_label('Backup passphrase',exact=True).fill('wrong trial passphrase')
    receiver.get_by_role('button',name='Restore campaign').click()
    expect(receiver.locator('#restore-status')).to_contain_text('passphrase is wrong')
    expect(receiver.get_by_role('button',name='Play Path of the Hollow Star',exact=True)).to_be_visible()
    receiver.get_by_label('Backup passphrase',exact=True).fill(phrase)
    receiver.get_by_role('button',name='Restore campaign').click()
    expect(receiver.locator('.sub')).to_contain_text('Turn 1')
    expect(receiver.locator('.gm').last).to_contain_text('star-shaped fracture')
    receiver.get_by_role('button',name='Worlds',exact=True).click()
    expect(receiver.get_by_role('button',name='Continue Path of the Hollow Star (restored)',exact=True)).to_be_visible()
    receiver.reload()
    receiver.get_by_role('button',name='Continue Path of the Hollow Star (restored)',exact=True).click()
    expect(receiver.locator('.gm').last).to_contain_text('star-shaped fracture')
    user.reload()
    expect(user.locator('.sub')).to_contain_text('Turn 1')
    source.close()
    target.close()

with sync_playwright() as p:
    b=p.webkit.launch(**launch_options()) if BROWSER=='webkit' else p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None,**launch_options())
    try:
        test(b,p.devices['iPhone 13'] if BROWSER=='webkit' else {'viewport':{'width':1440,'height':900}})
        print(f'{BROWSER}: encrypted download, wrong-passphrase rejection, new-device restore and reload passed')
    finally:
        b.close()
