"""Actual recent story evidence gets a meaningful clarification after reload and upgrade."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,label):return g['p'].get_by_role('button',name=label,exact=True)
    def send(g,line=None,control=None):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if control is None:f.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        return got.value.json()
    for world,phrase in [('p8','concentrated at one tree'),('p13','links Toma’s disappearance'),('p2','more than one pair')]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'errors':errors,'id':world,'phrase':phrase}
        p.goto(base+'/?play='+world);expect(g['f']).to_be_enabled()
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        d=send(g,control=p.locator('.sug .pick').first);assert len(d['state']['clues'])==1
        g['old']=d['state']
        # v0.9.31 did not offer this reminder yet. A new save uses it
        # explicitly; old public saves retain their actual original record.
        if not upgrade:
            d=send(g,'What did we just find?')
            assert g['old']['clues'][0] in d['narration'] and d['state']==g['old']
            assert 'Clue 1 —' in d['narration']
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
        p,f=g['p'],g['f'];p.reload();expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
        d=send(g,'What does that mean?');s=d['state']
        for k in ['turn','stats','clues','inventory','progression','quests']:assert s[k]==g['old'][k],k
        if upgrade and 'Original record' in d['narration']:
            assert g['old']['clues'][0] in d['narration'] and 'Review updated scene' in d['narration']
        else:assert g['phrase'].lower() in d['narration'].lower(),d['narration']
        assert 'Clue 1 —' in d['narration']
        p.reload();expect(f).to_be_enabled()
        again=send(g,'Ask what it means');assert 'Clue 1 —' in again['narration'] and again['state']==s
        for i in range(3):
            while len(d['state']['clues'])<=i+1:d=send(g,control=p.locator('.sug .pick').first)
            before=d['state']
            d=send(g,'What does that mean?');assert 'Clue '+str(i+2)+' —' in d['narration'] and d['state']==before
            assert 'No new evidence or time spent' in d['narration']
        d=send(g,'Review clue 1');d=send(g,'What does that mean?');assert 'Clue 1 —' in d['narration']
        before=d['state']
        d=send(g,'Remind me of my latest clue');assert 'Clue 4 —' in d['narration'] and d['state']==before
        p.reload();expect(f).to_be_enabled()
        d=send(g,'What does that mean?');assert 'Clue 4 —' in d['narration'] and d['state']==before
        d=send(g,'Look around');d=send(g,'What does that mean?');assert not d['narration'].startswith('**Clue 1 —')
        assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['id']+': all four earned clue clarifications, reload and original record passed',flush=True)
