"""Create real .31 ready and depleted offers, then verify migration in mobile WebKit."""
import os,time,secrets
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    for world,level,deplete,route in [('h-fire',3,False,'Take the Prism Trial with Lin'),('h-dual',3,True,'Take the Prism Trial independently'),('h-fire',6,True,'Steady the practice seal'),('h-dual',6,False,'Redirect the surge')]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[];p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world)
        f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        key=p.evaluate("w=>localStorage.getItem('irm-v1-key-'+w)",world)
        identity={'world':world,'key':key};d=ctx.request.post(base+'/api/campaign',data=identity).json()
        def api(line):
            global d
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':d['revision'],'requestId':secrets.token_hex(16),'message':line})
            assert r.ok,line;d=r.json();return d
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']:api(line)
        for stage in ([3] if level==3 else [3,6]):
            for _ in range(100):
                a=d['state']['stats']
                if d['state']['progression']['level']==stage and a['qi']==a['qiMax'] and a['xp']>=stage*3:break
                api('Rest' if a['energy']<6 else 'Train to the next stage')
            assert d['state']['progression']['level']==stage and d['state']['stats']['qi']==d['state']['stats']['qiMax']
            while d['state']['stats']['energy']<16:api('Rest')
            api('Break through')
            if stage<level:api('Take the Prism Trial independently')
        if deplete:
            old=d['state'];api('Use Ember Thread');assert d['resolved'] and d['state']['stats']['qi']<old['stats']['qi']
        p.reload();expect(f).to_be_enabled()
        games.append(dict(world=world,level=level,deplete=deplete,route=route,ctx=ctx,p=p,f=f,key=key,d=d,errors=errors))
        print('old .31',world,level,'depleted' if deplete else 'ready',d['state']['stats'],flush=True)
    print('BEFORE_READY',flush=True)
    for i in range(180):
        try:
            if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('upgrade not started')
    for g in games:
        p,f,ctx=g['p'],g['f'],g['ctx'];old=g['d']['state']
        def btn(n):return p.get_by_role('button',name=n,exact=True)
        def send(line=None,button=None):
            expect(f).to_be_enabled()
            if button is None:f.fill(line);button=btn('Send')
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:button.click()
            assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
            return got.value.json()
        p.reload();expect(f).to_be_enabled()
        assert p.evaluate("w=>localStorage.getItem('irm-v1-key-'+w)",g['world'])==g['key']
        d=send('Show my stats')
        fields=['turn','stats','progression','clues','trainingShield','inventory','techniqueMastery']
        for k in fields:assert d['state'].get(k)==old.get(k),(g['world'],g['level'],k,d['state'].get(k),old.get(k))
        assert d['state']['cultivation']['trialOffer']['ready']==(not g['deplete'])
        expect(btn('Postpone the trial')).to_be_visible()
        if g['deplete']:
            assert not send(g['route'])['resolved']
            d=send('Use Still Breath')
            assert d['resolved'] and d['state']['stats']['qi']>old['stats']['qi']
            while d['state']['stats']['qi']<d['state']['stats']['qiMax']:
                if d['state']['stats']['energy']<5:d=send('Rest')
                d=send('Use Still Breath')
            if d['state']['stats']['energy']<4:d=send('Rest')
        assert d['state']['cultivation']['trialOffer']['ready']
        snapshot=d['state']
        for line in ['Use Ember Thread','Spar','Practice measured steps']:
            d=send(line);assert not d['resolved'] and d['state']==snapshot,line
        d=send(button=btn('Postpone the trial'));assert not d['resolved'] and 'trialOffer' not in d['state']['cultivation']
        for k in fields+['trainingFocus']:assert d['state'].get(k)==snapshot.get(k),k
        p.reload();expect(f).to_be_enabled()
        d=send('Break through');assert d['state']['cultivation']['trialOffer']['ready']
        d=send(button=btn(g['route']));assert d['resolved'] and d['state']['progression']['level']==g['level']+1
        assert d['state']['turn']==snapshot['turn']+1 and d['state']['stats']['energy']==snapshot['stats']['energy']-4
        assert d['state']['stats']['qi']==0 and not g['errors'],g['errors']
        ctx.close();print('migrated',g['world'],g['level'],'depleted' if g['deplete'] else 'ready','recovery, locks, postponement and route passed',flush=True)
