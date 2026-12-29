"""Old and current Jae lantern conversation scopes, using genuine saved local games."""
import os,secrets,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    for world,route,live in [('h-fire','teach',True),('h-dual','show',False)]:
        ctx=browser.new_context(accept_downloads=True,**pw.devices['iPhone 13']);p=ctx.new_page()
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        identity={'world':world,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        g={'ctx':ctx,'p':p,'f':f,'key':identity['key'],'identity':identity,'d':ctx.request.post(base+'/api/campaign',data=identity).json(),'route':route,'live':live}
        def api(line,g=g):
            r=g['ctx'].request.post(base+'/api/story',data={**g['identity'],'revision':g['d']['revision'],'requestId':secrets.token_hex(16),'message':line})
            assert r.ok,line;g['d']=r.json();return g['d']
        def ui(line,g=g):
            p,f=g['p'],g['f'];expect(f).to_be_enabled();f.fill(line)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:p.get_by_role('button',name='Send',exact=True).click()
            assert response.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
            g['d']=response.value.json();return g['d']
        g['ui']=ui
        for line in ['Ask Jae to check the watch roster','Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']:api(line)
        for _ in range(50):
            s=g['d']['state']
            if s['progression']['level']==3 and s['stats']['qi']==100 and s['stats']['energy']>=4:break
            api('Rest' if s['stats']['energy']<s['cultivation']['training']['cost'] or s['progression']['level']==3 and s['stats']['qi']==100 else 'Train to the next stage')
        else:raise AssertionError('trial not ready')
        api('Take the Prism Trial independently');api('Rest')
        for _ in range(3):api('Use Still Breath')
        p.reload();expect(f).to_be_enabled()
        ui('Teach Jae steady breathing' if route=='teach' else 'Demonstrate my root to Jae')
        ui('Ask Jae about the lantern drill')
        if not live:ui('Ask Jae to check the watch roster')
        d=ui('Show my stats');g['old']=d['state']
        if upgrade:assert d['state']['conversation']['lanternTopic']=='lesson'
        games.append(g)
    if upgrade:
        assert not Path(os.environ['UPGRADE_MARKER']).exists()
        print('BEFORE_READY',flush=True)
        for _ in range(180):
            if Path(os.environ['UPGRADE_MARKER']).exists():break
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g in games:
        p,f,ui=g['p'],g['f'],g['ui']
        p.reload();expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['identity']['world'])==g['key']
        d=ui('Ask him why')
        assert ('same count at each gate' if g['live'] else 'A witness signs') in d['narration'],d['narration']
        for k in ['turn','stats','clues','inventory','lanternLesson']:assert d['state'][k]==g['old'][k],k
        ui('Ask Jae about the lantern drill');d=ui('Ask Jae what does that mean')
        assert ('same count at each gate' if g['route']=='teach' else 'stopped at the mark') in d['narration']
        ui('Tell Jae my goal is to help my sister');p.reload();expect(f).to_be_enabled()
        d=ui('Why?');assert 'aim is to help my sister' in d['narration']
        ui('Ask Jae about the lantern drill');d=ui('Ask her why');assert 'Name the person' in d['narration']
        d=ui('Ask him why');assert ('same count at each gate' if g['route']=='teach' else 'stopped at the mark') in d['narration']
        ui('Go to Sect Archive');ui('Go to Testing Plaza');d=ui('Why?')
        assert not any(phrase in d['narration'] for phrase in ['same count at each gate','stopped at the mark','breathing you taught me','your root demonstration'])
        p.get_by_role('button',name='Game menu',exact=True).click();panel=p.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text('trust increased by 1' if g['route']=='teach' else 'reputation increased by 1')
        g['ctx'].close();print(g['identity']['world'],'live' if g['live'] else 'stale','old migration' if upgrade else 'fresh','passed',flush=True)
