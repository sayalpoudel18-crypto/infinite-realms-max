"""Preserve genuine v0.9.31 progression while adding the root comparison readback."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3135').rstrip('/')
expect.set_options(timeout=20000)
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def send(g,line,pattern=None):
        p,f=g['p'],g['f'];expect(f).to_be_enabled();f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            p.get_by_role('button',name='Send',exact=True).click()
        assert got.value.ok,line
        d=got.value.json();expect(f).to_have_value('');expect(f).to_be_enabled()
        if pattern:assert pattern in d['narration'],(line,d['narration'])
        g['d']=d
        return d
    def resume(g):
        p,f=g['p'],g['f'];p.reload()
        shelf=p.get_by_role('button',name='Your games',exact=True)
        expect(f.or_(shelf).first).to_be_visible()
        if not f.is_visible():
            shelf.click()
            p.get_by_role('button',name='Continue '+('Path of the Sunheart' if g['world']=='h-fire' else 'Path of the Hollow Star'),exact=True).click()
        expect(f).to_be_enabled()
        assert p.evaluate("key=>localStorage.getItem(key)",'irm-v1-key-'+g['world'])==g['key']
    cases=[]
    for mode,world in [('unknown','h'),('confirmed','h'),('fire','h-fire')]:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        p=ctx.new_page();errors=[];p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'world':world,'key':p.evaluate("key=>localStorage.getItem(key)",'irm-v1-key-'+world)}
        send(g,'Investigate my spirit roots')
        if mode=='confirmed':
            for line in ['Investigate my spirit roots','Go to Sect Archive','Read folio seven in the Sect Archive']:send(g,line)
            assert g['d']['state']['spiritRoot']['confirmed']
        if mode=='fire':send(g,'Cultivate')
        cases.append((mode,g))
    print('BEFORE_READY',flush=True)
    for i in range(150):
        try:
            if cases[0][1]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('candidate unavailable')
    for mode,g in cases:
        old=g['d']['state'];resume(g)
        d=send(g,'Compare spirit roots','Fire · High Grade')
        if mode=='confirmed':
            assert 'Void · Ancient Grade' in d['narration']
            d=send(g,'Compare my root with Fire','Void · Ancient Grade')
        elif mode=='unknown':
            assert 'Void' not in d['narration'] and 'Ancient Grade' not in d['narration']
            d=send(g,'Compare my root with Fire','not confirmed yet')
        else:d=send(g,'Compare my root with Fire','same root')
        for k in ['turn','stats','clues','inventory','quests','memory','relationships','rootPath','spiritRoot','progression']:
            assert old.get(k)==d['state'].get(k),(mode,k,old.get(k),d['state'].get(k))
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(mode,'legacy .31 state preserved',flush=True)
