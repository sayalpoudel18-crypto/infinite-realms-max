"""Actual v0.9.31 custom and preset saves beyond turn eight upgrade without restart."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,n):return g['p'].get_by_role('button',name=n,exact=True)
    def send(g,line,tap=False):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn(g,line if tap else 'Send').click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=got.value.json();return g['d']
    for world,title,places,first in [(None,'Quiet Crossing',['Old Library','Market Square'],'Search the stalls in the Market Square'),('p1','Letters at Maple Academy',['Rooftop','Courtyard'],'Search the courtyard for dropped letters')]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'title':title,'errors':errors}
        p.goto(base+('/?play='+world if world else '/'))
        if not world:
            btn(g,'New game').click();p.locator('#create-adventure select[name=genre]').select_option('Fantasy')
            p.get_by_label('Setting',exact=True).fill(title);p.get_by_label('Hero',exact=True).fill('Arin')
            p.get_by_label('Companion (optional)').fill('Iris');p.get_by_label('Goal (optional)').fill('Learn a new skill')
            btn(g,'Create adventure').click()
        expect(g['f']).to_be_enabled()
        if not world:world=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        g['world']=world;g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        send(g,first)
        for i in range(9):send(g,'Go to '+places[i%2])
        old=g['d']['state'];assert old['turn']>=9 and len(old['clues'])==1 and not old.get('ending'),old
        g['old']=old;games.append(g)
    print('BEFORE_READY',flush=True)
    for i in range(180):
        try:
            if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('upgrade not started')
    for g in games:
        p,f=g['p'],g['f'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled();assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
        d=send(g,'Did I run out of time?');old=g['old']
        for k in ['turn','stats','clues','inventory','progression','quests','memory']:assert d['state'][k]==old[k],k
        assert 'no turn limit' in d['narration'] and '1/4 clues' in d['narration']
        btn(g,'Game menu').click();panel=p.locator('[data-panel="story"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel.locator('#story-time')).to_contain_text(str(old['turn'])+' story turns taken')
        btn(g,'Close').click()
        for _ in range(14):
            if d['state'].get('ending'):break
            d=send(g,d['director']['options'][0],tap=True)
        assert d['state'].get('ending') and len(d['state']['clues'])==4 and d['state']['clues'][0]==old['clues'][0]
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not g['errors'],g['errors']
        print(g['title'],'actual .31 after turn eight, state kept and ending reached',flush=True)
        g['ctx'].close()
