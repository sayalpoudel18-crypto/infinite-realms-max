"""Correct location, exact clue replay and older-save migration on mobile WebKit."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(world):
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base+'/?play='+world)
        f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        return (world,ctx,p,f,key)
    def send(g,cmd):
        world,ctx,p,f,key=g
        expect(f).to_be_enabled();f.fill(cmd)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            p.get_by_role('button',name='Send',exact=True).click()
        assert got.value.ok
        expect(f).to_have_value('')
        return got.value.json()
    sessions=[]
    for world in ['h','h-fire','h-dual','h-wood']:
        g=start(world)
        if upgrade:
            d=send(g,'Inspect the pillar')
            d=send(g,'Go to Sect Archive')
        else:
            d=send(g,'Go to Sect Archive')
        sessions.append((g,d['state']))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for _ in range(160):
            try:
                if sessions[0][0][1].request.get(base+'/api/health',timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,before in sessions:
        world,ctx,p,f,key=g
        if upgrade:
            p.reload()
            expect(f).to_be_enabled()
            assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)==key
        def unchanged(cmd,pattern,previous):
            d=send(g,cmd)
            assert pattern in d['narration'],(world,cmd,d['narration'])
            for field in ['turn','location','stats','clues','inventory','quests','progression']:
                assert d['state'].get(field)==previous.get(field),(world,cmd,field)
            return d
        unchanged('Inspect the prism' if upgrade else 'Inspect the pillar','Testing Plaza',before)
        unchanged('Inspect the prism after I rest','Nothing has been examined',before)
        d=send(g,'Go to Testing Plaza')
        if not upgrade:d=send(g,'Inspect the pillar')
        assert len(d['state']['clues'])==1
        pillar=d['state']['clues'][0]
        d=send(g,'Inspect the prism')
        assert len(d['state']['clues'])==2
        prism=d['state']['clues'][1]
        d=send(g,'Go to Sect Archive')
        d=send(g,'Read folio seven')
        assert len(d['state']['clues'])==3
        folio=d['state']['clues'][2]
        p.reload();expect(f).to_be_enabled()
        r=unchanged('Review the pillar','Recorded testing pillar evidence',d['state'])
        assert pillar in r['narration'] and folio not in r['narration']
        r=unchanged('Review the prism','Recorded spirit-jade prism evidence',d['state'])
        assert prism in r['narration'] and folio not in r['narration']
        r=unchanged('Inspect the prism','Testing Plaza',d['state'])
        assert not r['meta'].get('resolved')
        d=send(g,'Go to Testing Plaza')
        d=send(g,'Enter the Sealed Chamber')
        d=send(g,'Inspect the chamber seal')
        assert len(d['state']['clues'])==4
        unchanged('Inspect the chamber seal','already examined the chamber seal',d['state'])
        assert d['state']['inventory'].count({'name':'Ren’s signed order','qty':1})==1
        ctx.close()
        print(world+': exact clues, location, reload and single chamber reward passed',flush=True)
