"""The schoolbooks side story persists its real choice on iPhone WebKit, including old saves."""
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
    for world in ['h','h-fire']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'errors':errors,'id':world}
        p.goto(base+'/?play='+world);expect(g['f']).to_be_enabled()
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        for line in ['Warn Jae about the third bell','Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']:d=send(g,line)
        if world=='h-fire':d=send(g,'Read Wen Ruo’s sealed letter')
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
        d=send(g,'Ask Jae about his sister’s books');s=d['state']
        for k in ['turn','stats','clues','inventory','progression','quests']:assert s[k]==g['old'][k],k
        assert 'schoolbooks' in d['narration'] and 'borrow primers' in d['narration']
        p.reload();expect(f).to_be_enabled();d=send(g,'Ask him why')
        assert 'fee was for turning up' in d['narration'] and d['state']==s
        btn(g,'Game menu').click();panel=p.locator('[data-panel="jae-books"]');panel.locator('summary').click()
        route='fee' if g['id']=='h' else 'books'
        command='Help Jae file a watch fee claim' if route=='fee' else 'Help Jae find used schoolbooks'
        d=send(g,control=btn(g,command));saved=d['state']
        assert saved['jaeBooks']==route and saved['stats']==s['stats'] and saved['turn']==s['turn']+1
        p.reload();expect(f).to_be_enabled();d=send(g,'Ask Jae about his sister’s books');assert d['state']==saved
        assert ('stamped receipt' if route=='fee' else 'primers') in d['narration']
        if not g['id']=='h-fire':
            d=send(g,'Read Wen Ruo’s sealed letter')
            assert 'stamped copy of his wage claim' in d['narration']
        for line in ['Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry']:d=send(g,line)
        assert ('keeps his wage receipt separate' if route=='fee' else 'borrowed primer') in d['narration']
        assert d['state']['jaeBooks']==route
        btn(g,'Game menu').click();journal=p.locator('[data-panel="journal"]');journal.locator('summary').click()
        expect(journal.get_by_role('heading',name='Jae’s schoolbooks')).to_be_visible()
        assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['id']+': '+route+' choice, remembered payoff, journal and reload passed',flush=True)
