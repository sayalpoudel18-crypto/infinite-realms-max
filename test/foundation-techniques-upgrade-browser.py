"""Actual .31 high-realm saves keep progress and acquire the new techniques on upgrade."""
import os,secrets,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(world):
        ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page()
        page.goto(base+'/?play='+world)
        expect(page.get_by_role('textbox',name='Your message')).to_be_enabled()
        identity={'world':world,'key':page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        return {'ctx':ctx,'page':page,'id':identity,'data':ctx.request.post(base+'/api/campaign',data=identity).json()}
    def api(s,line):
        r=s['ctx'].request.post(base+'/api/story',data={**s['id'],'revision':s['data']['revision'],'requestId':secrets.token_hex(16),'message':line})
        assert r.ok,(line,r.status);s['data']=r.json();return s['data']
    def ui(s,line=None,control=None):
        page=s['page'];field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        if control is None:field.fill(line);control=page.get_by_role('button',name='Send',exact=True)
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as result:control.click()
        assert result.value.ok;expect(field).to_have_value('')
        s['data']=result.value.json();return s['data']
    def prepare(s,method,name=None):
        if name:
            before=s['data']['state']
            assert 'unlocks at Foundation Establishment' in api(s,'Use '+name)['narration']
            assert s['data']['state']==before
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
                     'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']:
            api(s,line)
        def train(level):
            for _ in range(60):
                state=s['data']['state'];a=state['stats']
                if state['progression']['level']==level and a['qi']==100 and a['xp']>=level*3:
                    if a['energy']<4:api(s,'Rest')
                    return
                api(s,'Rest' if a['energy']<state['cultivation']['training']['cost'] else 'Train to the next stage')
            raise AssertionError(('Trial not ready',s['id']['world'],s['data']['state']))
        train(3);api(s,'Take the Prism Trial independently')
        train(6);api(s,'Take the Chamber Trial');api(s,method)
        assert s['data']['state']['progression']['level']==7
        api(s,'Rest')
        for _ in range(3):api(s,'Use Still Breath')
        api(s,'Tell Lin my name is Aster')
        s['page'].reload();expect(s['page'].get_by_role('textbox',name='Your message')).to_be_enabled()
        return s['data']['state']
    def verify(s,name,cost,energy,shield,old):
        page=s['page'];page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn '+str(old['turn']))
        s['data']=s['ctx'].request.post(base+'/api/campaign',data={**s['id'],'resumeOnly':True}).json()
        state=s['data']['state']
        for field in ['stats','progression','turn','clues','characterMemory','chamberTrialMethod','prismTrialPath','techniqueMastery']:
            assert state.get(field)==old.get(field),field
        assert state['progression']['level']==7
        assert [r['reached'] for r in state['cultivation']['roadmap']]==[3,3,1,0]
        assert 'Aster' in ui(s,'Ask Lin what my name is')['narration']
        before=s['data']['state']
        page.get_by_role('button',name='Game menu',exact=True).click()
        panel=page.locator('[data-panel="cultivation"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        card=panel.locator('.technique').filter(has=page.get_by_text(name,exact=True))
        expect(card).to_contain_text(f'{cost} Qi · {energy} energy')
        action=card.get_by_role('button',name='Use '+name,exact=True)
        expect(action).to_be_enabled()
        result=ui(s,control=action);after=result['state']
        assert after['stats']['qi']==before['stats']['qi']-cost
        assert after['stats']['energy']==before['stats']['energy']-energy
        assert after['stats']['xp']==before['stats']['xp']+4
        assert after['turn']==before['turn']+1
        assert after['progression']==before['progression']
        assert bool(after.get('trainingShield'))==shield
        assert after['techniqueMastery'][name]==1
        assert 'gain 4 XP' in result['narration']
        page.reload()
        r=ui(s,'How do I earn XP?')
        assert name+': 4 XP' in r['narration'] and r['state']==after
        print(s['id']['world']+': Foundation technique, costs, 4 XP, preserved choice/name and reload',flush=True)
    assert pw.request.new_context().get(base+'/api/health').json()['version']=='0.9.31'
    legacy=[]
    for world,name,cost,energy,shield,method in [('h-dual','Twin Current Mantle',28,5,True,'Redirect the surge'),
        ('h-wood','Emerald Canopy',24,5,False,'Steady the practice seal')]:
        s=start(world);old=prepare(s,method);legacy.append((s,name,cost,energy,shield,old))
    rival=start('p7');rival_old=ui(rival,control=rival['page'].locator('.sug .pick').first)['state']
    assert rival_old['turn']==1 and len(rival_old['clues'])==1
    print('BEFORE_READY: old .31 Dual/Wood Foundation, saved names and chamber choices; p7 one clue',flush=True)
    for _ in range(120):
        try:
            if rival['ctx'].request.get(base+'/api/health',timeout=2000).json()['version']==target:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('Target missing')
    for args in legacy:verify(*args)
    page=rival['page'];page.reload();expect(page.locator('.sub')).to_contain_text('Turn 1')
    assert page.evaluate("localStorage.getItem('irm-v1-opening-p7')") is None
    reply=ui(rival,control=page.locator('.sug button[data-v^="Talk to "]'))
    assert reply['state']['clues']==rival_old['clues'] and reply['state']['stats']==rival_old['stats']
    page.reload();follow=ui(rival,'Why?');assert follow['state']==reply['state'] and 'stall' in follow['narration']
    def missing(route):route.fulfill(status=404,json={'error':'missing','missingCampaign':True})
    page.route('**/api/campaign',missing);page.reload()
    expect(page.get_by_role('alert')).to_contain_text('Nothing was restarted')
    expect(page.get_by_role('button',name='Finish starting this game')).to_have_count(0)
    page.unroute('**/api/campaign',missing);page.get_by_role('button',name='Retry loading').click()
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    print('p7 old clue and rival dialogue preserved; missing old save never offers unfinished launch',flush=True)
    for world,name,cost,energy,shield in [('h-fire','Sunforge Array',24,4,False),('h','Quiet Singularity',20,5,False)]:
        s=start(world)
        # Void is not known until the root examination, so only Fire may ask its locked skill at turn 0.
        old=prepare(s,'Steady the practice seal',name if world=='h-fire' else None)
        verify(s,name,cost,energy,shield,old)
    print('iPhone WebKit: 4 actual Foundation paths and old .31 guest migration passed')
