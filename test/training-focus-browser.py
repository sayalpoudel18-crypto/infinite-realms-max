"""One-roll preparation: genuine old save, independent new guest, iPhone WebKit."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
old_focus=os.getenv('OLD_FOCUS')=='1'
expect.set_options(timeout=20000)
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,n):return g['p'].get_by_role('button',name=n,exact=True)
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
        return {'ctx':ctx,'p':p,'f':f,'errors':errors,'world':world,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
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
    dual=open_game('h-dual')
    old=send(dual,'Use Stillwater Veil')['state']
    if old_focus:
        old=send(dual,'Practice measured steps')['state'];assert old['trainingFocus'] and not old.get('trainingFocusSource')
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if dual['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    earth=open_game('h-earth');earth_old=send(earth,'Use Stonepress Form')['state']
    for g,before in [(dual,old),(earth,earth_old)]:
        resume(g);d=send(g,'Is my focus ready?')
        for field in ['stats','turn','clues','trainingShield','progression','inventory','memory']:
            assert d['state'].get(field)==before.get(field),field
        if g['world']=='h-dual' and old_focus:
            assert 'original source was not recorded' in d['narration']
            assert d['state']['cultivation']['effigy']['focus']['remainingRolls']==1
            assert d['state']['cultivation']['effigy']['focus']['source'] is None
            panel=menu(g);expect(panel.locator('#focus-info')).to_contain_text('Original source not recorded')
            expect(panel.locator('#ordinary-sparring-info')).to_contain_text('60%')
            close(g);d=send(g,'Spar');assert d['check']['dc']==9 and not d['state'].get('trainingFocusSource')
            if not d['state'].get('trainingShield'):d=send(g,'Use Stillwater Veil')
        else:assert 'No sparring focus prepared' in d['narration']
        panel=menu(g);expect(panel.locator('#ordinary-sparring-info')).to_contain_text('45%')
        expect(panel.locator('#focus-info')).to_contain_text('2 energy')
        assert g['p'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        before=d['state'];d=send(g,control=btn(g,'Practice measured steps'))
        ready=d['state'];assert ready['trainingFocus'] and ready['trainingShield'] and ready['trainingFocusSource']=='Measured steps'
        assert ready['stats']['energy']==before['stats']['energy']-2
        assert ready['stats']['xp']==before['stats']['xp'];assert ready['turn']==before['turn']+1
        close(g);resume(g)
        assert send(g,'Practice measured steps')['state']==ready
        assert send(g,'Spar?')['state']==ready
        panel=menu(g);expect(panel.locator('#focus-info')).to_contain_text('Source: Measured steps')
        expect(btn(g,'Practice measured steps')).to_be_disabled()
        expect(panel.locator('#ordinary-sparring-info')).to_contain_text('60%')
        expect(panel.locator('#qi-sparring-info')).to_contain_text('80%')
        d=send(g,control=btn(g,'Spar with the training effigy'));result=d['state']
        assert d['check']['dc']==9 and 'prepared focus is used' in d['narration']
        assert not result.get('trainingFocus') and not result.get('trainingFocusSource') and result['stats']['hp']==ready['stats']['hp']
        assert result['trainingShield']==(d['check']['total']>=9)
        close(g);resume(g)
        assert send(g,'Is my focus ready?')['state']==result
        panel=menu(g);expect(panel.locator('#ordinary-sparring-info')).to_contain_text('45%')
        expect(panel.locator('#qi-sparring-info')).to_contain_text('65%')
        expect(btn(g,'Practice measured steps')).to_be_enabled()
        assert not g['errors'],g['errors']
        close(g);g['ctx'].close()
        print(g['world'], 'focus, shield, costs, reload and menu odds passed',flush=True)

    metal=open_game('h-metal');d=send(metal,'Which technique is best for sparring focus?')
    assert 'Silver Thread' in d['narration'] and '10 Qi and 3 energy' in d['narration']
    before=d['state'];resume(metal);d=send(metal,'How much does it cost?')
    assert '10 Qi, 3 energy' in d['narration'] and d['state']==before
    panel=menu(metal);d=send(metal,control=btn(metal,'Use Silver Thread'))
    ready=d['state'];assert ready['trainingFocusSource']=='Silver Thread'
    close(metal);resume(metal);d=send(metal,'What prepared my focus?')
    assert 'Silver Thread' in d['narration'] and '1 roll remaining' in d['narration'] and d['state']==ready
    panel=menu(metal);expect(panel.locator('#focus-info')).to_contain_text('Source: Silver Thread')
    d=send(metal,control=btn(metal,'Use Silver Thread'));assert d['state']['trainingFocusSource']=='Silver Thread'
    close(metal);resume(metal);d=send(metal,'Spar');assert d['check']['dc']==9 and not d['state'].get('trainingFocusSource')
    panel=menu(metal);expect(panel.locator('#ordinary-sparring-info')).to_contain_text('45%')
    close(metal);assert not metal['errors'];metal['ctx'].close()
    print('Metal source, cost follow-up after reload, recast and consumption passed',flush=True)
