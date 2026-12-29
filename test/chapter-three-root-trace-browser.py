"""Guest iPhone play: earned cultivation skills can be used on Lin's seal."""
import os,secrets,pathlib
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,skill,ending,detail in [('h-fire','Ember Thread','public','warmth follows the rim'),
           ('h-dual','Steam Spiral','private','mist settles around the rim'),
           ('h-wood','Jade Lattice','public','paper fibers rise'),
           ('h','Star Compression','private','dark point passes across the wax')]:
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True);p=ctx.new_page()
        p.goto(base+'/?play='+world);field=p.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        identity={'world':world,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        d=ctx.request.post(base+'/api/campaign',data=identity).json()
        # Prepare real state via the same guest HTTP session, then play the new
        # scene with the composer, actual buttons and game menu in WebKit.
        def api(line):
            global d
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':d['revision'],'requestId':secrets.token_hex(16),'message':line})
            assert r.ok,(line,r.status);d=r.json();return d
        def send(line=None,control=None):
            global d
            expect(field).to_be_enabled()
            if control is None:field.fill(line);control=p.get_by_role('button',name='Send',exact=True)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
            assert got.value.ok
            expect(field).to_have_value('')
            d=got.value.json();return d
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
                     'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']:api(line)
        for _ in range(30):
            if d['state']['progression']['level']==3 and d['state']['stats']['qi']==100:break
            api('Rest' if d['state']['stats']['energy']<5 else 'Train to the next stage')
        if d['state']['stats']['energy']<4:api('Rest')
        api('Take the Prism Trial independently');assert d['state']['progression']['level']==4
        api('Rest')
        for _ in range(3):api('Use Still Breath')
        if world=='h-fire':
            api('Use Still Breath')
            for _ in range(3):api('Use Ember Thread')
            for _ in range(3):api('Use Still Breath')
        for line in ['Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order',
                     'Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III']:api(line)
        before=d['state'];t=next(t for t in before['cultivation']['techniques'] if t['name']==skill)
        p.reload();expect(field).to_be_enabled()
        action=p.get_by_role('button',name='Trace the second seal with Qi',exact=True)
        expect(action).to_be_visible()
        assert before['chapterThree']['record'] is None
        r=send('Can I trace the second seal with Qi?')
        assert f"{t['qi']} Qi, {t['energy']} energy" in r['narration'] and r['state']==before
        assert send('Trace the second seal with Qi; Rest')['state']==before
        r=send(control=action);s=r['state']
        assert detail in r['narration'] and s['chapterThree']['traceTechnique']==skill
        assert s['stats']['qi']==before['stats']['qi']-t['qi'] and s['stats']['energy']==before['stats']['energy']-t['energy']
        assert s['stats']['xp']==before['stats']['xp']+1 and s['turn']==before['turn']+1
        assert s['inventory']==before['inventory']+[{'name':'Qi-traced seal impression','qty':1}]
        assert s.get('trainingShield')==before.get('trainingShield')
        assert s['stats']['hp']==before['stats']['hp']
        assert s['techniqueMastery'][skill]==min(6,t['uses']+1)
        p.reload();expect(field).to_be_enabled()
        r=send('Review the gate record');assert skill in r['narration'] and r['state']==s
        assert send('Trace the second seal with Qi')['state']==s
        assert send('Check Lin’s second seal')['state']==s
        p.get_by_role('button',name='Game menu',exact=True).click()
        journal=p.locator('[data-panel="journal"]')
        if journal.get_attribute('open') is None:journal.locator('summary').click()
        expect(journal).to_contain_text('Traced with '+skill)
        with p.expect_download() as got:p.get_by_role('button',name='Download story journal').click()
        assert 'Seal impression: '+skill in pathlib.Path(got.value.path()).read_text()
        p.get_by_role('button',name='Close',exact=True).click()
        send(control=p.get_by_role('button',name='Go to the South Gate',exact=True))
        final=send(control=p.get_by_role('button',name='Post the shared record' if ending=='public' else 'Seal the shared record',exact=True))
        assert final['state']['chapterThree']['ending']['id']==ending and 'Qi-traced seal impression' in final['narration']
        p.reload();expect(p.locator('.gm').last).to_contain_text('Qi-traced seal impression')
        assert send('Trace the second seal with Qi')['state']==final['state']
        ctx.close();print(world+': '+skill+', real costs/mastery, journal, ending and reload passed',flush=True)
print('iPhone WebKit: all four root-assisted inquiry paths passed')
