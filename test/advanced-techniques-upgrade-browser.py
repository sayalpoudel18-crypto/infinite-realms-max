"""Actual .31 saves: new techniques, old mastery and encrypted transfer survive migration."""
import os,secrets,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3137').rstrip('/')
target=os.environ['TARGET_VERSION']
old=os.getenv('OLD_VERSION','0.9.31')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    active=[]
    for world,name in [('h-wood','Jade Lattice'),('h','Star Compression')]:
        ctx=browser.new_context(accept_downloads=True,**pw.devices['iPhone 13'])
        page=ctx.new_page()
        assert ctx.request.get(base+'/api/health').json()['version']==old
        page.goto(base+'/?play='+world)
        expect(page.get_by_role('textbox',name='Your message')).to_be_enabled()
        identity={'world':world,'key':page.evaluate("(id)=>localStorage.getItem('irm-v1-key-'+id)",world)}
        current=ctx.request.post(base+'/api/campaign',data=identity).json()
        def send(line):
            global current
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':current['revision'],'requestId':secrets.token_hex(16),'message':line})
            assert r.ok,line
            current=r.json()
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']:
            send(line)
        for _ in range(50):
            state=current['state']
            if state['progression']['level']==3 and state['stats']['qi']==100 and state['stats']['energy']>=4: break
            send('Rest' if state['stats']['energy']<state['cultivation']['training']['cost'] or state['progression']['level']==3 and state['stats']['qi']==100 else 'Train to the next stage')
        else: raise AssertionError('Trial not ready')
        send('Take the Prism Trial independently')
        assert current['state']['progression']['level']==4
        send('Rest')
        for _ in range(3): send('Use Still Breath')
        send('Tell Lin my name is '+('Sprig' if world=='h-wood' else 'Dusk'))
        snapshot=current['state']
        assert snapshot['techniqueMastery']['Still Breath']==3
        assert name not in [t['name'] for t in snapshot['cultivation']['techniques']]
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn '+str(snapshot['turn']))
        page.get_by_role('button',name='Game menu',exact=True).click()
        notes=page.locator('[data-panel="notes"]')
        if notes.get_attribute('open') is None: notes.locator('summary').click()
        page.locator('#my-notes').fill('Only on the original device: '+world)
        panel=page.locator('[data-panel="backup"]')
        if panel.get_attribute('open') is None: panel.locator('summary').click()
        page.get_by_label('New transfer passphrase').fill('safe test transfer phrase')
        with page.expect_download() as got:
            page.get_by_role('button',name='Download encrypted transfer file',exact=True).click()
        data=Path(got.value.path()).read_bytes()
        active.append((ctx,page,identity,snapshot,name,data))
    print('BEFORE_READY: Wood and Void at Qi Condensation, old mastery, notes and transfers',flush=True)
    for _ in range(90):
        try:
            if active[0][0].request.get(base+'/api/health',timeout=10000).json()['version']==target: break
        except Exception: pass
        time.sleep(2)
    else: raise AssertionError('Target not served')
    for ctx,page,identity,snapshot,name,data in active:
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn '+str(snapshot['turn']))
        actual=ctx.request.post(base+'/api/campaign',data={**identity,'resumeOnly':True}).json()['state']
        for field in ['stats','progression','clues','turn','techniqueMastery','characterMemory','prismTrialPath']:
            assert actual.get(field)==snapshot.get(field),field
        other=browser.new_context(**pw.devices['iPhone 13'])
        receiver=other.new_page(); receiver.goto(base)
        receiver.get_by_role('button',name='Open transferred save',exact=True).click()
        receiver.get_by_label('Encrypted save file').set_input_files({'name':'old-transfer.json','mimeType':'application/json','buffer':data})
        receiver.get_by_label('File passphrase').fill('safe test transfer phrase')
        receiver.get_by_role('button',name='Open playthrough',exact=True).click()
        expect(receiver.locator('.sub')).to_contain_text('Turn '+str(snapshot['turn']))
        receiver.get_by_role('button',name='Game menu',exact=True).click()
        panel=receiver.locator('[data-panel="notes"]')
        if panel.get_attribute('open') is None: panel.locator('summary').click()
        expect(receiver.locator('#my-notes')).to_have_value('')
        panel=receiver.locator('[data-panel="cultivation"]')
        if panel.get_attribute('open') is None: panel.locator('summary').click()
        oldskill=panel.locator('.technique').filter(has=receiver.get_by_text('Still Breath',exact=True))
        expect(oldskill).to_contain_text('Practiced')
        skill=panel.locator('.technique').filter(has=receiver.get_by_text(name,exact=True))
        button=skill.get_by_role('button',name='Use '+name,exact=True)
        expect(button).to_be_enabled()
        with receiver.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            button.click()
        result=got.value.json()['state']
        assert result['progression']==snapshot['progression']
        assert result['techniqueMastery']['Still Breath']==3
        assert result['techniqueMastery'][name]==1 and result['stats']['xp']==snapshot['stats']['xp']+3
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn '+str(snapshot['turn']+1))
        page.get_by_role('button',name='Game menu',exact=True).click()
        p=page.locator('[data-panel="notes"]')
        if p.get_attribute('open') is None: p.locator('summary').click()
        expect(page.locator('#my-notes')).to_have_value('Only on the original device: '+identity['world'])
        other.close(); ctx.close()
print('iPhone WebKit: old .31 Wood and Void mastery, stats, clues, memory, transfers and local notes preserved; new techniques works across devices')
