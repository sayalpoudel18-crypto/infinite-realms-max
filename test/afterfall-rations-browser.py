"""Guest iPhone WebKit: inventory use, optional gifts and real old saves."""
import os,time
from pathlib import Path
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
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("localStorage.getItem('irm-v1-key-a')")==g['key']
    def panel(g,n):
        p=g['page'];btn(g,'Game menu').click();box=p.locator('[data-panel="inventory"]')
        if box.get_attribute('open') is None:box.locator('summary').click()
        expect(box).to_contain_text('Flashlight ×1')
        if n:expect(box).to_contain_text('Ration Pack ×'+str(n))
        else:expect(box).not_to_contain_text('Ration Pack')
        journal=p.locator('[data-panel="journal"]')
        if journal.get_attribute('open') is None:journal.locator('summary').click()
        with p.expect_download() as got:btn(g,'Download story journal').click()
        content=Path(got.value.path()).read_text().split('Carried inventory:',1)[1].split('\n\n',1)[0]
        assert ('Ration Pack ×'+str(n) in content) if n else ('Ration Pack' not in content)
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        btn(g,'Close').click()
    cases=[('none','salt'),('tomas','escape'),('rook','salt'),('both','escape')]
    games=[]
    for i,(plan,ending) in enumerate(cases):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device,accept_downloads=True);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play=a')
        g={'ctx':ctx,'page':p,'field':p.get_by_role('textbox',name='Your message'),'title':'Afterfall','errors':errors}
        expect(g['field']).to_be_enabled()
        g['key']=p.evaluate("localStorage.getItem('irm-v1-key-a')")
        send(g,'Listen to the recording of the voice')
        assert any(x['name']=='Ration Pack' and x['qty']==2 for x in g['d']['state']['inventory'])
        if upgrade and plan=='none':
            for line in ['Go to Sealed Gate','Examine the mud at the gate','Go to Ventilation Corridor','Inspect the vent grates','Go to Evacuation Shelter','Study the radio log','Go to Ventilation Corridor','Re-salt the clean vent grate']:send(g,line)
            assert g['d']['state']['ending']['id']=='salt'
        games.append((g,plan,ending))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,plan,ending in games:
        before=g['d']['state'];resume(g);d=send(g,'What is in my bag?')
        for name in ['turn','inventory','stats','clues','ending','quests','memory']:assert d['state'].get(name)==before.get(name),name
        assert 'Ration Pack ×2' in d['narration'];panel(g,2)
        if d['state'].get('ending'):
            assert 'has ended' in send(g,'Give Tomas a ration')['narration'];assert g['d']['state']['inventory']==before['inventory']
            g['ctx'].close();print('completed v0.9.31 untouched',flush=True);continue
        wanted=['Tomas','Rook'] if plan=='both' else [] if plan=='none' else [plan.title()]
        send(g,'Practice Rook’s hand signals')
        count=2
        for name in wanted:
            before=g['d']['state']
            assert 'your choice' in send(g,'Should I give '+name+' a ration?')['narration']
            assert g['d']['state']==before
            assert 'separate action' in send(g,'Give '+name+' a ration; Rest')['narration']
            assert g['d']['state']==before
            d=send(g,'Give '+name+' a ration',tap=(name=='Tomas'))
            count-=1
            assert d['state']['turn']==before['turn']+1 and d['state']['afterfallRations'][name.lower()]
            panel(g,count);resume(g)
            d=send(g,'Ask him why' if name=='Tomas' else 'Ask her why')
            assert ('keeping their share' if name=='Tomas' else 'empty post') in d['narration']
            before=d['state'];assert 'already received' in send(g,'Give '+name+' a ration')['narration']
            assert g['d']['state']==before
            d=send(g,'Do I have food?')
            assert ('Ration Pack ×'+str(count) if count else 'not carrying') in d['narration']
        for line in ['Go to Sealed Gate','Examine the mud at the gate','Go to Ventilation Corridor','Inspect the vent grates','Go to Evacuation Shelter','Study the radio log','Go to Ventilation Corridor']:send(g,line)
        d=send(g,'Lead the survivors out through the vent' if ending=='escape' else 'Re-salt the clean vent grate')
        assert d['state']['ending']['id']==ending
        assert ('Two people have fallen behind' if ending=='escape' else 'Rook gives the stop signal') in d['narration']
        if 'Tomas' in wanted:assert ('Tomas carries the ration' if ending=='escape' else 'Tomas divides the ration') in d['narration']
        if 'Rook' in wanted:assert ('Rook passes your ration' if ending=='escape' else 'Rook leaves your ration') in d['narration']
        resume(g);d=send(g,'Show my ration sharing');assert 'Still carrying: '+str(count)+' ration pack' in d['narration'];panel(g,count)
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(plan+': gift, inventory, reload, ending and guest isolation passed',flush=True)
