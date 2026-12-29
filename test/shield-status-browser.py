"""Shield source, exact remaining protection and early Wen dialogue on iPhone WebKit."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
expect.set_options(timeout=20000)
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,label):return g['p'].get_by_role('button',name=label,exact=True)
    def send(g,line=None,control=None):
        f,p=g['f'],g['p'];expect(f).to_be_enabled()
        if control is None:f.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        return got.value.json()
    def open_game(world):
        device=dict(pw.devices['iPhone 13'])
        if world=='h-earth':device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'world':world,'tech':'Stillwater Veil' if world=='h-dual' else 'Stonepress Form'}
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        return g
    def menu(g):
        p=g['p']
        if p.locator('#game-menu').get_attribute('aria-expanded')=='false':btn(g,'Game menu').click()
        panel=p.locator('[data-panel="cultivation"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        return panel
    def close(g):
        if g['p'].locator('#game-menu').get_attribute('aria-expanded')=='true':btn(g,'Close').click()
    def resume(g):
        g['p'].reload();expect(g['f']).to_be_enabled()
        assert g['p'].evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
    dual=open_game('h-dual');dual['old']=send(dual,'Use Stillwater Veil')['state']
    if upgrade:
        print('BEFORE_READY: v0.9.31 dual with active shield',flush=True)
        for i in range(160):
            try:
                if dual['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    earth=open_game('h-earth')
    d=send(earth,'Which technique is best for defense?')
    assert 'Stonepress Form' in d['narration'] and not d['resolved']
    resume(earth);d=send(earth,'How much does it cost?')
    assert '8 Qi' in d['narration'] and '3 energy' in d['narration']
    earth['old']=send(earth,'Use Stonepress Form')['state']
    d=send(earth,'Use Stonepress Form');assert 'keep your existing shield ready' in d['narration']
    assert d['state']['trainingShieldSource']=='Stonepress Form' and d['state']['cultivation']['shieldInfo']['remainingMisses']==1
    earth['old']=d['state']
    for g in [dual,earth]:
        # Old boolean-only saves remain protected without inventing a technique.
        expected=None if upgrade and g['world']=='h-dual' else g['tech']
        resume(g);d=send(g,'How many hits can my shield block?')
        s=d['state'];info=s['cultivation']['shieldInfo']
        assert info=={'ready':True,'source':expected,'remainingMisses':1},info
        assert '1 missed strike' in d['narration'] and 'do not stack' in d['narration']
        for k in ['turn','stats','rootPath','clues','progression','trainingShield']:assert s.get(k)==g['old'].get(k),k
        panel=menu(g);status=panel.locator('#shield-status')
        expect(status).to_contain_text('1 missed strike')
        expect(status).to_contain_text(expected or 'Original technique not recorded')
        # Check actual receipts until a miss uses the shield. Never fabricate a die result.
        for i in range(18):
            before=s
            panel=menu(g)  # action taps close the mobile menu to show the response
            d=send(g,control=panel.get_by_role('button',name='Spar with the training effigy',exact=True))
            s=d['state'];assert s['stats']['hp']==before['stats']['hp']
            if d['check']['total']>=12:
                assert s['cultivation']['shieldInfo']==info
            else:
                assert s['cultivation']['shieldInfo']=={'ready':False,'source':None,'remainingMisses':0}
                assert 'shield catches' in d['narration'] and 'trainingShieldSource' not in s
                break
        else:
            # The deterministic Node test covers forced misses even if this guest rolls only hits.
            print(g['world']+': all browser rolls hit; deterministic miss coverage in HTTP/unit suite',flush=True)
        close(g);resume(g)
        d=send(g,'Is my shield active?');assert d['state']==s
        if not s['trainingShield']:
            assert 'No training shield is active' in d['narration']
            if s['stats']['energy']<3:send(g,'Rest')
            d=send(g,'Use '+g['tech']);assert d['state']['cultivation']['shieldInfo']['source']==g['tech']
        if g['world']=='h-earth':
            send(g,'Go to Sect Archive');d=send(g,'Ask Wen what grade my spirit root is')
            assert 'finished the examination' in d['narration'] and not d['state']['clues']
            resume(g);d=send(g,'Ask Wen what can I do with my root?')
            assert 'finished the examination' in d['narration'] and not d['state']['clues']
            send(g,'Go to Testing Plaza');d=send(g,'Ask Wen what grade my spirit root is')
            assert 'Wen Ruo is at the Sect Archive' in d['narration']
        assert g['p'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['world']+': shield source, no stacking, miss/roll receipt, reload and local guidance passed',flush=True)
