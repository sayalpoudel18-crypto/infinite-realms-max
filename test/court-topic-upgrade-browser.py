"""Resume actual .31 court clue and conversation saves on the candidate."""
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
        expect(f).to_have_value('');expect(f).to_be_enabled()
        d=got.value.json()
        if pattern:assert pattern in d['narration'],(line,d['narration'])
        g['d']=d
        return d
    def resume(g):
        p,f=g['p'],g['f'];p.reload()
        games=p.get_by_role('button',name='Your games',exact=True)
        expect(f.or_(games).first).to_be_visible()
        if not f.is_visible():
            games.click()
            p.get_by_role('button',name='Continue The Villainess Refuses the Ending',exact=True).click()
        expect(f).to_be_enabled()
        assert p.evaluate("localStorage.getItem('irm-v1-key-v')")==g['key']
    cases=[]
    for mode in ('clue','dialogue'):
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        p=ctx.new_page();errs=[];p.on('pageerror',lambda e,errs=errs:errs.append(str(e)))
        p.goto(base+'/?play=v')
        f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'key':p.evaluate("localStorage.getItem('irm-v1-key-v')"),'errors':errs}
        send(g,'Inspect the engagement contract')
        if mode=='dialogue':
            send(g,'Keep Odile out of it')
            send(g,'Compare the signature ink')
            send(g,'Go to Ballroom Gallery')
            send(g,'Ask Voss about the contract','contract reached your study')
        cases.append((g,mode))
    print('BEFORE_READY',flush=True)
    for i in range(160):
        try:
            if cases[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('upgrade not started')
    for g,mode in cases:
        old=g['d']['state'];resume(g)
        if mode=='clue':
            d=send(g,'What does that mean?','did not come from the Crown')
            resume(g);d=send(g,'Ask what it means','did not come from the Crown')
            d=send(g,'Ask Odile about the seal','shallow notch')
        else:
            d=send(g,'Can you explain that?','A hearing is easier')
            d=send(g,'Ask him about the ink','iron-gall')
            resume(g);d=send(g,'Can you explain that?','ink does not identify the hand')
            d=send(g,'Ask him about the land deeds','haven’t checked the land deeds')
        for k in ('turn','stats','clues','inventory','ending','quests','discovered','relationships','odileWitness','memory'):
            assert d['state'].get(k)==old.get(k),k
        assert not g['errors'],g['errors'];g['ctx'].close()
        print('Legacy .31',mode,'preserved',flush=True)
