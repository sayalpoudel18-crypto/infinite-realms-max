"""Four real guest journeys reach Spirit Core and use the new signature technique."""
import os,secrets
from playwright.sync_api import expect,sync_playwright
base=os.environ.get('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,name,qi,energy,xp,heal,recover,shield in [
        ('h-fire','Solar Meridian Crown',32,6,6,0,0,False),
        ('h-dual','Tideglass Domain',34,7,5,0,0,True),
        ('h-wood','Verdant Heart',30,7,5,15,0,False),
        ('h','Stillstar Return',0,6,2,0,24,False)]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page()
        page.goto(base+'/?play='+world)
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        identity={'world':world,'key':page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        data=ctx.request.post(base+'/api/campaign',data=identity).json()
        def send(line):
            global data
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':data['revision'],'requestId':secrets.token_hex(16),'message':line})
            assert r.ok,(line,r.status);data=r.json();return data
        def train(level,ready=True):
            for _ in range(70):
                state=data['state'];a=state['stats']
                if state['progression']['level']==level and (not ready or (a['qi']==100 and a['xp']>=level*3)):
                    if a['energy']<4:send('Rest')
                    return
                send('Rest' if a['energy']<state['cultivation']['training']['cost'] else 'Train to the next stage')
            raise AssertionError(('training did not reach target',world,level))
        def panel():
            page.reload();expect(field).to_be_enabled()
            page.get_by_role('button',name='Game menu',exact=True).click()
            p=page.locator('[data-panel="cultivation"]')
            if p.get_attribute('open') is None:p.locator('summary').click()
            return p
        def click_skill():
            global data
            p=panel()
            btn=p.get_by_role('button',name='Use '+name,exact=True)
            expect(btn).to_be_enabled()
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn.click()
            assert got.value.ok
            data=got.value.json()
            expect(field).to_have_value('')
            return data
        def typed(line):
            global data
            page.reload();expect(field).to_be_enabled()
            field.fill(line)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                page.get_by_role('button',name='Send',exact=True).click()
            assert got.value.ok
            data=got.value.json()
            expect(field).to_have_value('')
            return data
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
                     'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']:send(line)
        train(3);send('Take the Prism Trial independently')
        train(6);send('Take the Chamber Trial');send('Redirect the surge')
        train(9)
        locked=panel().locator('.technique').filter(has_text=name)
        expect(locked).to_contain_text('Unlocks at Spirit Core')
        assert locked.get_by_role('button').count()==0
        before=data['state'];assert 'unlocks at Spirit Core' in send('Use '+name)['narration']
        assert data['state']==before
        for line in ['Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower',
                     'Tell Mei I promise to keep her safe','Ask her what happened to the bell','Go to the Testing Plaza',
                     'Give Lin the evidence for a private inquiry']:send(line)
        send('Attempt the Silent Bell Trial');assert data['state']['progression']['level']==10
        def prepare():
            # Restore enough resources without advancing. Qi recovery remains available at Spirit Core cap.
            if recover:
                # A full reserve must be spent before the recovery drill can run.
                if data['state']['stats']['qi']==100:
                    if data['state']['stats']['energy']<4:send('Rest')
                    send('Use Star Compression')
            else:
                while data['state']['stats']['qi']<qi:
                    if data['state']['stats']['energy']<3:send('Rest')
                    send('Use Still Breath')
            while data['state']['stats']['energy']<energy:send('Rest')
        for attempt in range(7):
            prepare()
            a=data['state']['stats'].copy();previous=data['state']['turn']
            skill=next(t for t in data['state']['cultivation']['techniques'] if t['name']==name)
            assert skill['uses']==min(attempt,6)
            assert skill['qi']==max(0,qi-(attempt>=6)*2) and skill['energy']==energy-(attempt>=3)
            if attempt in (0,6):result=click_skill()
            else:result=send('Use '+name)
            s=result['state'];assert s['turn']==previous+1
            assert s['stats']['qi']==min(100,a['qi']-skill['qi']+recover)
            assert s['stats']['energy']==a['energy']-skill['energy']
            assert s['stats']['hp']==min(a['hpMax'],a['hp']+heal)
            assert s['stats']['xp']==a['xp']+xp
            assert bool(s['cultivation']['shield'])==shield
            assert s['progression']['level']==10
        if shield or heal:
            # Exercise the actual sparring consequence rather than trusting the panel alone.
            prepare()
            for _ in range(32):
                if data['state']['stats']['energy']<energy+4:send('Rest')
                old_hp=data['state']['stats']['hp']
                result=send('Spar with the training effigy')
                if shield and 'shield catches' in result['narration']:
                    assert result['state']['stats']['hp']==old_hp and not result['state']['cultivation']['shield']
                    prepare();assert send('Use '+name)['state']['cultivation']['shield']
                    break
                if heal and result['state']['stats']['hp']<old_hp:
                    prepare()
                    hp=data['state']['stats']['hp'];max_hp=data['state']['stats']['hpMax']
                    assert hp<max_hp
                    assert send('Use '+name)['state']['stats']['hp']==min(hp+heal,max_hp)
                    break
            else:raise AssertionError('No missed training strike in 32 attempts')
        if recover:
            while data['state']['stats']['qi']<100:
                if data['state']['stats']['energy']<6:send('Rest')
                send('Use Stillstar Return')
            before=data['state'];result=send('Use Stillstar Return')
            assert result['state']==before and 'Qi is full' in result['narration']
            open_card=panel().locator('.technique').filter(has_text=name)
            expect(open_card.get_by_role('button')).to_be_disabled()
            expect(open_card).to_contain_text('Your Qi is full')
        # The cap still permits techniques, but no further realm advancement.
        train(12,False);prepare()
        result=click_skill();assert result['state']['progression']['level']==12
        assert result['state']['techniqueMastery'][name]==6
        panel2=panel()
        expect(panel2).to_contain_text('Highest playable stage reached')
        expect(panel2.locator('.technique').filter(has_text=name)).to_contain_text('Mastered')
        expect(panel2.locator('.technique').filter(has_text=name)).to_contain_text('6/6 uses')
        if world=='h-fire':
            before=data['state']
            answer=typed("Why didn't Stillstar Return count?")
            assert 'required affinity: Void' in answer['narration'] and answer['state']==before
            assert typed('Use Stillstar Return')['state']==before
        if recover:
            while data['state']['stats']['qi']<100:
                if data['state']['stats']['energy']<6:send('Rest')
                send('Use '+name)
            before=data['state']
            assert 'Qi is full' in typed("Why didn't Stillstar Return count?")['narration']
            assert data['state']==before
            assert 'No XP or mastery gained' in typed('Use '+name)['narration'] and data['state']==before
            expect(panel().locator('.technique').filter(has_text=name).get_by_role('button')).to_be_disabled()
            send('Rest');send('Use Star Compression');send('Go to Sect Archive')
            before=data['state']
            assert 'Testing Plaza' in typed("Why didn’t Stillstar Return count?")['narration'] and data['state']==before
            assert 'No XP or mastery gained' in typed('Use '+name)['narration'] and data['state']==before
            card=panel().locator('.technique').filter(has_text=name)
            expect(card.get_by_role('button')).to_be_disabled()
            expect(card).to_contain_text('Testing Plaza')
            send('Go to Testing Plaza');send('Rest')
            before=data['state']
            assert 'ready now' in typed("Why didn't Stillstar Return count?")['narration'] and data['state']==before
            assert 'not which condition blocked a previous attempt' in data['narration']
            result=typed('Use '+name)
            assert 'XP still contributes to Power' in result['narration']
            assert result['state']['stats']['xp']==before['stats']['xp']+2
            assert result['state']['stats']['energy']==before['stats']['energy']-5
            assert result['state']['stats']['qi']==min(100,before['stats']['qi']+24)
            assert result['state']['turn']==before['turn']+1
            assert result['state']['progression']['level']==12
            assert result['state']['techniqueMastery'][name]==6
            expect(panel().locator('.technique').filter(has_text=name)).to_contain_text('6/6 uses')
        print(world+': '+name+' unlocked, mastery costs and effects verified at level 10 and cap, reload passed',flush=True)
        ctx.close()
print('All four Spirit Core signatures passed iPhone WebKit in real campaigns')
