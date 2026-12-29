"""Transfer download failures keep the passphrase for an explicit safe retry."""
import os
import json
from pathlib import Path
from playwright.sync_api import expect,sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
engine=os.getenv('BROWSER','webkit')
with sync_playwright() as pw:
    launch={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' and os.getenv('CHROMIUM_PATH') else {}
    with getattr(pw,engine).launch(**launch) as browser:
        device=pw.devices['iPhone 13'] if engine=='webkit' else pw.devices['Pixel 7']
        for fault in ('url','click'):
            source=browser.new_context(accept_downloads=True,**device)
            p=source.new_page()
            p.goto(base+'/?play=h')
            def btn(page,name):return page.get_by_role('button',name=name,exact=True)
            expect(p.locator('.sub')).to_contain_text('Turn 0')
            btn(p,'Investigate my spirit roots').click()
            expect(p.locator('.sub')).to_contain_text('Turn 1')
            key=p.evaluate("localStorage.getItem('irm-v1-key-h')")
            btn(p,'Game menu').click()
            p.locator('[data-panel="backup"] summary').click()
            phrase=p.get_by_label('New transfer passphrase')
            button=btn(p,'Download encrypted transfer file')
            status=p.locator('#backup-status')
            secret='private local transfer phrase'
            p.evaluate("""fault => {
              window.irCreate=URL.createObjectURL;
              window.irRevoke=URL.revokeObjectURL;
              window.irClick=HTMLAnchorElement.prototype.click;
              window.irUrls=[]; window.irRevoked=[];
              URL.createObjectURL=function(blob){
                if(fault==='url')throw new Error('Test download unavailable');
                const url=window.irCreate.call(URL,blob);window.irUrls.push(url);return url;
              };
              URL.revokeObjectURL=function(url){window.irRevoked.push(url);return window.irRevoke.call(URL,url)};
              HTMLAnchorElement.prototype.click=function(){
                if(fault==='click' && this.download==='infinite-realms-save.json')throw new Error('Test download unavailable');
                return window.irClick.call(this);
              };
            }""",fault)
            downloads=[]
            p.on('download',lambda event:downloads.append(event))
            phrase.fill(secret)
            button.click()
            expect(button).to_be_enabled()
            expect(phrase).to_have_value(secret)
            expect(status).to_contain_text('could not start the download')
            assert not downloads
            assert p.evaluate("localStorage.getItem('irm-v1-key-h')")==key
            expect(p.locator('.sub')).to_contain_text('Turn 1')
            assert p.locator('a[download="infinite-realms-save.json"]').count()==0
            if fault=='click':
                for _ in range(50):
                    if p.evaluate("irUrls.length===1 && irRevoked.includes(irUrls[0])"):break
                    p.wait_for_timeout(100)
                else:raise AssertionError('Failed download did not release its object URL')
            p.evaluate("""() => {URL.createObjectURL=irCreate; URL.revokeObjectURL=irRevoke; HTMLAnchorElement.prototype.click=irClick}""")
            with p.expect_download() as got:button.click()
            file=Path(got.value.path()).read_bytes()
            doc=json.loads(file)
            assert doc['version']==1 and 'key' not in doc and key.encode() not in file and secret.encode() not in file
            expect(phrase).to_have_value('')
            expect(status).to_contain_text('Download requested')
            target=browser.new_context(**device)
            q=target.new_page()
            q.goto(base)
            btn(q,'Open transferred save').click()
            q.get_by_label('Encrypted save file').set_input_files({'name':'transfer.json','mimeType':'application/json','buffer':file})
            q.get_by_label('File passphrase').fill(secret)
            btn(q,'Open playthrough').click()
            expect(q.locator('.sub')).to_contain_text('Turn 1')
            expect(q.locator('.gm').last).to_contain_text('star-shaped fracture')
            assert q.evaluate("JSON.parse(localStorage.getItem('irm-v1-extra-runs')).length")==1
            recovered_key=q.evaluate("localStorage.getItem('irm-v1-key-'+JSON.parse(localStorage.getItem('irm-v1-extra-runs'))[0].id)")
            assert recovered_key==key
            target.close();source.close()
            print(engine+' '+fault+': failure preserves phrase; successful retry and guest restore exact same save',flush=True)
