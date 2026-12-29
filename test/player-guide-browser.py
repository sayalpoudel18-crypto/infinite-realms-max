"""How to play examples are local, safe drafts, not auto-actions. Fresh and genuine .31 saves."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
expect.set_options(timeout=20000)
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,n):return g['p'].get_by_role('button',name=n,exact=True)
    def send(g,line=None):
        f,p=g['f'],g['p'];expect(f).to_be_enabled()
        if line is not None:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn(g,'Send').click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=got.value.json();return g['d']
    def resume(g):
        p,f=g['p'],g['f'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
    def panel(g,name):
        p=g['p'];btn(g,'Game menu').click()
        box=p.locator('[data-panel="'+name+'"]')
        if box.get_attribute('open') is None:box.locator('summary').click()
        return box
    cases=[
        ('h','Path of the Hollow Star',[],'Examiner Lin'),
        ('t','The Hundredth Floor',['Read the interface log','Go to Stairwell Landing'],None),
        ('n','Neon City Detective',['Go to Tower Lobby'],'Dr. Mara Quill'),
        ('p8','Farm and Fox',[],'Nuri'),
        ('s','Signal Beyond Orion',['Analyze the signal','Go to Signal Lab','Run a voiceprint analysis in the lab','Go to bridge','Check the navigation chart','Go to Cargo Hold','Examine the survey beacons in the cargo hold','Go to bridge','Change course away from Orion'],None),
    ]
    games=[]
    for i,(world,title,steps,actor) in enumerate(cases):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[];posts=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.on('request',lambda r,posts=posts:posts.append(r.url) if r.url.endswith('/api/story') and r.method=='POST' else None)
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'world':world,'title':title,'actor':actor,'errors':errors,'posts':posts,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        send(g,'Show my stats')
        for line in steps:send(g,line)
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
        old=g['d']['state'];resume(g);d=send(g,'What can I type?')
        for k in ['turn','stats','clues','inventory','quests','memory','relationships','ending']:assert d['state'].get(k)==old.get(k),(g['world'],k)
        guide=d['director']['playerGuide'];assert guide['actor']==g['actor'],guide
        assert guide['complete']==bool(old.get('ending'))
        assert 'How to play' in d['narration'] and 'one action at a time' in d['narration']
        if g['actor']:assert 'Tell '+g['actor']+' my name is Arin' in d['narration']
        if g['world']=='h':assert 'Sealed Chamber' not in d['narration'] and 'Void' not in d['narration']
        f,p=g['f'],g['p'];f.fill('Keep this unfinished draft')
        before=len(g['posts'])
        box=panel(g,'player-guide');expect(box).to_contain_text('It never sends automatically')
        if guide['next']:expect(box.get_by_role('button',name='Fill: '+guide['next'],exact=True)).to_be_visible()
        else:expect(box).to_contain_text('This adventure is complete')
        expect(box.locator('[data-guide-draft]')).not_to_have_count(0)
        choice=guide['examples'][0]
        box.get_by_role('button',name='Fill: '+choice,exact=True).click()
        expect(f).to_have_value('Keep this unfinished draft')
        expect(p.locator('#choice-notice')).to_contain_text('Your draft is still here')
        assert len(g['posts'])==before
        btn(g,'Clear message').click()
        box=panel(g,'player-guide')
        if guide['next']:
            box.get_by_role('button',name='Fill: '+guide['next'],exact=True).click()
            expect(f).to_have_value(guide['next'])
            assert len(g['posts'])==before
            btn(g,'Clear message').click()
            box=panel(g,'player-guide')
        box.get_by_role('button',name='Fill: '+choice,exact=True).click()
        expect(f).to_have_value(choice)
        expect(p.locator('#choice-notice')).to_contain_text('Edit it or press Send')
        assert len(g['posts'])==before
        d=send(g);assert d['state']['turn']==old['turn'] and len(g['posts'])==before+1
        resume(g);mem=panel(g,'memory')
        if g['actor']:expect(mem).to_contain_text('Tell '+g['actor']+' to forget my name')
        if g['world']!='h':expect(mem).not_to_contain_text('Tell Lin')
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['world'],'scene guide, no automatic request, draft retention and reload passed',flush=True)
