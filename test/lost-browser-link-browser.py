"""Transfer files reopen the original story after browser-local data loss."""
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
engine=os.getenv('BROWSER','webkit')
secret='synthetic browser recovery test'
with sync_playwright() as pw:
    launch={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' and os.getenv('CHROMIUM_PATH') else {}
    with getattr(pw,engine).launch(**launch) as browser:
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
        p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        def btn(name):return p.get_by_role('button',name=name,exact=True)
        def panel(name):
            btn('Game menu').click()
            x=p.locator('[data-panel="'+name+'"]')
            if x.get_attribute('open') is None:x.locator('summary').click()
            return x
        def send(line):
            field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled();field.fill(line)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn('Send').click()
            assert got.value.ok;expect(field).to_have_value('')
            return got.value.json()
        p.goto(base+'/?play=h');expect(p.locator('.sub')).to_contain_text('Turn 0')
        d=send('Investigate my spirit roots')
        key=p.evaluate("localStorage.getItem('irm-v1-key-h')")
        notes=panel('notes')
        notes.locator('#my-notes').fill('Synthetic private note')
        p.wait_for_function("localStorage.getItem('irm-v1-notes-h')==='Synthetic private note'")
        btn('Close').click()
        backup=panel('backup')
        expect(backup).to_contain_text('Clearing browser data')
        expect(backup).to_contain_text('private notes are not included')
        p.get_by_label('New transfer passphrase').fill(secret)
        with p.expect_download() as download:btn('Download encrypted transfer file').click()
        data=Path(download.value.path()).read_bytes()
        assert b'Synthetic private note' not in data and key.encode() not in data
        btn('Close').click();btn('Worlds').click()
        p.evaluate('localStorage.clear();sessionStorage.clear()') # disposable localhost only
        p.goto(base)
        expect(btn('Play Path of the Hollow Star')).to_be_visible()
        btn('Open transferred save').click()
        expect(p.locator('#restore-campaign')).to_contain_text('even if this browser lost its save link')
        p.get_by_label('Encrypted save file').set_input_files({'name':'transfer.json','mimeType':'application/json','buffer':data})
        p.get_by_label('File passphrase').fill(secret);btn('Open playthrough').click()
        expect(p.locator('.sub')).to_contain_text('Turn 1')
        cards=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-extra-runs')||'[]')")
        assert len(cards)==1
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",cards[0]['id'])==key
        assert p.evaluate("localStorage.getItem('irm-v1-key-h')") is None
        got=send('Show me my stats')
        assert got['state']==d['state'] and not got['resolved']
        notes=panel('notes');expect(notes.locator('#my-notes')).to_have_value('')
        btn('Close').click()
        got=send('Investigate my spirit roots')
        assert got['state']['turn']==2 and 'folio seven' in got['narration']
        p.reload();expect(p.locator('.sub')).to_contain_text('Turn 2')
        assert not errors,errors
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        ctx.close()
        print(engine+': lost browser links/notes, encrypted file reopened exact online story; turn 2 persisted',flush=True)
