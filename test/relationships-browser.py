"""Read actual earned trust scores on mobile, including old saves and absent contacts."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,label):return g['p'].get_by_role('button',name=label,exact=True)
    def send(g,line):
        f,p=g['f'],g['p'];expect(f).to_be_enabled();f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn(g,'Send').click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        return got.value.json()
    def resume(g):
        p,f=g['p'],g['f'];p.reload();expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
    games=[]
    for i,(world,title,steps,actor,label) in enumerate([
        ('h','Path of the Hollow Star',['Ask Jae to check the watch roster','Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven'],'Guard Jae','Jae'),
        ('t','The Hundredth Floor',['Read the interface log','Show Kade the attempt log','Go to Stairwell Landing'],'Recruit Kade','Kade'),
        ('n','Neon City Detective',['Inspect the camera footage'],'Officer Pike','Pike')
    ]):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'id':world,'title':title,'actor':actor,'label':label}
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        for line in steps:d=send(g,line)
        g['old']=d['state'];g['score']=next(r['trust'] for r in d['state']['relationships'] if r['name']==actor)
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
        resume(g)
        result=send(g,'Show my relationships');s=result['state'];line=g['actor']+' — Trust: '+str(g['score'])
        assert line in result['narration'],result['narration']
        for field in ['turn','clues','stats','relationships','factions','inventory','quests','npcKnowledge']:assert s[field]==g['old'][field],(field,s[field],g['old'][field])
        d=send(g,'How much does '+g['label']+' trust me?')
        assert line in d['narration'] and d['state']==s and not d['resolved']
        d=send(g,'Ask '+g['label']+' how much do you trust me?')
        assert ('not here' in d['narration'])==(g['id']!='n')
        assert d['state']==s
        if g['id']=='n':
            d=send(g,'How much does Quill trust me?')
            assert 'No visible recorded trust score' in d['narration'] and d['state']==s
        resume(g);btn(g,'Game menu').click()
        panel=g['p'].locator('[data-panel="relationships"]');panel.locator('summary').click()
        expect(panel.get_by_text(line,exact=True)).to_be_visible()
        if g['id']=='n':expect(panel.get_by_text('Dr. Mara Quill',exact=False)).to_have_count(0)
        assert g['p'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['title']+': saved trust, presence, no changes, relationship panel and composer passed',flush=True)
