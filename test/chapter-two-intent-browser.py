"""Fresh mobile guests and genuine .31 saves: Chapter II evidence and choices."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def send(g,line,tap=False):
        p,f=g['page'],g['field'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            p.get_by_role('button',name=line if tap else 'Send',exact=True).click()
        assert got.value.ok,line;expect(f).to_have_value('')
        d=got.value.json();g['d']=d;return d
    def reload(g):
        g['page'].reload();expect(g['field']).to_be_enabled()
        assert g['page'].evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
    def unchanged(g,line,pattern):
        old=g['d']['state'];d=send(g,line)
        assert pattern in d['narration'],(line,d['narration'])
        assert old==d['state'],line
        return d
    games=[]
    for i,(world,path) in enumerate([('h','public'),('h-fire','inquiry'),('h-dual','bargain'),('h-wood','public')]):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);g={'ctx':ctx,'page':p,'field':p.get_by_role('textbox',name='Your message'),'world':world,'errors':errors}
        expect(g['field']).to_be_enabled();g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        for line in ['Ask Jae to check the watch roster','Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive']:send(g,line)
        if upgrade and i==1:send(g,'Compare the night ledger');send(g,'Go to Bell Tower')
        elif upgrade and i==2:
            for line in ['Compare the night ledger','Go to Bell Tower','Tell Mei I promise to keep her safe','Ask Mei about the bell order','Go to Rain Court']:send(g,line)
        elif upgrade and i==3:
            for line in ['Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to Rain Court','Publish the evidence in Rain Court']:send(g,line)
            assert g['d']['state']['chapterTwo']['ending']['id']=='public'
        games.append((g,path))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,path in games:
        before=g['d']['state'];reload(g);d=send(g,'Review the chapter evidence')
        for field in ['turn','stats','clues','inventory','quests','memory','npcKnowledge','chapterTwo','progression','location']:
            assert d['state'].get(field)==before.get(field),(g['world'],field,d['state'].get(field),before.get(field))
        c=d['state']['chapterTwo']
        if c['ending']:
            unchanged(g,'Publish the evidence in Rain Court','already chose')
            g['ctx'].close();print(g['world']+': completed old Chapter II unchanged',flush=True);continue
        if not c['evidence'].get('ledger'):
            unchanged(g,'Compare my old records','No new evidence discovered')
            unchanged(g,'Review the night ledger','not recorded')
            unchanged(g,'Compare the night ledger; Rest','No new evidence discovered')
            send(g,'Compare the night ledger',tap=True)
            unchanged(g,'Review the night ledger','12 people admitted')
            send(g,'Go to Bell Tower')
        if not c['evidence'].get('witness') and not c['evidence'].get('bell'):
            unchanged(g,'Ask Mei about Ren’s signed order','earlier record')
            unchanged(g,'Ask Mei about the bell order; Rest','one thing at a time')
            unchanged(g,'Inspect the bell rope and Cultivate','No new evidence discovered')
            if path=='inquiry':
                send(g,'Inspect the bell rope',tap=True)
                unchanged(g,'Review the bell rope','felt from inside')
                unchanged(g,'What does Mei’s duplicate order say?','not recorded')
            else:
                send(g,'Tell Mei I promise to keep her safe')
                send(g,'Ask Mei about the bell order',tap=True)
                unchanged(g,'What does Mei’s duplicate order say?','mute the bell')
        if g['d']['state']['location']!='Rain Court':send(g,'Go to Rain Court')
        for probe in ['Publish my investment records in Rain Court','Publish my records in Rain Court','Make a deal with Sui to sell my watch token','Publish the chapter evidence; Rest']:
            unchanged(g,probe,'haven’t made a decision yet')
        unchanged(g,'Ask Sui about the bargain','Bring Mei’s duplicate order' if path=='inquiry' else 'name a second keeper')
        send(g,'Go to Testing Plaza')
        unchanged(g,'Ask Lin about the private inquiry','protect named witnesses')
        for probe in ['Give Lin the duty sheet as evidence','Give Lin the evidence from the first chapter','Give Lin the chapter II evidence after I rest','Give Lin the chapter II evidence?']:
            unchanged(g,probe,'haven’t made a decision yet')
        if path!='inquiry':send(g,'Go to Rain Court')
        reload(g)
        command={'public':'Read the chapter evidence aloud in Rain Court','inquiry':'Give Lin the evidence for a private inquiry','bargain':'Make a deal with Sui to open the south gate'}[path]
        d=send(g,command,tap=path!='public')
        assert d['state']['chapterTwo']['ending']['id']==path
        assert ('You remembered' in d['narration'])==(path!='inquiry')
        reload(g);unchanged(g,command,'already chose')
        d=send(g,'Continue to Chapter III');assert d['state']['chapterThree']['path']==path
        assert g['page'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['world']+': distinct evidence, intentional '+path+' ending and reload passed',flush=True)
