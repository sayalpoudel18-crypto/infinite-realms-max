"""Current-scene player orientation on iPhone WebKit, including actual older saves."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,label):return g['p'].get_by_role('button',name=label,exact=True)
    def send(g,line):
        p,f=g['p'],g['f'];expect(f).to_be_enabled();f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn(g,'Send').click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        return got.value.json()
    def resume(g):
        p,f=g['p'],g['f'];p.reload();expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
    games=[]
    for i,(world,title,steps,names) in enumerate([
        ('h','Path of the Hollow Star',(['Inspect the pillar','Inspect the prism'] if upgrade else [])+['Go to Sect Archive'],['Wen Ruo']),
        ('t','The Hundredth Floor',['Read the interface log','Go to Stairwell Landing'],[]),
        ('n','Neon City Detective',['Go to Tower Lobby'],['Dr. Mara Quill']),
        ('p8','Farm and Fox',[],['Nuri'])
    ]):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'id':world,'title':title,'names':names}
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        d=send(g,'Show my stats')
        for line in steps:d=send(g,line)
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
        resume(g);d=send(g,'Who can I talk to?');s=d['state']
        actual=[x['name'] for x in d['director']['peopleHere']]
        assert all(x in actual and x in d['narration'] for x in g['names']),d
        if g['id']=='t':assert actual==[] and 'No named contacts' in d['narration']
        if g['id']=='n':assert actual==['Dr. Mara Quill']
        for field in ['turn','clues','stats','inventory','relationships','quests','npcKnowledge']:assert s[field]==g['old'][field],field
        d=send(g,"Who's here?; Rest");assert d['state']==s and 'Send the next action separately' in d['narration']
        if g['id']=='h' and not upgrade:
            d=send(g,'Tell Wen my name is Arin')
            resume(g);assert 'Arin' in send(g,'Ask Wen what my name is')['narration']
            assert not d['state']['clues']
        resume(g);btn(g,'Game menu').click()
        panel=g['p'].locator('[data-panel="locations"]');panel.locator('summary').click();contacts=panel.locator('#local-contacts')
        expect(contacts).to_be_visible()
        for name in actual:expect(contacts.get_by_text(name,exact=False)).to_be_visible()
        if not actual:expect(contacts.get_by_text('No named contacts here.',exact=True)).to_be_visible()
        assert g['p'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['title']+': named local contacts, read-only queries, reload and location panel passed',flush=True)
