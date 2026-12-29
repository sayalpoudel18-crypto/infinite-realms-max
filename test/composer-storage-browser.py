"""A quota-blocked mobile composer keeps live text and retry identity recoverable."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=20000)
with sync_playwright() as pw:
    engine=os.getenv('BROWSER','webkit')
    options={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' and os.getenv('CHROMIUM_PATH') else {}
    with getattr(pw,engine).launch(**options) as browser:
        config=dict(pw.devices['iPhone 13'] if engine=='webkit' else pw.devices['Pixel 7'])
        config.update(viewport={'width':320,'height':750},screen={'width':320,'height':750},accept_downloads=True)
        ctx=browser.new_context(**config)
        ctx.add_init_script("""(() => {
          window.refusedSets=[]; window.refusedRemoves=[];
          const set=Storage.prototype.setItem, remove=Storage.prototype.removeItem;
          Storage.prototype.setItem=function(k,v){
            if(this===sessionStorage&&window.refusedSets.some(prefix=>k.startsWith(prefix)))throw new DOMException('Quota full','QuotaExceededError');
            return set.call(this,k,v);
          };
          Storage.prototype.removeItem=function(k){
            if(this===sessionStorage&&window.refusedRemoves.some(prefix=>k.startsWith(prefix)))throw new DOMException('Blocked','SecurityError');
            return remove.call(this,k);
          };
        })()""")
        page=ctx.new_page();errors=[];requests=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:requests.append(r.post_data_json) if r.url.endswith('/api/story') else None)
        def btn(label):return page.get_by_role('button',name=label,exact=True)
        field=page.get_by_role('textbox',name='Your message')
        status=page.locator('#composer-storage-status')
        def flags(set_names=[],remove_names=[]):
            page.evaluate('args=>{window.refusedSets=args[0];window.refusedRemoves=args[1]}',[set_names,remove_names])
        def save_text():btn('Try saving text again').click()
        def stored(name):return page.evaluate('key=>JSON.parse(sessionStorage.getItem(key))',name)
        def download_text():
            with page.expect_download() as info:btn('Download text').click()
            assert info.value.suggested_filename=='infinite-realms-unsent-text.txt'
            return Path(info.value.path()).read_text()
        def send():
            with page.expect_response(lambda r:r.url.endswith('/api/story')) as info:btn('Send').click()
            assert info.value.ok
            expect(btn('Send')).to_be_enabled()
            return info.value.json()
        page.goto(base+'/?play=h');expect(field).to_be_enabled()
        expect(btn('Download text')).to_be_hidden()
        expect(status).to_have_text('')
        expect(status).to_have_attribute('role','status')
        field.fill('Old draft')
        flags(['irm-v1-draft-'])
        newer='  Show my stats  '
        field.fill(newer)
        expect(status).to_contain_text('Your latest draft could not be saved')
        expect(field).to_have_value(newer)
        assert stored('irm-v1-draft-h')['text']=='Old draft'
        assert newer in download_text() and requests==[]
        assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        flags();save_text();expect(status).to_have_text('')
        assert stored('irm-v1-draft-h')['text']==newer and requests==[]
        page.reload();expect(field).to_have_value(newer)
        flags(remove_names=['irm-v1-draft-'])
        data=send();expect(field).to_have_value('')
        expect(status).to_contain_text('older saved draft')
        assert data['state']['turn']==0 and stored('irm-v1-draft-h')['text']==newer
        flags();save_text();expect(status).to_have_text('')
        assert stored('irm-v1-draft-h') is None
        # Lost response with both the new draft and pending receipt blocked.
        flags(['irm-v1-pending-','irm-v1-draft-'])
        held=[]
        page.route('**/api/story',lambda route:held.append(route))
        field.fill('Cultivate');btn('Send').click()
        expect(status).to_contain_text('Retry information could not be saved')
        expect(field).to_have_value('')
        next_draft='Next: investigate the prism'
        field.fill(next_draft)
        expect(status).to_contain_text('latest draft could not be saved')
        assert len(held)==1
        original=held[0].request.post_data_json
        text=download_text()
        assert next_draft in text and 'Message awaiting confirmation (may already be saved):\nCultivate' in text
        committed=held[0].fetch()
        assert committed.ok and committed.json()['state']['turn']==1
        held[0].abort()
        expect(btn('Retry send')).to_be_enabled()
        flags();save_text();expect(status).to_have_text('')
        assert stored('irm-v1-pending-h')==original and stored('irm-v1-draft-h')['text']==next_draft
        page.unroute('**/api/story')
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as info:page.reload()
        assert info.value.json()['duplicate'] and info.value.json()['state']['turn']==1
        expect(field).to_have_value(next_draft);expect(btn('Send')).to_be_enabled()
        assert requests[-1]==original
        # Receipt removal can also fail. An explicit local cleanup never transmits.
        flags(remove_names=['irm-v1-pending-'])
        field.fill('Show my stats');data=send()
        expect(field).to_have_value('')
        expect(status).to_contain_text('older retry record')
        assert data['state']['turn']==1 and stored('irm-v1-pending-h')['message']=='Show my stats'
        count=len(requests)
        flags();save_text();expect(status).to_have_text('')
        assert stored('irm-v1-pending-h') is None and len(requests)==count
        page.reload();expect(field).to_have_value('');expect(btn('Send')).to_be_enabled()
        assert len(requests)==count and not errors,errors
        ctx.close()
        print(engine+': failed draft/receipt writes and removals, local download, retry and exact-once replay passed')
