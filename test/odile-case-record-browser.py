"""Court summons vs actual testimony: fresh and legacy saves, journal/export."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,n):return g['p'].get_by_role('button',name=n,exact=True)
    def send(g,line,tap=False):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            btn(g,line if tap else 'Send').click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=got.value.json();return g['d']
    def ask(g,line,phrase):
        old=g['d']['state'];d=send(g,line)
        assert d['state']==old and not d['resolved'],line
        assert phrase in d['narration'],(line,d['narration'])
        return d
    def reload(g):
        g['p'].reload();expect(g['f']).to_be_enabled()
        assert g['p'].evaluate("localStorage.getItem('irm-v1-key-v')")==g['key']
    def journal(g,export=False):
        btn(g,'Game menu').click();panel=g['p'].locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        status=g['d']['director']['courtStatus']
        expect(panel).to_contain_text(status['hearing']);expect(panel).to_contain_text(status['witness'])
        if export:
            with g['p'].expect_download() as got:btn(g,'Download story journal').click()
            text=Path(got.value.path()).read_text()
            assert 'Court case: '+status['hearing'] in text and 'Odile: '+status['witness'] in text
        btn(g,'Close').click()
    cases=[('testify','court'),('testify','chancellor'),('private','court'),('none','chancellor')]
    if upgrade:cases=[('testify','court'),('private','chancellor')]
    for i,(plan,ending) in enumerate(cases):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device,accept_downloads=True);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play=v');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'key':p.evaluate("localStorage.getItem('irm-v1-key-v')")}
        if not upgrade:
            d=send(g,'Did Odile testify?');assert 'No witness decision' in d['narration'] and d['state']['turn']==0
            ask(g,'Has the hearing started?','No summons has arrived');journal(g)
        send(g,'Inspect the engagement contract',True)
        if plan!='none':send(g,'Ask Odile to testify' if plan=='testify' else 'Keep Odile out of it',True)
        for line in ['Compare the signature ink','Go to Ballroom Gallery','Listen to the gossip in the gallery','Go to Chancellery Archive','Search the Chancellery archive']:send(g,line)
        if 'hearing' not in g['d']['state']['sceneEvents']:send(g,'Go to Your Study')
        g['old']=g['d']['state'];games.append((g,plan,ending))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(180):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('No upgrade')
    for g,plan,ending in games:
        reload(g);d=send(g,'Has the hearing started?')
        for k in ['turn','stats','clues','inventory','progression','quests','odileWitness']:assert d['state'].get(k)==g['old'].get(k),k
        assert 'summons has arrived' in d['narration'] and 'no ruling' in d['narration']
        phrase='has not testified' if plan!='none' else 'No witness decision'
        ask(g,'Did Odile testify?',phrase);reload(g);ask(g,'Did she testify?',phrase);journal(g)
        send(g,'Go to Court Hearing' if ending=='court' else 'Go to Ballroom Gallery')
        d=send(g,'Present the deeds and ink samples to the court' if ending=='court' else 'Confront Chancellor Voss privately',True)
        assert d['state']['ending']['id']==ending
        phrase=('testified publicly' if ending=='court' else 'did not testify publicly') if plan=='testify' else 'name never entered' if plan=='private' and ending=='court' else 'kept out of the witness book' if plan=='private' else 'No witness decision was recorded'
        reload(g);ask(g,'Did Odile testify?',phrase);reload(g);ask(g,'Did she testify?',phrase)
        ask(g,'Has the hearing started?','public ruling is recorded' if ending=='court' else 'hearing was withdrawn')
        journal(g,True)
        assert g['p'].evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not g['errors'],g['errors']
        g['ctx'].close();print(('migrated' if upgrade else 'fresh'),plan,ending,'consent, summons, actual case, journal and export passed',flush=True)
