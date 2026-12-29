"""Farm and Fox's real optional spring preparations and old-save migration."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(p,n):return p.get_by_role('button',name=n,exact=True)
    def send(p,line=None,control=None):
        field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        if control is None:field.fill(line);control=btn(p,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,line
        expect(field).to_have_value('')
        return got.value.json()
    def resume(p,key):
        p.reload();f=p.get_by_role('textbox',name='Your message')
        expect(f.or_(btn(p,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(p,'Your games').click();btn(p,'Continue Farm and Fox').click()
        expect(f).to_be_enabled()
        assert p.evaluate("localStorage.getItem('irm-v1-key-p8')")==key
    cases=[('cutting','a'),('bed','b')] if not upgrade else [('cutting','b'),('bed','a'),('completed','a')]
    games=[]
    for plan,end in cases:
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True);p=ctx.new_page();p.goto(base+'/?play=p8')
        expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        key=p.evaluate("localStorage.getItem('irm-v1-key-p8')")
        for _ in range(10):
            d=send(p,control=p.locator('.sug .pick').first)
            if len(d['state']['clues'])==4:break
        assert len(d['state']['clues'])==4
        if plan=='completed':
            d=send(p,control=p.locator('.sug .pick').first)
            assert d['state']['ending']['id']==end
        games.append((ctx,p,key,d['state'],plan,end))
    if upgrade:
        assert games[0][0].request.get(base+'/api/health').json()['version']=='0.9.31'
        print('BEFORE_READY: old .31 Farm and Fox active and completed saves',flush=True)
        for _ in range(120):
            try:
                if games[0][0].request.get(base+'/api/health',timeout=5000).json()['version']=='0.9.120':break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for ctx,p,key,before,plan,end in games:
        resume(p,key)
        d=send(p,'Review spring preparation')
        for k in ['turn','stats','clues','quests','inventory','progression','memory']:assert d['state'].get(k)==before.get(k),k
        if plan=='completed':
            assert d['state']['ending']==before['ending'] and 'farmPreparation' not in d['state']
            assert 'chapter has ended' in d['narration']
            ctx.close();print('Completed old save retained without added preparation',flush=True);continue
        assert 'No fruit or seed is saved' in d['narration']
        d=send(p,control=btn(p,'Go to Farm Orchard'))
        cmd='Wrap a pear cutting' if plan=='cutting' else 'Prepare a shared nursery bed'
        control=btn(p,cmd)
        expect(control).to_contain_text('4 in-game gold, 3 energy' if plan=='cutting' else '5 energy')
        prior=d['state']
        d=send(p,'Should I '+cmd.lower()+'?');assert d['state']==prior
        d=send(p,control=control)
        saved=d['state']
        assert saved['farmPreparation']['id']==plan and saved['turn']==prior['turn']+1
        assert saved['stats']['energy']==prior['stats']['energy']-(3 if plan=='cutting' else 5)
        assert saved['stats']['gold']==prior['stats']['gold']-(4 if plan=='cutting' else 0)
        assert saved['clues']==prior['clues']
        assert any(i['name']=='Wrapped pear cutting' for i in saved['inventory'])==(plan=='cutting')
        resume(p,key);d=send(p,cmd);assert d['state']==saved and 'already completed' in d['narration']
        d=send(p,'Ask Nuri about spring preparation');assert 'Nuri says' in d['narration']
        resume(p,key);d=send(p,'Ask him why');assert 'Nuri says' in d['narration'] and d['state']['turn']==saved['turn']
        # Both original trade-offs remain deliberate and unchanged.
        d=send(p,'Warm the orchard for the fair' if end=='a' else 'Keep the seed sacks warm')
        assert d['state']['ending']['id']==end
        assert ('seed in the wool has frozen' if end=='a' else 'three farmers carry a sack each') in d['narration']
        resume(p,key);d=send(p,'Review spring preparation');assert 'chapter has ended' in d['narration']
        btn(p,'Game menu').click();journal=p.locator('[data-panel="journal"]')
        if journal.get_attribute('open') is None:journal.locator('summary').click()
        expect(journal).to_contain_text('Spring preparation')
        with p.expect_download() as got:btn(p,'Download story journal').click()
        content=Path(got.value.path()).read_text()
        assert 'Spring preparation:' in content and ('Wrapped pear cutting' if plan=='cutting' else 'nursery bed') in content
        ctx.close();print(plan+' / '+end+': paid work, exact clue retention, Nuri memory, journal and ending verified',flush=True)
