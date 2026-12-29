"""Actual mobile guest dialogue uses the saved name and goal without leaking others' facts."""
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
    for genre in ['Fantasy','Isekai']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'errors':errors,'title':'Amber Gate '+genre}
        p.goto(base);btn(g,'New game').click();p.locator('#create-adventure select[name=genre]').select_option(genre)
        p.get_by_label('Setting',exact=True).fill(g['title'])
        p.get_by_label('Hero',exact=True).fill('Ren');p.get_by_label('Companion (optional)').fill('Tess')
        p.get_by_label('Goal (optional)').fill('find my sister')
        btn(g,'Create adventure').click();expect(g['f']).to_be_enabled()
        g['id']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])
        send(g,'Tell Tess my name is Arin')
        g['old']=send(g,'Tell Tess my goal is to find my sister')['state']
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
        resume(g);d=send(g,'Ask Tess what my name is');assert 'Arin' in d['narration']
        assert d['state']['characterMemory']==g['old']['characterMemory']
        for field in ['turn','clues','stats','inventory','quests']:
            assert d['state'][field]==g['old'][field],field
        send(g,'Narrator, remember my name is Secret')
        send(g,'Narrator, remember my goal is to become immortal')
        for prompt in ['Ask Tess about the weather','Ask my companion about the weather']:
            d=send(g,prompt);assert 'with you, Arin' in d['narration'] and 'Secret' not in d['narration']
        resume(g)
        for prompt in ['Ask Tess about my goal','Ask her for advice on my goal','Ask my companion for help with my goal']:
            d=send(g,prompt);assert 'find my sister' in d['narration'] and 'can’t promise this case will achieve it' in d['narration']
            assert 'immortal' not in d['narration'] and not d['resolved']
        send(g,'Tell Tess to forget my name');send(g,'Tell Tess to forget my goal');resume(g)
        d=send(g,'Ask Tess about the weather');assert 'with you, Ren' in d['narration'] and 'Arin' not in d['narration'] and 'Secret' not in d['narration']
        d=send(g,'Ask Tess about my goal');assert 'haven’t shared' in d['narration'] and 'find my sister' not in d['narration'] and 'immortal' not in d['narration']
        for field in ['turn','clues','stats','inventory','quests']:
            assert d['state'][field]==g['old'][field],field
        assert d['state']['characterMemory']['facts']['actor:Narrator']['name']=='Secret'
        assert g['p'].evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['title']+': saved name and personal aim, narrator privacy, forget and reload passed',flush=True)
