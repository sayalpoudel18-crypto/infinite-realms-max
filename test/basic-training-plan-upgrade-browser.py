"""Actual .31 cultivation saves with partial Still Breath mastery, then upgrade."""
import os,re,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3136').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,name):return g['p'].get_by_role('button',name=name,exact=True)
    def send(g,line,tap=False):
        f=g['f'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with g['p'].expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn(g,line if tap else 'Send').click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=got.value.json();return g['d']
    for i,world in enumerate(['h','h-dual']):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'p':p,'f':f,'ctx':ctx,'errors':errors,'world':world,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        assert send(g,'Train to the next stage')['state']['progression']['level']==2
        send(g,'Use Still Breath');send(g,'Use Still Breath')
        if i==1:send(g,'Go to Sect Archive')
        before=g['d']['state']
        assert before['techniqueMastery']['Still Breath']==2
        g['before']=before;games.append(g)
    print('BEFORE_READY',flush=True)
    for i in range(150):
        try:
            if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('upgrade not started')
    for g in games:
        p=g['p'];p.reload();expect(g['f']).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
        btn(g,'Game menu').click()
        panel=p.locator('[data-panel="cultivation"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        d=send(g,'Compare safe training plans',tap=True)
        for k in ['stats','progression','techniqueMastery','turn','clues']:assert d['state'][k]==g['before'][k],k
        assert not d['resolved']
        match=re.search(r'Lowest energy with basic practice: (\d+) energy[^\n]*\nSteps: ([^\n]+)',d['narration'])
        assert match,d['narration']
        if g['world']=='h-dual':
            assert 'Footwork is only available at the Testing Plaza' in d['narration']
            assert 'Practice footwork' not in match[2]
        spent=0
        for group in match[2].split(' → '):
            action,n=group.rsplit(' ×',1)
            for _ in range(int(n)):
                if d['state']['stats']['energy']<4:d=send(g,'Rest')
                prior=d['state']['stats']['energy'];d=send(g,action)
                assert d['resolved'];spent+=prior-d['state']['stats']['energy']
        assert spent==int(match[1]) and d['state']['progression']['level']==3
        d=send(g,'Compare safe training plans');assert 'Prism Trial' in d['narration'] and 'separate 4 energy' in d['narration']
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['world']+': actual .31 progression, partial mastery and exact plan budget survive migration',flush=True)
