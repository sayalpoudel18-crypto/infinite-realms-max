"""A suspended iPhone tab cannot send or replay actions against a replaced save link."""
import os,secrets
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for mode in ['pending','new','blocked','late','late-blocked']:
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
            return ctx.request.post(base+'/api/campaign',data={'world':'h','key':key,'resumeOnly':True}).json()
        def replace():
            fresh=ctx.new_page();fresh.goto(base)
            fresh.evaluate("localStorage.removeItem('irm-v1-key-h')")
            fresh.goto(base+'/?play=h')
            expect(fresh.locator('.sub')).to_contain_text('Turn 0')
            key=fresh.evaluate("localStorage.getItem('irm-v1-key-h')")
            assert key!=original
            return key
        calls=[]
        stale.on('request',lambda r:calls.append(r.post_data_json) if r.url.endswith('/api/story') else None)
        field.fill('Cultivate')
        if mode=='pending':
            stale.route('**/api/story',lambda r:r.abort())
            btn(stale,'Send').click()
            expect(btn(stale,'Retry send')).to_be_enabled()
            stale.unroute('**/api/story')
            assert len(calls)==1 and read(original)['state']['turn']==0
            new=replace()
            btn(stale,'Retry send').click()
        elif mode=='new':
            new=replace()
            btn(stale,'Send').click()
        elif mode=='blocked':
            stale.evaluate('window.blockKeyRead=true')
            btn(stale,'Send').click()
            expect(stale.get_by_role('alert')).to_contain_text('couldn’t read your playthrough')
            expect(stale.get_by_role('textbox',name='Message awaiting confirmation')).to_have_value('Cultivate')
            assert calls==[] and read(original)['state']['turn']==0
            stale.evaluate('window.blockKeyRead=false')
            btn(stale,'Retry loading').click()
            expect(stale.locator('.sub')).to_contain_text('Turn 1')
            assert len(calls)==1 and calls[0]['key']==original
            expect(field).to_have_value('')
            ctx.close();print('blocked key read: exact pending action recovered once',flush=True);continue
        else:
            hold=[]
            stale.route('**/api/story',lambda r:hold.append(r))
            btn(stale,'Send').click()
            for _ in range(30):
                if hold:break
                stale.wait_for_timeout(50)
            assert len(hold)==1
            response=hold[0].fetch();assert response.ok
            assert read(original)['state']['turn']==1
            if mode=='late-blocked':stale.evaluate('window.blockKeyRead=true')
            else:new=replace()
            hold[0].fulfill(response=response)
            stale.unroute('**/api/story')
            if mode=='late-blocked':
                expect(stale.get_by_role('alert')).to_contain_text('couldn’t read your playthrough')
                expect(stale.get_by_role('textbox',name='Message awaiting confirmation')).to_have_value('Cultivate')
                assert len(calls)==1
                stale.evaluate('window.blockKeyRead=false')
                with stale.expect_response(lambda r:r.url.endswith('/api/story')) as got:
                    btn(stale,'Retry loading').click()
                assert got.value.json()['duplicate'] is True
                expect(stale.locator('.sub')).to_contain_text('Turn 1')
                assert len(calls)==2 and calls[0]==calls[1] and read(original)['state']['turn']==1
                expect(field).to_have_value('')
                ctx.close();print('late blocked key read: same receipt recovered without duplicated turn',flush=True);continue
        expect(stale.get_by_role('alert')).to_contain_text('save link changed')
        expect(stale.locator('.draft-recovery')).to_contain_text('It will not be sent again using the current link')
        expect(stale.get_by_role('textbox',name='Message awaiting confirmation')).to_have_value('Cultivate')
        assert len(calls)==(1 if mode in ('pending','late') else 0),calls
        assert read(original)['state']['turn']==(1 if mode=='late' else 0)
        assert read(new)['state']['turn']==0
        btn(stale,'Worlds').click()
        btn(stale,'Continue Path of the Hollow Star').click()
        expect(stale.locator('.sub')).to_contain_text('Turn 0')
        expect(field).to_have_value('')
        assert len(calls)==(1 if mode in ('pending','late') else 0)
        assert read(new)['state']['turn']==0
        ctx.close();print(mode+': stale action blocked, pending text available and current run untouched',flush=True)
print('iPhone WebKit stale sends, retries, late responses and blocked reads passed')
