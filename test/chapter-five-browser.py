"""Chapter V and badge briefing, fresh play and actual .31 save migration."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III','Check Lin’s second seal','Go to South Gate','Seal the shared record']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,n):return g['p'].get_by_role('button',name=n,exact=True)
    def send(g,line,tap=False):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as result:btn(g,line if tap else 'Send').click()
        assert result.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=result.value.json();return g['d']
    def ask(g,line,phrase):
        before=g['d']['state'];d=send(g,line)
        assert phrase in d['narration'],(line,d['narration'])
        assert not d['resolved'] and before==d['state'],line
    for i,(world,hall,method,end) in enumerate([('h-fire','courtyard','qi','pair'),('h-dual','reserve','foot','solo'),('n','signed','shared','police'),('n','private','private','confront')]):
        config=dict(pw.devices['iPhone 13'])
        if i%2==0:config.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**config,accept_downloads=True);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'world':world,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        if world=='n':
            for line in ['Inspect the camera footage','Sign the camera discrepancy report' if hall=='signed' else 'Keep the camera discrepancy private','Examine the ceiling duct','Go to Tower Lobby','Check the elevator access logs','Go to Crime Scene 14']:send(g,line)
        else:
            for line in setup:send(g,line)
        g['old']=g['d']['state'];games.append((g,hall,method,end))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(180):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,hall,method,end in games:
        p,f=g['p'],g['f'];p.reload();expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():
            btn(g,'Your games').click();btn(g,'Continue '+{'h-fire':'Path of the Sunheart','h-dual':'Path of the Twin Current','n':'Neon City Detective'}[g['world']]).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
        if g['world']=='n':
            d=send(g,'Review badge log decision');assert 'haven’t decided' in d['narration'] and not d['resolved']
            for k in ['turn','stats','clues','inventory','neonReport']:assert d['state'].get(k)==g['old'].get(k),k
            assert not g['d']['state'].get('neonBadgePlan')
            send(g,'Share the badge log with Pike' if method=='shared' else 'Keep the badge log private',True)
            p.reload();expect(f).to_be_enabled()
            send(g,'Ask him why')
            for line in ['Go to Service Roof','Search the service roof','Go to Crime Scene 14' if end=='police' else 'Go to Tower Lobby']:send(g,line)
            d=send(g,'Hand the evidence to Officer Pike' if end=='police' else 'Confront Dr. Quill with the recorder')
            assert d['state']['ending']['id']==end and ('22:10 note' if method=='shared' else 'badge log you kept private') in d['narration']
        else:
            for line in ['Continue to Chapter IV','Inspect the training array','Go to Sect Archive','Read the maintenance ledger','Go to Testing Plaza','Mark the damaged array','Go to Rain Court','Open courtyard training' if hall=='courtyard' else 'Reserve stones for repairs']:send(g,line)
            old=g['d']['state']['chapterFour']
            send(g,'Continue to Chapter V',True)
            send(g,'Inspect the qualification rules',True)
            send(g,'Go to Sect Archive',True);send(g,'Check the practice register',True)
            send(g,'Go to Testing Plaza')
            ask(g,'Ask Jae about the qualification','every appointment')
            send(g,'Show me my stats');p.reload();expect(f).to_be_enabled()
            ask(g,'Ask him why','stop when your partner says stop')
            before=g['d']['state']
            d=send(g,'Demonstrate controlled Qi' if method=='qi' else 'Demonstrate basic footwork',True)
            assert d['state']['stats']['qi']==before['stats']['qi']-(10 if method=='qi' else 0)
            assert d['state']['stats']['energy']==before['stats']['energy']-(4 if method=='qi' else 3)
            assert d['state']['progression']==before['progression']
            send(g,'Go to Rain Court',True)
            ask(g,'Ask Sui about the practice pass','shares that one slot')
            d=send(g,'Request a paired practice pass' if end=='pair' else 'Take a solo practice pass',True)
            assert d['state']['chapterFive']['ending']['id']==end and d['state']['chapterFour']==old
            p.reload();expect(f).to_be_enabled()
            title=d['state']['chapterFive']['ending']['title']
            ask(g,'Review the qualification record',title)
            btn(g,'Game menu').click();panel=p.locator('[data-panel="journal"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            expect(panel).to_contain_text(title)
            with p.expect_download() as info:btn(g,'Download story journal').click()
            journal=Path(info.value.path()).read_text()
            assert 'Qualification decision: '+title in journal and 'one supervised outdoor practice slot' in journal
            btn(g,'Close').click()
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not g['errors'],g['errors']
        g['ctx'].close();print(('actual .31 migration' if upgrade else 'fresh'),g['world'],hall,method,end,'passed',flush=True)
