"""Optional missing-person search, real countdown, and legacy public saves."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,label):return g['p'].get_by_role('button',name=label,exact=True)
    def send(g,line=None,control=None):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if control is None:f.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        return got.value.json()
    for route,ending,log,width in [('public','door',None,320),('private','confront',None,390),('private','door','private',320),('public','confront','shared',390)]:
        config=dict(pw.devices['iPhone 13']);config.update(viewport={'width':width,'height':760},screen={'width':width,'height':760})
        ctx=browser.new_context(**config);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'errors':errors,'route':route,'ending':ending,'log':log}
        p.goto(base+'/?play=t');expect(g['f']).to_be_enabled()
        g['key']=p.evaluate("localStorage.getItem('irm-v1-key-t')")
        send(g,'Read the interface log')
        if log:send(g,'Keep the log to yourself' if log=='private' else 'Show Kade the attempt log')
        for text in ['Go to Stairwell Landing','Inspect the stairwell wall','Go to Tower Lobby','Question Warden Iri']:d=send(g,text)
        if not log:
            for text in ['Go to Stairwell Landing','Go to Tower Lobby']:d=send(g,text)
        assert d['state']['turn']==(6 if log else 7)
        g['old']=d['state'];games.append(g)
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g in games:
        p,f=g['p'],g['f'];p.reload();expect(f).to_be_enabled()
        assert p.evaluate("localStorage.getItem('irm-v1-key-t')")==g['key']
        d=send(g,'Ask Kade about the missing-person notice')
        for k in ['turn','stats','clues','inventory','quests','discovered']:assert d['state'][k]==g['old'][k],k
        assert 'one turn' in d['narration'] and d['director']['countdown']==('2 turns until the first cull.' if g['log'] else '1 turn until the first cull.')
        start=d['state']['turn']
        early=d['state']
        d=send(g,'Ask Iri whether anyone has seen Kade’s sister')
        assert 'no confirmed sighting' in d['narration'] and d['state']['conversation']['person']=='Warden Iri'
        assert {k:v for k,v in d['state'].items() if k!='conversation'}=={k:v for k,v in early.items() if k!='conversation'}
        before_iri=d['state']
        send(g,'Show my stats');p.reload();expect(f).to_be_enabled()
        d=send(g,'Ask her why');assert 'intake entry is not a record' in d['narration'] and d['state']==before_iri
        d=send(g,'Show him the attempt log');assert d['state']==before_iri
        d=send(g,'Ask Kade about the missing-person notice')
        assert d['state']==before_iri
        p.reload();expect(f).to_be_enabled()
        d=send(g,'Why?');assert 'I only have her number' in d['narration'] and d['state']['turn']==start
        before=d['state']
        send(g,'Show my stats')
        d=send(g,'Has anyone seen her?');assert 'No confirmed sighting' in d['narration'] and d['state']==before
        d=send(g,'Why?');assert 'spare number, not a witness' in d['narration'] and d['state']==before
        btn(g,'Game menu').click()
        panel=p.locator('[data-panel="tower-search"]');panel.locator('summary').click()
        command='Help Kade post a missing-person notice' if g['route']=='public' else 'Help Kade make a private search note'
        d=send(g,control=panel.get_by_role('button',name=command,exact=True))
        saved=d['state'];assert saved['turn']==start+1 and saved['kadeSearch']==g['route']
        if not g['log']:assert 'first cull begins' in d['narration'] and 'cull has begun' in d['director']['countdown']
        p.reload();expect(f).to_be_enabled()
        d=send(g,'Ask Kade about the missing-person notice');assert d['state']==saved
        send(g,'Check my inventory')
        d=send(g,'Any leads?');assert 'No confirmed sighting' in d['narration'] and d['state']==saved
        assert ('Your log records your climbs' in d['narration'])==(g['log']=='shared')
        d=send(g,'Review Kade’s search');assert 'tally marks are in your handwriting' in d['narration'] and 'hidden door responds' not in d['narration'] and d['state']==saved
        d=send(g,command);assert d['state']==saved
        btn(g,'Game menu').click()
        panel=p.locator('[data-panel="tower-search"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        d=send(g,control=panel.get_by_role('button',name='Ask Iri about Kade’s search',exact=True))
        assert ('notice at the desk is public' if g['route']=='public' else 'he can bring it himself') in d['narration']
        assert {k:v for k,v in d['state'].items() if k!='conversation'}=={k:v for k,v in saved.items() if k!='conversation'}
        assert d['state']['conversation']['person']=='Warden Iri'
        iri_state=d['state']
        p.reload();expect(f).to_be_enabled()
        send(g,'Check my inventory');d=send(g,'Why?');assert 'intake entry is not a record' in d['narration'] and d['state']==iri_state
        d=send(g,'Ask Kade whether his sister reached floor 7');assert 'Kade holds up the spare number' in d['narration'] and d['state']==iri_state
        for text in ['Go to Floor 2 Gate','Examine the seam in the Floor 2 gate']:d=send(g,text)
        found=d['state']
        d=send(g,'Review Kade’s search');assert 'hidden door responds to your attempt counter' in d['narration'] and d['state']==found
        if g['ending']=='confront':
            send(g,'Go to Tower Lobby');d=send(g,'Confront Warden Iri')
            payoff='check Kade’s private search note' if g['route']=='private' else 'leave Kade’s missing-person notice'
        else:
            d=send(g,'Open the door marked 0')
            payoff='keeps his folded search note' if g['route']=='private' else 'two recruits have copied'
        assert payoff in d['narration']
        if g['ending']=='door' and g['log']=='private':assert 'leaves his sister’s number on the step' not in d['narration']
        ended=d['state'];p.reload();expect(f).to_be_enabled()
        btn(g,'Game menu').click()
        panel=p.locator('[data-panel="tower-search"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        d=send(g,control=panel.get_by_role('button',name='Review Kade’s search',exact=True))
        assert payoff in d['narration'] and d['state']==ended
        assert d['director']['towerSearch']['completed'] and not d['director']['towerSearch']['options']
        btn(g,'Game menu').click();journal=p.locator('[data-panel="journal"]');journal.locator('summary').click()
        expect(journal.get_by_role('heading',name='Kade’s missing sister')).to_be_visible()
        assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not g['errors'],g['errors']
        g['ctx'].close();print(g['route'],g['ending'],g['log'],': countdown, search status, privacy, ending and journal passed',flush=True)
