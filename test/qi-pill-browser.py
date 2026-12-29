"""Pill purchase, resource caps, inventory, mobile controls, and legacy .31 saves."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,n):return g['p'].get_by_role('button',name=n,exact=True)
    def send(g,line=None,control=None):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if control is None:f.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=got.value.json();return g['d']
    def supplies(g):
        panel=g['p'].locator('[data-panel="supplies"]')
        if not panel.is_visible():btn(g,'Game menu').click()
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        return panel
    for i,world in enumerate(['h-fire','h-dual']):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'world':world,'errors':errors,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']:send(g,line)
        if g['d']['state']['stats']['qi']==g['d']['state']['stats']['qiMax']:send(g,'Use Ember Thread')
        g['old']=g['d']['state'];games.append(g)
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(180):
            try:
                if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g in games:
        p,f=g['p'],g['f'];p.reload();expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
        d=send(g,'How can I recover my Qi?')
        for k in ['turn','stats','clues','inventory','progression','quests']:assert d['state'][k]==g['old'][k],k
        assert 'optional 16 in-game gold' in d['narration']
        old=d['state'];panel=supplies(g);expect(btn(g,'Use Qi Recovery Pill')).to_be_disabled()
        d=send(g,control=btn(g,'Buy Qi Recovery Pill'))
        assert d['state']['stats']['gold']==old['stats']['gold']-16 and d['state']['turn']==old['turn']+1
        panel=supplies(g);expect(panel.get_by_text('Qi Recovery Pills carried',exact=True).locator('..').locator('b')).to_have_text('1')
        d=send(g,control=btn(g,'Use Qi Recovery Pill'))
        assert d['state']['stats']['qi']==min(old['stats']['qi']+20,old['stats']['qiMax'])
        assert d['state']['turn']==old['turn']+2
        for k in ['hp','energy','xp','reputation']:assert d['state']['stats'][k]==old['stats'][k]
        for k in ['progression','clues','inventory']:assert d['state'][k]==old[k]
        p.reload();expect(f).to_be_enabled()
        after=send(g,'Do I have Qi Recovery Pills?');assert after['state']==d['state'] and 'not carrying' in after['narration']
        panel=supplies(g);expect(btn(g,'Use Qi Recovery Pill')).to_be_disabled();expect(btn(g,'Buy Willow Balm')).to_be_enabled()
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not g['errors'],g['errors']
        g['ctx'].close();print(('migrated' if upgrade else 'fresh'),g['world'],'actual purchase, use, capped recovery and reload passed',flush=True)
