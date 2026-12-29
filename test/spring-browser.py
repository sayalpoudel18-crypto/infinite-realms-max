"""Chapter VI: real old-save upgrade and new chapter from mobile browser."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III','Check Lin’s second seal','Go to South Gate','Seal the shared record']
later=['Continue to Chapter IV','Inspect the training array','Go to Sect Archive','Read the maintenance ledger','Go to Testing Plaza','Mark the damaged array','Go to Rain Court','Reserve stones for repairs','Continue to Chapter V','Inspect the qualification rules','Go to Sect Archive','Check the practice register','Go to Testing Plaza','Demonstrate basic footwork','Go to Rain Court']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    for world in ['h-fire','h-dual']:
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True);p=ctx.new_page();p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        def send(line,tap=False,p=p,f=f):
            expect(f).to_be_enabled()
            if not tap:f.fill(line)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:p.get_by_role('button',name=line if tap else 'Send',exact=True).click()
            assert response.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
            return response.value.json()
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        for line in setup:d=send(line)
        games.append((world,ctx,p,f,send,key,d['state']))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(180):
            try:
                if games[0][1].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for world,ctx,p,f,send,key,old in games:
        p.reload();expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)==key
        d=send('Show my stats')
        for k in ['turn','stats','clues','inventory']:assert d['state'][k]==old[k],k
        for line in later:send(line)
        d=send('Take a solo practice pass' if world=='h-fire' else 'Request a paired practice pass');prior=d['state']['chapterFive']
        send('Continue to Chapter VI',True);send('Inspect the spring basin',True);send('Go to Sect Archive',True);send('Read the water ledger',True);send('Go to Azure Sect — Testing Plaza',True)
        d=send('Ask Lin about the spring');before=d['state'];send('Show my stats');p.reload();expect(f).to_be_enabled()
        d=send('Why?');assert '12 Qi' in d['narration'] and d['state']==before
        d=send('Measure the spring with Qi' if world=='h-fire' else 'Measure the spring by hand',True)
        assert d['state']['stats']['energy']==before['stats']['energy']-(3 if world=='h-fire' else 5)
        send('Go to Rain Court',True)
        d=send('Open the common cistern' if world=='h-fire' else 'Reserve the water for training',True);assert d['state']['chapterFive']==prior
        title=d['state']['chapterSix']['ending']['title'];p.reload();expect(f).to_be_enabled()
        d=send('Review the spring record',True);assert title in d['narration']
        p.get_by_role('button',name='Game menu',exact=True).click()
        panel=p.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text(title)
        with p.expect_download() as info:p.get_by_role('button',name='Download story journal',exact=True).click()
        assert 'Spring allocation: '+title in Path(info.value.path()).read_text()
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        ctx.close();print(world,title,'passed',flush=True)
