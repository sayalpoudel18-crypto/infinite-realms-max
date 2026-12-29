"""Preserve only this tab's unsent text if a different device deletes the run."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,label):return g['p'].get_by_role('button',name=label,exact=True)
    def field(g):return g['p'].get_by_role('textbox',name='Your message')
    def create(mode,legacy=False):
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.add_init_script("""(() => {
            window.blockRecovery=false;
            const set=Storage.prototype.setItem;
            Storage.prototype.setItem=function(k,v){
                if(window.blockRecovery && k.startsWith('irm-v1-recovered-text-'))throw new DOMException('Quota','QuotaExceededError');
                return set.call(this,k,v);
            };
        })()""")
        p.goto(base+'/?play=h');g={'ctx':ctx,'p':p,'errors':errors,'calls':[]}
        expect(field(g)).to_be_enabled()
        g['key']=p.evaluate("localStorage.getItem('irm-v1-key-h')")
        p.on('request',lambda r:g['calls'].append(r.post_data_json) if r.url.endswith('/api/story') else None)
        g['draft']='\n\nAsk Lin about the roots\n and the archive  '+mode
        if legacy:
            # .31 never saved ordinary unsent drafts to sessionStorage.
            # Establish actual saved server progress on .31 instead.
            field(g).fill('Cultivate');btn(g,'Send').click()
            expect(p.locator('.sub')).to_contain_text('Turn 1')
            expect(field(g)).to_have_value('')
        else:field(g).fill(g['draft'])
        return g
    def delete_elsewhere(g):
        other=browser.new_context()
        data=other.request.post(base+'/api/campaign',data={'world':'h','key':g['key'],'resumeOnly':True}).json()
        r=other.request.delete(base+'/api/campaign',data={'world':'h','key':g['key'],'revision':data['revision'],'confirmation':'DELETE'})
        assert r.ok,r.text();other.close()
    def recovery(g,extra=False):
        p=g['p'];expect(p.get_by_role('alert').first).to_contain_text('deleted')
        expect(p.get_by_label('Older unsent draft',exact=True)).to_have_value(g['draft'])
        if extra:expect(p.get_by_label('Earlier message awaiting confirmation',exact=True)).to_have_value('Cultivate')
        expect(p.get_by_role('button',name='Retry send',exact=True)).to_have_count(0)
    games=[(create(mode,legacy=upgrade),mode) for mode in (['reload','pending','blocked'])]
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,mode in games:
        p=g['p']
        if upgrade:
            p.reload();expect(field(g)).to_be_enabled()
            expect(p.locator('.sub')).to_contain_text('Turn 1')
            assert p.evaluate("localStorage.getItem('irm-v1-key-h')")==g['key']
            field(g).fill(g['draft'])
        p.reload();expect(field(g)).to_have_value(g['draft'])
        expect(field(g)).to_be_enabled()
        if mode=='pending':
            # Hold first send before the server receives it, type the next draft,
            # delete via independent session, then let the server reject it.
            held=[];p.route('**/api/story',lambda route:held.append(route))
            field(g).fill('Cultivate');btn(g,'Send').click()
            expect(p.locator('.pending-preview')).to_contain_text('Cultivate')
            field(g).fill(g['draft']);assert len(held)==1
            delete_elsewhere(g)
            r=held[0].fetch();assert r.status==410
            held[0].fulfill(response=r);p.unroute('**/api/story')
            recovery(g,True)
        elif mode=='blocked':
            p.evaluate('window.blockRecovery=true')
            delete_elsewhere(g)
            # A tapped quick action finds the tombstone without consuming the draft.
            btn(g,'Stats').click()
            recovery(g)
            expect(p.get_by_text('This browser could not keep the recovered text after reload.',exact=False)).to_be_visible()
            assert p.evaluate("JSON.parse(sessionStorage.getItem('irm-v1-draft-h')).text")==g['draft']
            # On reload storage works again: the original record was never erased.
            p.reload();recovery(g)
        else:
            delete_elsewhere(g);p.reload();recovery(g)
        p.reload();recovery(g,mode=='pending')
        count=len(g['calls'])
        btn(g,'Start a fresh playthrough').click()
        expect(field(g)).to_be_enabled();expect(field(g)).to_have_value('')
        expect(p.locator('.sub')).to_contain_text('Turn 0')
        assert p.evaluate("localStorage.getItem('irm-v1-key-h')")!=g['key']
        assert len(g['calls'])==count
        btn(g,'Game menu').click();p.locator('[data-panel="recovered"] summary').click()
        expect(p.get_by_label('Older unsent draft',exact=True)).to_have_value(g['draft'])
        # Explicitly discard archived text only; new save stays intact.
        btn(g,'Discard recovered text').click();btn(g,'Confirm discard recovered text').click()
        expect(p.locator('[data-panel="recovered"]')).to_have_count(0)
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(mode+': exact multiline draft recovered, deleted save not replayed, new save empty',flush=True)
    # A deliberate deletion on this device still clears its own unsent draft.
    g=create('explicit');p=g['p'];btn(g,'Game menu').click()
    p.locator('[data-panel="delete"] summary').click();p.get_by_label('Type DELETE to confirm').fill('DELETE')
    btn(g,'Delete playthrough').click();expect(p.locator('#storage-status')).to_contain_text('Playthrough deleted')
    assert p.evaluate("sessionStorage.getItem('irm-v1-draft-h')") is None
    assert p.evaluate("sessionStorage.getItem('irm-v1-recovered-text-h')") is None
    print('explicit delete: local draft cleared as requested',flush=True)
