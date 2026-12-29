"""Use genuine v0.9.31 saves and verify new navigation without rewriting their history."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/');target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def send(p,line):
        f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled();f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            p.get_by_role('button',name='Send',exact=True).click()
        assert got.value.ok;expect(f).to_have_value('')
        return got.value.json()
    old=[]
    for world,chapter in [('h-fire',2),('h-wood',3)]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page()
        assert ctx.request.get(base+'/api/health').json()['version']=='0.9.31'
        p.goto(base+'/?play='+world);expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
                     'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan',
                     'Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower']:d=send(p,line)
        expected='Sect Archive'
        if chapter==3:
            for line in ['Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III','Go to Testing Plaza']:d=send(p,line)
            expected='Seal Room'
        old.append((ctx,p,world,key,chapter,expected,d['state']))
    print('BEFORE_READY: actual .31 chapter II and III saves',flush=True)
    for _ in range(120):
        try:
            if old[0][0].request.get(base+'/api/health',timeout=2000).json()['version']==target:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('Upgrade did not start')
    for ctx,p,world,key,chapter,expected,before in old:
        p.reload();expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)==key
        p.get_by_role('button',name='Game menu',exact=True).click()
        panel=p.locator('[data-panel="locations"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel.get_by_text('Previous stop: '+expected,exact=True)).to_be_visible()
        expect(panel.get_by_role('button',name='Go to '+expected,exact=True)).to_be_enabled()
        expect(p.locator('.story-title .sub')).to_contain_text('Turn '+str(before['turn']))
        p.get_by_role('button',name='Close',exact=True).click()
        d=send(p,'Where was I before this?');assert expected in d['narration']
        for prop in ['turn','stats','clues','chapterTwo','chapterThree','quests','memory','progression','location','inventory','characterMemory']:
            assert d['state'].get(prop)==before.get(prop),(world,prop)
        d=send(p,'Go back')
        assert d['state']['location']==expected and d['state']['turn']==before['turn']+1
        assert d['state']['stats']==before['stats'] and d['state']['clues']==before['clues']
        assert d['state']['chapterTwo']==before['chapterTwo'] and d['state'].get('chapterThree')==before.get('chapterThree')
        p.reload();expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        d=send(p,'Where was I before this?');assert before['location'] in d['narration']
        ctx.close();print(world+': genuine .31 chapter '+str(chapter)+' history and backtrack preserved',flush=True)
