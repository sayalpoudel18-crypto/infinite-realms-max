"""Earn the pass, use it exactly once, and preserve the real result after reload."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
old_lesson=upgrade and os.getenv('OLD_LESSON')=='1'
setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III','Check Lin’s second seal','Go to South Gate','Seal the shared record','Continue to Chapter IV','Inspect the training array','Go to Sect Archive','Read the maintenance ledger','Go to Testing Plaza','Mark the damaged array','Go to Rain Court','Reserve stones for repairs','Continue to Chapter V','Inspect the qualification rules','Go to Sect Archive','Check the practice register','Go to Testing Plaza','Demonstrate basic footwork','Go to Rain Court']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,name):return g['p'].get_by_role('button',name=name,exact=True)
    def send(g,line,tap=False):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn(g,line if tap else 'Send').click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=got.value.json();return g['d']
    def ask(g,line,phrase,tap=False):
        old=g['d']['state'];d=send(g,line,tap)
        assert phrase in d['narration'],(line,d['narration'])
        assert not d['resolved'] and old==d['state'],line
    for i,(world,route) in enumerate([('h-fire','solo'),('h-dual','pair')]):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device,accept_downloads=True);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'p':p,'f':f,'ctx':ctx,'errors':errors,'world':world,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        for line in setup:send(g,line)
        send(g,'Take a solo practice pass' if route=='solo' else 'Request a paired practice pass')
        if old_lesson:
            send(g,'Go to Testing Plaza')
            send(g,'Use solo practice pass' if route=='solo' else 'Use paired practice pass')
            assert g['d']['state']['chapterFive']['lesson']['id']==route
        g['old']=g['d']['state'];games.append((g,route))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(180):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,route in games:
        p=g['p'];p.reload();expect(g['f']).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
        if old_lesson:
            d=send(g,'Review practice pass');assert 'lesson completed' in d['narration']
            for k in ['stats','turn','chapterFour','chapterFive','inventory','progression']:assert d['state'][k]==g['old'][k],k
            assert 'followup' not in d['state']['chapterFive']
        else:
            d=send(g,'Review practice pass')
            assert '1 supervised lesson remaining' in d['narration'] and not d['resolved']
            for k in ['stats','turn','chapterFour','chapterFive','inventory','progression']:assert d['state'][k]==g['old'][k],k
            ask(g,'Use practice pass','Testing Plaza')
            send(g,'Go to Testing Plaza')
            cmd='Use solo practice pass' if route=='solo' else 'Use paired practice pass'
            ask(g,'Can I use my practice pass?','6 energy, 3 XP' if route=='solo' else '3 energy, 2 XP')
            prior=g['d']['state'];d=send(g,cmd,tap=True)
            assert d['state']['chapterFive']['lesson']['id']==route
            assert d['state']['stats']['energy']==prior['stats']['energy']-(6 if route=='solo' else 3)
            assert d['state']['stats']['xp']==prior['stats']['xp']+(3 if route=='solo' else 2)
            assert d['state']['stats']['qi']==prior['stats']['qi'] and d['state']['inventory']==prior['inventory']
            assert d['state']['progression']==prior['progression'] and d['state']['chapterFour']==prior['chapterFour']
            p.reload();expect(g['f']).to_be_enabled()
            ask(g,'Review practice pass','lesson completed',tap=True)
            ask(g,cmd,'already used')
            expect(btn(g,cmd)).to_have_count(0)
        follow='Coach the apprentice in footwork' if route=='solo' else 'Refine your footwork alone'
        ask(g,'Review practice follow-up','Choose one optional extra round',tap=True)
        ask(g,'Should I '+follow.lower()+'?','No action taken')
        old=g['d']['state'];d=send(g,follow,tap=True)
        assert d['state']['chapterFive']['followup']['id']==('coach' if route=='solo' else 'refine')
        assert d['state']['turn']==old['turn']+1 and d['state']['stats']['energy']==old['stats']['energy']-(4 if route=='solo' else 3)
        assert d['state']['stats']['xp']==old['stats']['xp']+(2 if route=='solo' else 1)
        assert d['state']['stats']['qi']==old['stats']['qi'] and d['state']['progression']==old['progression']
        p.reload();expect(g['f']).to_be_enabled()
        ask(g,'Review practice follow-up','Practice follow-up complete',tap=True)
        ask(g,follow,'already completed')
        expect(btn(g,follow)).to_have_count(0)
        if route=='solo':
            ask(g,'What is my focus source?','Solo practice lesson')
            d=send(g,'Spar with the training effigy')
            assert d['check']['dc']==9 and not d['state'].get('trainingFocus')
        else:
            assert d['state']['chapterFive']['lesson']['trustGained']==1
            ask(g,'What is my focus source?','Footwork refinement')
        btn(g,'Game menu').click();panel=p.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text('Supervised practice')
        with p.expect_download() as got:btn(g,'Download story journal').click()
        content=Path(got.value.path()).read_text();assert 'Supervised practice: ' in content and 'Practice follow-up: ' in content
        btn(g,'Close').click()
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not g['errors'],g['errors']
        g['ctx'].close();print(('migrated' if upgrade else 'fresh'),route,'actual costs, saved result, exact once, journal passed',flush=True)
