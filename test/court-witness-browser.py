"""Historical witness consent, accurate observations, endings and real .31 saves."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
invite='Invite the witness to speak at court'
seal='Keep the witness account private'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,n):return g['page'].get_by_role('button',name=n,exact=True)
    def send(g,line=None,control=None):
        p=g['page'];f=g['field'];expect(f).to_be_enabled()
        if control is None:f.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as reply:control.click()
        assert reply.value.ok,line
        expect(f).to_have_value('')
        d=reply.value.json();g['d']=d;return d
    def resume(g):
        p=g['page'];f=g['field'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
    def journal(g,expected):
        p=g['page'];btn(g,'Game menu').click()
        panel=p.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text(expected)
        with p.expect_download() as got:btn(g,'Download story journal').click()
        assert 'Court witness: '+expected in Path(got.value.path()).read_text()
        btn(g,'Close').click()
    def start(i,complete=False):
        title='Jade Silk Court '+str(i)
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True);p=ctx.new_page()
        g={'ctx':ctx,'page':p,'title':title,'field':p.get_by_role('textbox',name='Your message')}
        p.goto(base);btn(g,'New game').click();p.locator('#create-adventure select[name=genre]').select_option('Historical')
        p.get_by_label('Setting',exact=True).fill(title);p.get_by_label('Hero',exact=True).fill('Ari')
        p.get_by_label('Companion (optional)').fill('Tess');btn(g,'Create adventure').click();expect(g['field']).to_be_enabled()
        g['id']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])
        if not upgrade:
            d=send(g,'What does the sleeve prove?')
            assert 'not established' in d['narration'] and d['state']['turn']==0
        for _ in range(8):
            d=send(g,control=p.locator('.sug .pick').first)
            if len(d['state']['clues'])==3:break
        assert len(d['state']['clues'])==3
        if complete:
            for _ in range(8):
                if d['state'].get('ending'):break
                d=send(g,control=p.locator('.sug .pick').first)
            assert d['state'].get('ending')
        return g
    cases=[('public','a'),('public','b'),('private','a'),('private','b'),('none','a'),('none','b')]
    if upgrade:cases=[('public','b'),('private','a'),('completed','a')]
    games=[(start(i,path=='completed'),path,end) for i,(path,end) in enumerate(cases)]
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,path,end in games:
        before=g['d']['state'];p=g['page'];resume(g)
        d=send(g,'Show my witness plan')
        for k in ['turn','stats','clues','quests','inventory','progression','memory']:assert d['state'].get(k)==before.get(k),k
        if path=='completed':
            assert d['state']['ending']==before['ending'] and 'courtWitnessPlan' not in d['state']
            g['ctx'].close();print('Completed .31 save retained without invented hearing consent',flush=True);continue
        expect(btn(g,invite)).to_be_visible();expect(btn(g,seal)).to_be_visible()
        d=send(g,'What does the sleeve prove?');assert 'not who wore it' in d['narration']
        d=send(g,'Ask the court witness about the hearing');assert 'cross the gallery tomorrow' in d['narration']
        resume(g);d=send(g,'Why?');assert 'did not see who wore it' in d['narration']
        if path!='none':
            old=d['state'];d=send(g,control=btn(g,invite if path=='public' else seal))
            assert d['state']['courtWitnessPlan']==path and d['state']['turn']==old['turn']+1
            assert d['state']['stats']==old['stats'] and d['state']['clues']==old['clues']
            item='Witness hearing consent' if path=='public' else 'Sealed witness account'
            assert sum(i['qty'] for i in d['state']['inventory'] if i['name']==item)==1
            resume(g);d=send(g,'Why?');assert ('only what I know' if path=='public' else 'not read aloud') in d['narration']
            d=send(g,seal if path=='public' else invite);assert 'already agreed' in d['narration']
            assert d['state']['turn']==old['turn']+1
            journal(g,'Witness agreed to identify the household silk, not its wearer.' if path=='public' else 'Sealed witness account for private audience only.')
        for _ in range(8):
            if len(d['state']['clues'])==4:break
            d=send(g,control=btn(g,d['director']['options'][0]))
        before=d['state'];d=send(g,control=btn(g,d['director']['options'][0 if end=='a' else 1]))
        assert d['state']['ending']['id']==end and d['state']['turn']==before['turn']+1
        assert d['state']['location']==('Palace Gallery' if end=='a' else 'Garden Pavilion')
        assert d['state']['clues']==before['clues']
        if path=='public':assert ('chooses to speak before the court' if end=='a' else 'chooses to speak in private') in d['narration']
        if path=='private':assert ('sealed account stays closed' if end=='a' else 'Emperor receives the sealed account') in d['narration']
        resume(g);d=send(g,'Show my witness plan');assert 'chapter has ended' in d['narration']
        g['ctx'].close();print(path+' '+end+': observation, consent, reload, journal and ending passed',flush=True)
