"""Mobile guest, saved personal topic versus older plot topic; optional v0.9.31 migration."""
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
    def resume(g):
        p,f=g['p'],g['f'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():
            btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
    for custom in [False,True]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'errors':errors}
        if custom:
            p.goto(base);btn(g,'New game').click();p.locator('#create-adventure select[name=genre]').select_option('Isekai')
            g['title']='Amber Gate';p.get_by_label('Setting',exact=True).fill(g['title'])
            p.get_by_label('Hero',exact=True).fill('Ren');p.get_by_label('Companion (optional)').fill('Tess')
            btn(g,'Create adventure').click();expect(g['f']).to_be_enabled()
            g['id']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
            g['npc']='Tess';g['prompt']='Ask Tess about joining the guild'
        else:
            g['id']='p1';g['title']='Letters at Maple Academy';p.goto(base+'/?play=p1');expect(g['f']).to_be_enabled()
            g['npc']='Mina';g['prompt']='Ask Mina about the letters'
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])
        g['old']=send(g,'Tell '+g['npc']+' my name is Arin')['state'];games.append(g)
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g in games:
        resume(g);npc=g['npc']
        d=send(g,'Ask '+npc+' what my name is')
        assert d['state']['characterMemory']==g['old']['characterMemory'] and 'Arin' in d['narration']
        older=send(g,g['prompt']);oldTopic=older['state']['conversation']['topic']
        d=send(g,'Tell '+npc+' my goal is to learn music')
        snapshot=d['state'];assert snapshot['conversation']['topic']=='personal-memory:goal'
        resume(g)
        for phrase in ['Why?','Ask what it means']:
            d=send(g,phrase);assert 'learn music' in d['narration'] and d['state']==snapshot
        d=send(g,'Ask '+npc+' what my name is');assert 'Arin' in d['narration']
        resume(g);d=send(g,'Ask them why');assert 'know you as Arin' in d['narration']
        d=send(g,'Ask '+npc+' what my goal is');assert 'learn music' in d['narration']
        d=send(g,g['prompt']);assert d['state']['conversation']['topic']==oldTopic
        d=send(g,'Tell '+npc+' to forget my goal');forgotten=d['state']
        resume(g);d=send(g,'Why?');assert 'has been forgotten' in d['narration'] and 'learn music' not in d['narration'] and d['state']==forgotten
        d=send(g,'Ask '+npc+' what should we do next');assert d['state']['conversation'].get('topic')!='personal-memory:goal'
        d=send(g,'Why?');assert 'has been forgotten' not in d['narration']
        d=send(g,g['prompt']);assert d['state']['conversation']['topic']==oldTopic
        d=send(g,'Why?');assert 'learn music' not in d['narration']
        for field in ['turn','clues','stats','inventory','quests']:
            assert d['state'][field]==g['old'][field],field
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['title']+': personal memory and story context independent after reload',flush=True)
