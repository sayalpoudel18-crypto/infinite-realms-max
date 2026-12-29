"""Actual saved story time and original death outcome on two independent iPhone WebKit guests."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,label):return g['p'].get_by_role('button',name=label,exact=True)
    def send(g,line):
        p,f=g['p'],g['f'];expect(f).to_be_enabled();f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn(g,'Send').click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        return got.value.json()
    for world in ['h','h-fire']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'errors':errors,'id':world}
        p.goto(base+'/?play='+world);expect(g['f']).to_be_enabled()
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        if world=='h':
            for line in ['Ask Jae to check the watch roster','Cultivate','Rest','Inspect the pillar']:d=send(g,line)
        else:
            for line in ['Warn Jae about the third bell','Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter']:d=send(g,line)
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
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
        d=send(g,'How many turns have passed?');s=d['state']
        for k in ['turn','stats','clues','inventory','progression','quests']:assert s[k]==g['old'][k],k
        assert str(s['turn'])+' story turns' in d['narration'] and 'no fixed conversion' in d['narration']
        d=send(g,'When is the third bell?');assert s==d['state']
        text=d['narration']
        if g['id']=='h':
            assert 'death has not happened' in text and 'copy of his altered duty sheet' in text and 'No day countdown' in d['director']['storyTiming']['text']
            d=send(g,'Rest until the third bell');assert d['state']==s and 'Nothing is queued' in d['narration']
        else:assert 'murder was prevented' in text and 'earlier case' in text and 'threat is resolved' in d['director']['storyTiming']['text']
        btn(g,'Game menu').click();panel=p.locator('[data-panel="story"]');panel.locator('summary').click()
        expect(p.locator('#story-time')).to_contain_text(str(s['turn'])+' story turns')
        assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['id']+': story time, original outcome, reload and Story panel passed',flush=True)
