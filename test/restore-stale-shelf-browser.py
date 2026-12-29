"""Restore the exact encrypted identity even if Safari missed storage events."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
phrase='restore-stale-shelf-test'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(page,name):return page.get_by_role('button',name=name,exact=True)
    def backup(p):
        btn(p,'Game menu').click()
        panel=p.locator('[data-panel="backup"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        p.get_by_label('New transfer passphrase').fill(phrase)
        with p.expect_download() as got:btn(p,'Download encrypted transfer file').click()
        data=Path(got.value.path()).read_bytes()
        btn(p,'Close').click()
        return data
    def restore(p,data):
        btn(p,'Open transferred save').click()
        p.get_by_label('Encrypted save file').set_input_files({'name':'infinite-realms-save.json','mimeType':'application/json','buffer':data})
        p.get_by_label('File passphrase').fill(phrase)
        btn(p,'Open playthrough').click()
    def send(p,text):
        field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        field.fill(text)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn(p,'Send').click()
        assert got.value.ok;expect(field).to_have_value('')
        return got.value.json()
    def shelf(p):return p.evaluate("JSON.parse(localStorage.getItem('irm-v1-extra-runs')||'[]')")
    modes=['old-transfer','current-transfer','current-transfer-events','custom-transfer','late-transfer']
    for mode in ([os.environ['TRANSFER_TEST_MODE']] if os.getenv('TRANSFER_TEST_MODE') else modes):
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
        a=ctx.new_page()
        if mode!='current-transfer-events':a.add_init_script("addEventListener('storage',e=>e.stopImmediatePropagation(),true)")
        a.goto(base+'/?play=h')
        field=a.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        send(a,'Inspect the pillar');old=a.evaluate("localStorage.getItem('irm-v1-key-h')")
        old_file=backup(a);field.fill('Original unsent text')
        btn(a,'Worlds').click()
        b=ctx.new_page();b.goto(base)
        if mode=='custom-transfer':
            btn(b,'New game').click()
            b.locator('#create-adventure select[name=genre]').select_option('Isekai')
            b.get_by_label('Setting',exact=True).fill('Other Tab Guild')
            b.get_by_label('Hero',exact=True).fill('Arin')
            btn(b,'Create adventure').click()
            expect(b.get_by_role('textbox',name='Your message')).to_be_enabled()
            custom_file=backup(b)
            assert shelf(a)==[]
            restore(a,custom_file)
            expect(a.locator('.story-title')).to_contain_text('Other Tab Guild')
            assert '(linked save)' not in a.locator('.story-title').inner_text()
            assert shelf(a)==[]
            ctx.close();print(mode+': current custom card used once',flush=True);continue
        # Model a lost browser link, not a server deletion. A reopened device
        # card can point at a new key while the old transfer remains valid.
        b.evaluate("localStorage.removeItem('irm-v1-key-h')")
        b.goto(base+'/?play=h')
        expect(b.locator('.sub')).to_contain_text('Turn 0')
        new=b.evaluate("localStorage.getItem('irm-v1-key-h')");assert new!=old
        # Distinguish original and replacement by server progression and note.
        send(b,'Cultivate');send(b,'Cultivate')
        new_file=backup(b)
        before=shelf(a)
        assert before==[]
        if mode=='late-transfer':
            a.reload()
            held=[];calls=[]
            def hold(route):
                calls.append(route.request.post_data_json)
                if len(calls)==1:route.continue_()
                else:held.append(route)
            a.route('**/api/campaign',hold)
            restore(a,new_file)
            for _ in range(100):
                if held:break
                a.wait_for_timeout(50)
            assert len(held)==1 and all(c['key']==new for c in calls)
            c=ctx.new_page();c.goto(base)
            c.evaluate("localStorage.removeItem('irm-v1-key-h')")
            c.goto(base+'/?play=h');expect(c.locator('.sub')).to_contain_text('Turn 0')
            newest=c.evaluate("localStorage.getItem('irm-v1-key-h')");assert newest not in [old,new]
            response=held[0].fetch();assert response.ok
            held[0].fulfill(response=response);a.unroute('**/api/campaign',hold)
            expect(a.get_by_role('alert')).to_contain_text('save link changed')
            assert len(calls)==2 and shelf(a)==[]
            btn(a,'Open current playthrough').click();expect(a.locator('.sub')).to_contain_text('Turn 0')
            expect(field).to_have_value('')
            assert a.evaluate("localStorage.getItem('irm-v1-key-h')")==newest
        elif mode=='old-transfer':
            restore(a,old_file)
            expect(a.locator('.sub')).to_contain_text('Turn 1',timeout=8000)
            expect(a.locator('.story-title')).to_contain_text('(linked save)')
            cards=shelf(a);assert len(cards)==1
            assert a.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",cards[0]['id'])==old
            assert a.evaluate("localStorage.getItem('irm-v1-key-h')")==new
            expect(b.locator('.sub')).to_contain_text('Turn 2')
            assert a.evaluate("JSON.parse(sessionStorage.getItem('irm-v1-draft-h')).text")=='Original unsent text'
            btn(a,'Worlds').click();restore(a,old_file)
            expect(a.locator('.sub')).to_contain_text('Turn 1')
            assert shelf(a)==cards
        else:
            restore(a,new_file)
            expect(a.get_by_role('alert')).to_contain_text('save link changed',timeout=8000)
            expect(a.get_by_role('textbox',name='Unsent text')).to_have_value('Original unsent text')
            assert shelf(a)==[]
            btn(a,'Open current playthrough').click()
            expect(a.locator('.sub')).to_contain_text('Turn 2')
            expect(field).to_have_value('')
            assert a.evaluate("localStorage.getItem('irm-v1-key-h')")==new
            expect(a.locator('#older-text-notice')).to_contain_text('Recovered text')
            btn(a,'Game menu').click();panel=a.locator('[data-panel="recovered"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            expect(panel.get_by_role('textbox',name='Older unsent draft',exact=True)).to_have_value('Original unsent text')
            btn(a,'Close').click()
        # Neither action alters the server save at the other key.
        for k,turn in [(old,1),(new,2)]:
            result=ctx.request.post(base+'/api/campaign',data={'world':'h','key':k,'resumeOnly':True})
            assert result.ok and result.json()['state']['turn']==turn
        ctx.close();print(mode+': correct identity with no duplicate or lost unsent text',flush=True)
