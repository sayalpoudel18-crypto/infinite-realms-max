"""Goal-based technique advice is read-only and uses actual current costs."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134')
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
    for world in ['h-fire','h-dual','h-wood']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'errors':errors,'world':world}
        p.goto(base+'/?play='+world);expect(g['f']).to_be_enabled()
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        d=send(g,'Inspect the pillar');g['old']=d['state'];games.append(g)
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
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
        d=send(g,'Which technique is strongest?')
        assert 'not a damage ranking' in d['narration'] and not d['resolved']
        for k in ['turn','stats','clues','inventory','quests','progression']:assert d['state'][k]==g['old'][k],k
        before=d['state']
        d=send(g,'Which technique is best for XP?')
        assert d['state']==before
        if g['world']!='h-wood':
            assert 'Ember Thread' in d['narration'] and '2 XP' in d['narration']
            skill=next(t for t in d['state']['cultivation']['techniques'] if t['name']=='Ember Thread')
            p.reload();expect(f).to_be_enabled()
            d=send(g,'How much does it cost?')
            assert 'Ember Thread' in d['narration'] and str(skill['qi'])+' Qi' in d['narration'] and d['state']==before
            d=send(g,'Use Ember Thread')
            assert d['state']['turn']==before['turn']+1 and d['state']['stats']['qi']==before['stats']['qi']-skill['qi']
        else:
            assert 'No XP technique is unlocked yet' in d['narration'] and 'Jade Lattice' in d['narration']
            d=send(g,'Best technique for healing');assert 'HP is already full' in d['narration'] and d['state']==before
        if g['world']=='h-dual':
            d=send(g,'Best technique for defense');assert 'Stillwater Veil' in d['narration']
        else:
            d=send(g,'Best technique for defense');assert 'no shield technique' in d['narration']
        assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close();print(g['world']+': goal advice, actual cost and reload passed',flush=True)
