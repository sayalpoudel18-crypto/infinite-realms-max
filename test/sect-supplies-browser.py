"""The optional supply booth is usable from a phone and preserves independent saves."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,label):return g['p'].get_by_role('button',name=label,exact=True)
    def send(g,line=None,control=None):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if control is None:f.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        return got.value.json()
    for world in ['h','h-wood']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'errors':errors,'id':world}
        p.goto(base+'/?play='+world);expect(g['f']).to_be_enabled()
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']:d=send(g,line)
        # Obtain a genuine training injury. No fixture or browser state alteration.
        for _ in range(20):
            d=send(g,'Fight the training effigy')
            if d['state']['stats']['hp']<d['state']['stats']['hpMax']:break
        else:raise AssertionError('no sparring injury in 20 attempts')
        g['old']=d['state'];games.append(g)
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g in games:
        p,f=g['p'],g['f'];p.reload();expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
        d=send(g,'How much gold do I have?')
        for k in ['turn','stats','clues','inventory','progression','quests']:assert d['state'][k]==g['old'][k],k
        s=d['state'];assert d['director']['supplies']['quantity']==0
        btn(g,'Game menu').click();panel=p.locator('[data-panel="supplies"]');panel.locator('summary').click()
        expect(panel.get_by_text('Gold',exact=True).locator('..').locator('b')).to_have_text('50')
        expect(btn(g,'Use Willow Balm')).to_be_disabled()
        d=send(g,control=btn(g,'Buy Willow Balm'))
        assert d['state']['stats']['gold']==38 and d['state']['turn']==s['turn']+1
        if not panel.is_visible():btn(g,'Game menu').click()
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel.get_by_text('Willow Balm',exact=True).locator('..').locator('b')).to_have_text('1')
        d=send(g,control=btn(g,'Use Willow Balm'))
        assert d['state']['stats']['hp']==min(s['stats']['hp']+24,s['stats']['hpMax'])
        assert d['state']['stats']['gold']==38 and d['state']['turn']==s['turn']+2
        assert d['state']['progression']==s['progression'] and d['state']['clues']==s['clues']
        p.reload();expect(f).to_be_enabled();after=send(g,'Show my inventory')
        assert after['state']==d['state'] and after['director']['supplies']['quantity']==0
        assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['id']+': buy/use controls, HP cap, in-game balance and reload passed',flush=True)
