"""Chapter IV guest flow, real Qi cost, both decisions, journal, legacy save migration."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
expect.set_options(timeout=25000)
setup=['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,n):return g['p'].get_by_role('button',name=n,exact=True)
    def send(g,line,pattern=None,tap=False):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn(g,line if tap else 'Send').click()
        assert got.value.ok,line
        d=got.value.json();expect(f).to_have_value('');expect(f).to_be_enabled()
        if pattern:assert pattern in d['narration'],(line,d['narration'])
        g['d']=d
        return d
    def resume(g):
        p,f=g['p'],g['f'];p.reload();shelf=btn(g,'Your games')
        expect(f.or_(shelf).first).to_be_visible()
        if not f.is_visible():
            shelf.click()
            btn(g,'Continue '+({'h-fire':'Path of the Sunheart','h':'Path of the Hollow Star','h-dual':'Path of the Twin Current','h-wood':'Path of the Jade Seed'}[g['world']])).click()
        expect(f).to_be_enabled()
        assert p.evaluate("key=>localStorage.getItem(key)",'irm-v1-key-'+g['world'])==g['key']
    def unchanged(g,line,pattern):
        before=g['d']['state'];d=send(g,line,pattern);assert d['state']==before,line
    cases=[]
    routes={'inquiry':(['Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III','Check Lin’s second seal'],'second seal still matters','matched wax impression'),
            'public':(['Go to Rain Court','Publish the evidence in Rain Court','Continue to Chapter III','Ask Wen for the missing names'],'three blank name lines','three accounts from Lantern Steps'),
            'bargain':(['Go to Rain Court','Bargain with Sui to open the south gate','Continue to Chapter III','Ask Mei for the gate tally'],'second keeper still hasn’t signed in','unsigned watch line')}
    for route,prior,method,ending,world,width in [('inquiry','public','test','courtyard','h-fire',320),('inquiry','private','mark','reserve','h',390),('public','private','mark','courtyard','h-dual',320),('bargain','public','test','reserve','h-wood',390)]:
        config=dict(pw.devices['iPhone 13']);config.update(viewport={'width':width,'height':760},screen={'width':width,'height':760},accept_downloads=True)
        ctx=browser.new_context(**config);p=ctx.new_page();errors=[];p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'world':world,'key':p.evaluate("key=>localStorage.getItem(key)",'irm-v1-key-'+world)}
        for line in setup+routes[route][0]+['Go to South Gate']:send(g,line)
        send(g,'Post the shared record' if prior=='public' else 'Seal the shared record')
        cases.append((g,route,prior,method,ending))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(180):
            try:
                if cases[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('candidate missing')
    for g,route,prior,method,ending in cases:
        old=g['d']['state'];resume(g)
        d=send(g,'Review the gate record')
        for k in ['turn','stats','clues','inventory','quests','memory','relationships','chapterTwo','chapterThree']:
            assert d['state'].get(k)==old.get(k),(k,old.get(k),d['state'].get(k))
        expect(btn(g,'Continue to Chapter IV')).to_be_visible()
        d=send(g,'Continue to Chapter IV','The Hall of Borrowed Light',tap=True)
        assert routes[route][1] in d['narration']
        lead={'inquiry':'Seal Room','public':'Lantern Steps','bargain':'Wayside Shelter'}[route]
        unchanged(g,'Show map',lead)
        send(g,'Go to '+lead,routes[route][2])
        unchanged(g,'Review the gate record',old['chapterThree']['ending']['title'])
        send(g,'Go back','Testing Plaza')
        unchanged(g,'Should I open courtyard training?','No action taken')
        send(g,'Inspect the training array','cracked training-array channel',tap=True)
        unchanged(g,'Ask what it means','warning line faded')
        send(g,'Go to Sect Archive',tap=True)
        send(g,'Read the maintenance ledger','three replacement spirit stones',tap=True)
        resume(g)
        unchanged(g,'Test the array with Qi','Go to Azure Sect')
        send(g,'Go to Testing Plaza')
        unchanged(g,'Ask Lin about the training hall','12 Qi, 5 energy')
        before=g['d']['state']
        d=send(g,'Test the array with Qi' if method=='test' else 'Mark the damaged array',tap=True)
        assert d['state']['stats']['qi']==before['stats']['qi']-(12 if method=='test' else 0)
        assert d['state']['stats']['energy']==before['stats']['energy']-(5 if method=='test' else 0)
        assert d['state']['turn']==before['turn']+1
        reading={'h-fire':'The Fire Qi lights','h-wood':'thread of Wood Qi','h':'Your Void Qi draws','h-dual':'Fire and Water Qi form'}[g['world']]
        assert (reading in d['state']['chapterFour']['evidence']['survey']) == (method=='test')
        resume(g);unchanged(g,'Review the training-hall report','loses Qi even at the lowest flow' if method=='test' else 'not tested under flow')
        if method=='test':assert reading in g['d']['narration']
        unchanged(g,'Ask Lin about the training hall','baseline to compare' if method=='test' else 'still needs a controlled measurement')
        send(g,'Go to Rain Court')
        unchanged(g,'Ask Sui about the training hall','Both plans keep the damaged hall closed')
        resume(g);unchanged(g,'Review the training-hall report','Training-hall report')
        unchanged(g,'Tell me more','cannot spend them twice')
        before=g['d']['state']
        d=send(g,'Open courtyard training' if ending=='courtyard' else 'Reserve stones for repairs',tap=True)
        title='The Courtyard School' if ending=='courtyard' else 'The Repair Reserve'
        assert d['state']['chapterFour']['ending']['title']==title
        assert ('files the measured flow report' if method=='test' else 'controlled measurement is still needed') in d['narration']
        assert d['state']['chapterTwo']==old['chapterTwo'] and d['state']['chapterThree']==old['chapterThree']
        if route=='public':assert 'unnamed sign-up sheet' in d['narration']
        if route=='bargain':assert 'promise, not a repaired hall' in d['narration']
        assert d['state']['stats']['xp']==before['stats']['xp']+3
        resume(g)
        unchanged(g,'Review the training-hall report',title)
        if route=='public':assert 'unnamed sign-up sheet' in g['d']['narration']
        if route=='bargain':assert 'promise, not a repaired hall' in g['d']['narration']
        p=g['p'];btn(g,'Game menu').click()
        panel=p.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text(title)
        expect(panel).to_contain_text('three replacement spirit stones')
        download=btn(g,'Download story journal')
        with p.expect_download() as info:download.click()
        journal=Path(info.value.path()).read_text()
        assert 'Training-hall decision: '+title in journal
        assert 'three replacement spirit stones' in journal
        btn(g,'Close').click()
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not g['errors'],g['errors']
        g['ctx'].close()
        print(('upgraded .31' if upgrade else 'fresh'),route,prior,method,ending,'Chapter IV, saved report and journal passed',flush=True)
