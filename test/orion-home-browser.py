"""Eun's optional home message, deliberately separate from evidence, fresh and legacy WebKit."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
expect.set_options(timeout=20000)
choices=['Help Eun record a message home','Give Eun time to write a private letter']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,n):return g['p'].get_by_role('button',name=n,exact=True)
    def send(g,line,tap=False):
        f,p=g['f'],g['p'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            btn(g,line if tap else 'Send').click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=got.value.json();return g['d']
    def resume(g):
        p,f=g['p'],g['f'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue Signal Beyond Orion').click()
        expect(f).to_be_enabled();assert p.evaluate("localStorage.getItem('irm-v1-key-s')")==g['key']
    def unchanged(g,line,pattern):
        before=g['d']['state'];d=send(g,line)
        assert pattern in d['narration'],(line,d['narration'])
        assert d['state']==before,line
    games=[]
    for i,(mode,ending) in enumerate([('voice','turn'),('letter','beacon'),('none','turn')]):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play=s');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'p':p,'f':f,'ctx':ctx,'errors':errors,'key':p.evaluate("localStorage.getItem('irm-v1-key-s')")}
        for line in ['Analyze the signal','Go to Signal Lab','Run a voiceprint analysis in the lab','Go to bridge','Check the navigation chart']:send(g,line)
        if upgrade and mode=='none':
            for line in ['Go to Cargo Hold','Examine the survey beacons in the cargo hold','Go to bridge','Change course away from Orion']:send(g,line)
        games.append((g,mode,ending))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,mode,ending in games:
        old=g['d']['state'];resume(g);d=send(g,'Show my stats')
        for k in ['turn','stats','clues','inventory','ending','quests','discovered','relationships','memory']:assert d['state'].get(k)==old.get(k),k
        if old.get('ending'):
            unchanged(g,'Ask Eun about her message home','No message home was prepared')
            unchanged(g,choices[0],'playthrough is complete')
            g['ctx'].close();print('Completed .31 unchanged');continue
        expect(btn(g,'Ask Eun about her message home')).to_be_visible()
        d=send(g,'Ask Eun about her message home',tap=True)
        assert 'brother drew' in d['narration'];resume(g);unchanged(g,'Ask her why','brother thinks I never get scared')
        unchanged(g,'Did Eun send her message home?','No message has been prepared or sent')
        resume(g);unchanged(g,'Did she send it?','No message has been prepared or sent')
        unchanged(g,'Can I read Eun’s private letter?','has not written a private letter')
        unchanged(g,'Can I hear her message?','has not recorded a voice message')
        unchanged(g,choices[0]+'; Rest','No choice made')
        if mode!='none':
            before=g['d']['state'];d=send(g,choices[0 if mode=='voice' else 1],tap=True)
            assert d['state']['orionHomeMessage']==mode and d['state']['turn']==before['turn']+1
            assert d['state']['stats']==before['stats'] and d['state']['inventory']==before['inventory']
            assert 'home-message:'+mode in d['state']['npcKnowledge']['Navigator Eun']
            expect(btn(g,choices[0])).to_have_count(0)
            resume(g);unchanged(g,'Ask her why','brother hears every false note' if mode=='voice' else 'notebook closed')
            unchanged(g,choices[1 if mode=='voice' else 0],'already prepared')
            unchanged(g,'Can I read Eun’s private letter?','has not written a private letter' if mode=='voice' else 'That letter is for my brother')
            unchanged(g,'Ask her what she wrote','has not written a private letter' if mode=='voice' else 'That letter is for my brother')
            unchanged(g,'Can I hear her message?','not yours to play' if mode=='voice' else 'has not recorded a voice message')
            unchanged(g,'Did Eun send her message home?','Nothing has been transmitted')
            resume(g);unchanged(g,'Did she send it?','Nothing has been transmitted')
        for line in ['Go to Cargo Hold','Examine the survey beacons in the cargo hold']:send(g,line)
        if ending=='turn':send(g,'Go to bridge')
        d=send(g,'Change course away from Orion' if ending=='turn' else 'Destroy the Orion beacon')
        assert d['state']['ending']['id']==ending
        if mode=='voice':assert 'Both messages stay with her' in d['narration']
        elif mode=='letter':assert 'notebook away unopened' in d['narration']
        else:assert 'flight notebook' not in d['narration'] and 'own recorder' not in d['narration']
        resume(g);unchanged(g,'Ask Eun about her message home','offline recorder' if mode=='voice' else 'has not shared its contents' if mode=='letter' else 'No message home was prepared')
        expect(g['p'].locator('.gm').last).to_contain_text('playthrough is complete')
        assert g['p'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(mode,ending,'choice, persisted dialogue and ending passed',flush=True)
