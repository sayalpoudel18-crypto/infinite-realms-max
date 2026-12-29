"""Fresh iPhone guests and real .31 saves: non-spoiling tablet and explicit archive."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,n):return g['page'].get_by_role('button',name=n,exact=True)
    def send(g,line,tap=False):
        p=g['page'];f=g['field'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            btn(g,line if tap else 'Send').click()
        assert got.value.ok,line
        expect(f).to_have_value('')
        d=got.value.json();g['d']=d;return d
    def resume(g):
        p=g['page'];f=g['field'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue Signal Beyond Orion').click()
        expect(f).to_be_enabled()
        assert p.evaluate("localStorage.getItem('irm-v1-key-s')")==g['key']
    def unchanged(g,line,match):
        before=g['d']['state'];d=send(g,line)
        assert match in d['narration'],(line,d['narration'])
        assert before==d['state'],line
        return d
    games=[]
    for i,(archive,brief,ending) in enumerate([(False,False,'turn'),(True,False,'beacon'),(True,True,'turn'),(False,True,'beacon')]):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play=s')
        g={'ctx':ctx,'page':p,'field':p.get_by_role('textbox',name='Your message'),'errors':errors}
        expect(g['field']).to_be_enabled();g['key']=p.evaluate("localStorage.getItem('irm-v1-key-s')")
        send(g,'Show my stats')
        if not upgrade:unchanged(g,'Use my survey tablet','No findings recorded yet')
        for step in ['Analyze the signal','Go to Signal Lab','Run a voiceprint analysis in the lab','Go to bridge','Check the navigation chart','Go to Cargo Hold']:send(g,step)
        if upgrade and i==0:
            send(g,'Examine the survey beacons in the cargo hold');send(g,'Go to bridge');send(g,'Turn the ship away from Orion')
            assert g['d']['state']['ending']['id']=='turn'
        games.append((g,archive,brief,ending))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,archive,brief,ending in games:
        before=g['d']['state'];resume(g);d=send(g,'Check my survey tablet')
        for k in ['turn','stats','clues','inventory','ending','quests','memory','discovered']:assert d['state'].get(k)==before.get(k),k
        if before.get('ending'):
            assert '4/4' in d['narration'];unchanged(g,'Show my tablet archive','No offline archive')
            unchanged(g,'Save findings to the survey tablet','playthrough is complete')
            g['ctx'].close();print('completed .31 unchanged',flush=True);continue
        assert '3/4' in d['narration'] and 'attractor' not in d['narration']
        unchanged(g,'Check my survey tablet after I rest','No action taken')
        unchanged(g,'Save findings to the survey tablet','3/4')
        send(g,'Examine the survey beacons in the cargo hold')
        unchanged(g,'What is on my survey tablet?','4/4')
        unchanged(g,'Save findings to the survey tablet?','No copy saved')
        unchanged(g,'Save findings to the survey tablet; Rest','No copy saved')
        if archive:
            old=g['d']['state'];d=send(g,'Save findings to the survey tablet',tap=True)
            assert d['state']['turn']==old['turn']+1
            assert [r['text'] for r in d['state']['orionTabletArchive']]==old['clues']
            assert d['state']['inventory']==old['inventory']
            resume(g);unchanged(g,'Show my tablet archive','offline archive')
            unchanged(g,'Save findings to the survey tablet','already saved')
        if brief:send(g,'Go to bridge');send(g,'Share the warning with Eun')
        if ending=='turn' and g['d']['state']['location']!='Survey Ship Horizon — Bridge':send(g,'Go to bridge')
        if ending=='beacon' and g['d']['state']['location']!='Cargo Hold':send(g,'Go to cargo hold')
        d=send(g,'Turn the ship away from Orion' if ending=='turn' else 'Destroy the Orion beacon')
        assert d['state']['ending']['id']==ending
        assert ('survey tablet archive' in d['narration'])==archive
        assert (('in the outgoing warning' if ending=='turn' else 'saved a copy of the warning') in d['narration'])==brief
        resume(g);unchanged(g,'Show my tablet archive','offline archive' if archive else 'No offline archive')
        assert g['page'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(f'{archive=} {brief=} {ending=}: recorded evidence, archive, ending, reload passed',flush=True)
