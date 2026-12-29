"""Actual iPhone WebKit cultivation and optional Qi sparring, including old saves."""
import os,secrets,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1';target=os.getenv('TARGET_VERSION','0.9.80')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    for world in ['h-fire','h-dual','h-wood','h']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page()
        p.goto(base+'/?play='+world);field=p.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        identity={'world':world,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        games.append({'ctx':ctx,'p':p,'identity':identity,'d':ctx.request.post(base+'/api/campaign',data=identity).json()})
    def api(g,line):
        r=g['ctx'].request.post(base+'/api/story',data={**g['identity'],'revision':g['d']['revision'],'requestId':secrets.token_hex(16),'message':line})
        assert r.ok,(line,r.status);g['d']=r.json();return g['d']
    def ui(g,line=None,control=None):
        p=g['p'];field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        if control is None:field.fill(line);control=p.get_by_role('button',name='Send',exact=True)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok;expect(field).to_have_value('');g['d']=got.value.json();return g['d']
    def menu(g):
        p=g['p'];p.get_by_role('button',name='Game menu',exact=True).click()
        panel=p.locator('[data-panel="cultivation"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        return panel
    def close(g):g['p'].get_by_role('button',name='Close',exact=True).click()
    def prepare(g):
        if not upgrade:
            panel=menu(g);expect(panel.get_by_role('button',name='Spar with Qi',exact=True)).to_be_disabled()
            expect(panel.locator('#qi-sparring-info')).to_contain_text('Reach Qi Condensation');close(g)
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']:api(g,line)
        for _ in range(40):
            s=g['d']['state'];a=s['stats']
            if s['progression']['level']==3 and a['qi']==100 and a['xp']>=9:
                if a['energy']<4:api(g,'Rest')
                break
            api(g,'Rest' if a['energy']<6 else 'Train to the next stage')
        api(g,'Take the Prism Trial independently')
        assert g['d']['state']['progression']['level']==4
        api(g,'Rest');api(g,'Use Still Breath')
        if g['identity']['world']=='h-dual':api(g,'Use Still Breath');api(g,'Use Stillwater Veil')
        g['before']=g['d']['state']
    for g in games:prepare(g)
    if upgrade:
        assert games[0]['ctx'].request.get(base+'/api/health').json()['version']=='0.9.31'
        print('BEFORE_READY',flush=True)
        for _ in range(120):
            try:
                if games[0]['ctx'].request.get(base+'/api/health',timeout=2000).json()['version']==target:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g in games:
        p=g['p'];p.reload();expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['identity']['world'])==g['identity']['key']
        g['d']=g['ctx'].request.post(base+'/api/campaign',data=g['identity']).json()
        before=g['d']['state']
        for prop in ['stats','progression','clues','turn','quests','memory','trainingShield','techniqueMastery','prismTrialPath']:
            assert before.get(prop)==g['before'].get(prop),(prop,g['identity']['world'])
        panel=menu(g)
        action=panel.get_by_role('button',name='Spar with Qi',exact=True)
        expect(action).to_be_enabled();expect(panel.locator('#qi-sparring-info')).to_contain_text('65% chance of 3 XP')
        close(g)
        advice=ui(g,'Can I spar with Qi?');assert advice['state']==before and '65% chance' in advice['narration']
        panel=menu(g);result=ui(g,control=panel.get_by_role('button',name='Spar with Qi',exact=True))
        after=result['state'];assert after['turn']==before['turn']+1 and after['stats']['qi']==before['stats']['qi']-8
        assert after['stats']['energy']==before['stats']['energy']-4
        hit=result['check']['total']>=8
        assert after['stats']['xp']==before['stats']['xp']+(3 if hit else 0)
        assert after['stats']['hp']==before['stats']['hp']-(6 if not hit and not before.get('trainingShield') else 0)
        assert after['progression']==before['progression']
        p.reload();expect(p.locator('.gm').last).to_contain_text(result['narration'].split('**')[0].strip())
        ui(g,'Go to Sect Archive');away=g['d']['state'];assert 'Testing Plaza' in ui(g,'Spar with Qi')['narration'] and g['d']['state']==away
        g['ctx'].close();print(g['identity']['world']+': Qi sparring, cost, roll, location and reload passed',flush=True)
