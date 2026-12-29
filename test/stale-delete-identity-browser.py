"""A stale delete form must not erase an earlier playthrough or a replacement."""
import os,secrets
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for mode in ['stale','blocked','conflict','refresh','late']:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        stale=ctx.new_page()
        stale.add_init_script("""(() => {
          window.blockKeyRead=false;
          addEventListener('storage',e=>e.stopImmediatePropagation(),true);
          const get=Storage.prototype.getItem;
          Storage.prototype.getItem=function(k){
            if(window.blockKeyRead&&k.startsWith('irm-v1-key-'))throw new DOMException('Blocked','SecurityError');
            return get.call(this,k);
          };
        })()""")
        stale.goto(base+'/?play=h')
        btn=lambda p,name:p.get_by_role('button',name=name,exact=True)
        field=stale.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        original=stale.evaluate("localStorage.getItem('irm-v1-key-h')")
        def read(key):
            return ctx.request.post(base+'/api/campaign',data={'world':'h','key':key,'resumeOnly':True})
        def panel(p,name):
            menu=btn(p,'Game menu')
            if menu.get_attribute('aria-expanded')=='false':menu.click()
            sec=p.locator('[data-panel="'+name+'"]')
            if sec.get_attribute('open') is None:sec.locator('summary').click()
        def replace():
            fresh=ctx.new_page();fresh.goto(base)
            fresh.evaluate("localStorage.removeItem('irm-v1-key-h')")
            fresh.goto(base+'/?play=h')
            expect(fresh.locator('.sub')).to_contain_text('Turn 0')
            key=fresh.evaluate("localStorage.getItem('irm-v1-key-h')")
            assert key!=original
            panel(fresh,'notes');fresh.locator('#my-notes').fill('Replacement note')
            fresh.wait_for_function("localStorage.getItem('irm-v1-notes-h')==='Replacement note'")
            return key
        def delete_click():
            stale.get_by_label('Type DELETE to confirm').fill('DELETE')
            btn(stale,'Delete playthrough').click()
        calls=[]
        stale.on('request',lambda r:calls.append(r.post_data_json) if r.url.endswith('/api/campaign') and r.method=='DELETE' else None)
        field.fill('Keep the older draft')
        panel(stale,'notes');stale.locator('#my-notes').fill('Original note')
        stale.wait_for_function("localStorage.getItem('irm-v1-notes-h')==='Original note'")
        panel(stale,'delete')
        if mode=='stale':
            new=replace();delete_click()
        elif mode=='blocked':
            stale.evaluate('window.blockKeyRead=true');delete_click()
            expect(stale.get_by_role('alert')).to_contain_text('Nothing was deleted')
            expect(stale.get_by_role('textbox',name='Unsent text')).to_have_value('Keep the older draft')
            assert calls==[] and read(original).ok
            stale.evaluate('window.blockKeyRead=false')
            btn(stale,'Retry loading').click();expect(field).to_have_value('Keep the older draft')
            panel(stale,'delete')
            expect(stale.get_by_label('Type DELETE to confirm')).to_have_value('')
            delete_click()
            expect(stale.locator('#storage-status')).to_contain_text('Playthrough deleted')
            assert len(calls)==1 and read(original).status==410
            ctx.close();print('blocked read: no deletion, fresh explicit confirmation required',flush=True);continue
        else:
            if mode in ('conflict','refresh'):
                d=read(original).json()
                response=ctx.request.post(base+'/api/story',data={'world':'h','key':original,'revision':d['revision'],'requestId':secrets.token_hex(16),'message':'Cultivate'})
                assert response.ok
            hold=[]
            stale.route('**/api/campaign',lambda r:hold.append(r) if r.request.method==('POST' if mode=='refresh' else 'DELETE') else r.continue_())
            delete_click()
            for _ in range(30):
                if hold:break
                stale.wait_for_timeout(50)
            assert len(hold)==1
            response=hold[0].fetch()
            assert response.status==(409 if mode=='conflict' else 200)
            new=replace()
            hold[0].fulfill(response=response)
            stale.unroute('**/api/campaign')
            if mode=='late':
                expect(stale.locator('#storage-status')).to_contain_text('Earlier playthrough deleted')
                assert read(original).status==410
                assert stale.evaluate("localStorage.getItem('irm-v1-key-h')")==new
                assert stale.evaluate("localStorage.getItem('irm-v1-notes-h')")=='Replacement note'
                assert read(new).json()['state']['turn']==0
                ctx.close();print('late success: earlier deletion confirmed, replacement kept',flush=True);continue
        expect(stale.get_by_role('alert')).to_contain_text('Nothing was deleted')
        expect(stale.get_by_role('alert')).to_contain_text('save link changed')
        expect(stale.get_by_role('textbox',name='Unsent text')).to_have_value('Keep the older draft')
        expect(stale.get_by_role('textbox',name='Private note')).to_have_value('Original note')
        assert len(calls)==(1 if mode in ('conflict','refresh') else 0)
        assert read(original).json()['state']['turn']==(1 if mode in ('conflict','refresh') else 0)
        assert read(new).json()['state']['turn']==0
        assert stale.evaluate("localStorage.getItem('irm-v1-notes-h')")=='Replacement note'
        btn(stale,'Worlds').click();btn(stale,'Continue Path of the Hollow Star').click()
        expect(stale.locator('.sub')).to_contain_text('Turn 0')
        expect(field).to_have_value('')
        panel(stale,'notes');expect(stale.locator('#my-notes')).to_have_value('Replacement note')
        ctx.close();print(mode+': no deletion, old drafts copyable and current save untouched',flush=True)
print('iPhone WebKit: stale, blocked, conflict, late refresh and late-delete identity safeguards passed')
