"""iPhone WebKit: carried evidence, intentional report and genuine .31 migration."""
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
        assert got.value.ok,line; expect(f).to_have_value('')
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
    for i,world in enumerate(['h','h-fire','h-dual','h-wood']):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world)
        g={'ctx':ctx,'page':p,'field':p.get_by_role('textbox',name='Your message'),'world':world,'errors':errors}
        expect(g['field']).to_be_enabled();g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        send(g,'Show my stats')
        if not upgrade:unchanged(g,'Check my signed order','not carrying')
        roster=i%2==0;g['roster']=roster
        send(g,'Ask Jae to check the watch roster' if roster else 'Warn Jae about the third bell')
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber']:send(g,line)
        if upgrade and i==3:
            for line in ['Inspect the chamber seal','Go to Testing Plaza','Tell Examiner Lin about the murder plan']:send(g,line)
            assert g['d']['state']['quests'][1]['status']=='completed'
        elif upgrade and i==1:
            for line in ['Inspect the chamber seal','Go to Testing Plaza']:send(g,line)
        games.append(g)
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g in games:
        before=g['d']['state'];reload(g)
        d=send(g,'Read my duty sheet')
        for k in ['turn','stats','clues','inventory','quests','memory','npcKnowledge','progression']:assert d['state'].get(k)==before.get(k),k
        assert ('witness line is blank' if g['roster'] else 'not carrying') in d['narration']
        if d['state']['quests'][1]['status']=='completed':
            unchanged(g,'Read Jae’s watch token','keepsake');unchanged(g,'Tell Lin about the murder plan','already secured')
            g['ctx'].close();print(g['world']+': completed old chapter unchanged',flush=True);continue
        if len(d['state']['clues'])==3:
            for probe in ['Check my signed order','Inspect Ren’s signed order','Check my signed order; Rest']:
                unchanged(g,probe,'not carrying')
            send(g,'Inspect the chamber seal');unchanged(g,'Read Ren’s signed order','quartermaster Ren')
            unchanged(g,'Show Lin the signed order','Testing Plaza')
            send(g,'Go to Testing Plaza')
        unchanged(g,'Compare my duty sheet with the signed order','Together they link' if g['roster'] else 'need both')
        for probe in ['Show Lin the duty sheet as evidence','Tell Lin that Ren is innocent','Tell Lin about the murder plan after I rest','Tell Lin about the murder plan; Rest','Tell Lin about the murder plan?']:
            unchanged(g,probe,'No report has been made')
        unchanged(g,'Show Jae the signed order; Rest','one thing at a time')
        send(g,'Show Jae the signed order',tap=True)
        send(g,'Go to Sect Archive')
        before=g['d']['state'];d=send(g,'Ask Wen about the signed order');assert 'No warning has been given' in d['narration'];assert d['state']['turn']==before['turn'] and d['state']['npcKnowledge']==before['npcKnowledge']
        send(g,'Warn Wen Ruo about the signed order',tap=True)
        send(g,'Go to Testing Plaza');reload(g)
        d=send(g,'Tell Examiner Lin about the murder plan',tap=True)
        assert d['state']['quests'][1]['status']=='completed'
        assert 'Put that in the record' in d['narration'] and 'Wen Ruo is already waiting' in d['narration']
        reload(g);unchanged(g,'Tell Lin about the murder plan','already secured')
        unchanged(g,'Read Jae’s watch token','not carrying' if g['roster'] else 'keepsake')
        assert g['page'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['world']+': carried evidence, explicit report, witness and reload passed',flush=True)
