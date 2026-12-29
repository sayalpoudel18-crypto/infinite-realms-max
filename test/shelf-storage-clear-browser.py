"""A site-data clear or missed storage event must not advertise stale saves."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
engine=os.getenv('BROWSER','webkit')
with sync_playwright() as pw:
    launch={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' and os.getenv('CHROMIUM_PATH') else {}
    with getattr(pw,engine).launch(**launch) as browser:
        device=pw.devices['iPhone 13'] if engine=='webkit' else pw.devices['Pixel 7']
        for mode in ('clear-event','missed-event','active-draft'):
            ctx=browser.new_context(accept_downloads=True,**device)
            p=ctx.new_page();errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            if mode=='missed-event':p.add_init_script("addEventListener('storage',e=>e.stopImmediatePropagation(),true)")
            def btn(name):return p.get_by_role('button',name=name,exact=True)
            field=p.get_by_role('textbox',name='Your message')
            p.goto(base+'/?play=h');expect(field).to_be_enabled()
            btn('Investigate my spirit roots').click()
            expect(p.locator('.sub')).to_contain_text('Turn 1')
            key=p.evaluate("localStorage.getItem('irm-v1-key-h')")
            btn('Game menu').click()
            panel=p.locator('[data-panel="backup"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            secret='clear local test transfer phrase'
            p.get_by_label('New transfer passphrase').fill(secret)
            with p.expect_download() as got:btn('Download encrypted transfer file').click()
            file=Path(got.value.path()).read_bytes()
            btn('Close').click()
            if mode=='active-draft':
                field.fill('  Ask Lin about the lost clue\n without sending  ')
            else:
                btn('Worlds').click();btn('Your games').click()
                expect(btn('Continue Path of the Hollow Star')).to_be_visible()
                btn('Choose a spirit root').click()
                expect(btn('Continue: Mystery root')).to_be_visible()
            requests=[]
            p.on('request',lambda r:requests.append(r.post_data_json) if r.url.endswith('/api/campaign') or r.url.endswith('/api/story') else None)
            q=ctx.new_page();q.goto(base);q.evaluate('localStorage.clear()')
            if mode=='missed-event':
                # Equivalent to returning from Safari page cache after missing an event.
                p.evaluate("dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
            if mode=='active-draft':
                btn('Stats').click()
                expect(p.get_by_role('alert')).to_contain_text('save link changed')
                expect(p.get_by_role('textbox',name='Unsent text')).to_have_value('  Ask Lin about the lost clue\n without sending  ')
                assert not requests
                btn('Worlds').click()
            else:
                expect(btn('Continue Path of the Hollow Star')).to_have_count(0)
                expect(btn('Start: Mystery root')).to_be_visible()
                expect(p.locator('#world-list')).to_contain_text('haven’t started a story')
                assert not requests
            old=ctx.request.post(base+'/api/campaign',data={'world':'h','key':key,'resumeOnly':True})
            assert old.ok and old.json()['state']['turn']==1 # browser storage clear is not server deletion
            btn('Open transferred save').click()
            p.get_by_label('Encrypted save file').set_input_files({'name':'transfer.json','mimeType':'application/json','buffer':file})
            p.get_by_label('File passphrase').fill(secret)
            btn('Open playthrough').click()
            expect(p.locator('.sub')).to_contain_text('Turn 1')
            expect(p.locator('.story-title')).to_contain_text('(linked save)')
            assert requests and all(r['key']==key and r['resumeOnly'] for r in requests)
            assert not errors,errors
            ctx.close();print(engine+' '+mode+': shelf reconciles, old save intact, explicit transfer reopens it',flush=True)
