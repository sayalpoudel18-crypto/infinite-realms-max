"""Generated guardian preparations, inventory, two endings and old saves in WebKit."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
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
    def start(i,complete=False,end="a"):
        title='Silver Willow '+str(i)
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True);p=ctx.new_page()
        g={'ctx':ctx,'page':p,'title':title,'field':p.get_by_role('textbox',name='Your message')}
        p.goto(base);btn(g,'New game').click();p.locator('#create-adventure select[name=genre]').select_option('Supernatural')
        p.get_by_label('Setting',exact=True).fill(title);p.get_by_label('Hero',exact=True).fill('Arin')
        p.get_by_label('Companion (optional)').fill('Tess');btn(g,'Create adventure').click();expect(g['field']).to_be_enabled()
        g['id']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])
        if not upgrade:
            d=send(g,'Where did I get the charm?')
            assert 'No usable shrine charm' in d['narration'] and d['state']['turn']==0 and 'calm the guardian' not in d['narration']
        for _ in range(4):d=send(g,control=p.locator('.sug .pick').first)
        assert len(d['state']['clues'])==3
        if complete:
            for _ in range(12):
                if d['state'].get('ending'):break
                index=1 if end=='b' and len(d['state']['clues'])==4 else 0
                d=send(g,control=p.locator('.sug .pick').nth(index))
            assert d['state'].get('ending') and d['state']['ending']['id']==end
        return g
    cases=[('charm','a'),('charm','b'),('refuge','a'),('refuge','b'),('none','b')]
    if upgrade:cases=[('charm','b'),('refuge','a'),('completed','a'),('completed','b')]
    games=[(start(i,path=='completed',end),path,end) for i,(path,end) in enumerate(cases)]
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
        d=send(g,'Show my guardian plan')
        for k in ['turn','stats','clues','quests','inventory','progression','memory']:assert d['state'].get(k)==before.get(k),k
        if path=='completed':
            assert d['state']['ending']==before['ending'] and 'guardianPlan' not in d['state']
            old=d['state'];d=send(g,'Review the guardian case');assert d['state']==old
            assert ('guardian stayed quiet' if end=='a' else 'guardian lowered its head') in d['narration']
            assert ('culprit fled' if end=='a' else 'culprit’s plan collapsed') in d['narration']
            assert 'No capture, forced binding' in d['narration']
            g['ctx'].close();print('Completed .31 save retained without new preparation',flush=True);continue
        expect(btn(g,'Prepare a spare shrine charm')).to_be_visible();expect(btn(g,'Mark a quiet refuge')).to_be_visible()
        d=send(g,'Ask your companion about the guardian plan');assert 'Tess says' in d['narration']
        resume(g);d=send(g,'Why?');assert 'not a command to obey' in d['narration']
        if path!='none':
            old=d['state'];d=send(g,control=btn(g,'Prepare a spare shrine charm' if path=='charm' else 'Mark a quiet refuge'))
            assert d['state']['guardianPlan']==path and d['state']['turn']==old['turn']+1
            assert d['state']['stats']==old['stats'] and d['state']['clues']==old['clues']
            assert sum(i['qty'] for i in d['state']['inventory'] if i['name']=='Prepared shrine charm')==(1 if path=='charm' else 0)
            resume(g);d=send(g,'Mark a quiet refuge');assert 'already chose' in d['narration']
            assert d['state']['turn']==old['turn']+1
            btn(g,'Game menu').click();journal=p.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            expect(journal).to_contain_text('Guardian plan')
            with p.expect_download() as got:btn(g,'Download story journal').click()
            content=Path(got.value.path()).read_text()
            assert 'Guardian plan:' in content
            assert ('Prepared shrine charm held' if path=='charm' else 'Quiet refuge marked') in content
            btn(g,'Close').click()
        for _ in range(8):
            if len(d['state']['clues'])==4:break
            d=send(g,control=btn(g,d['director']['options'][0]))
        before=d['state']
        d=send(g,'Bind the guardian with the charm');assert d['state']==before and 'No capture, forced binding' in d['narration']
        d=send(g,control=btn(g,d['director']['options'][0 if end=='a' else 1]))
        assert d['state']['ending']['id']==end and d['state']['turn']==before['turn']+1
        assert d['state']['location']==('Village Shrine' if end=='a' else 'Forest Path')
        assert d['state']['clues']==before['clues'] and not any(i['name']=='Prepared shrine charm' for i in d['state']['inventory'])
        if path=='charm':assert 'prepared charm' in d['narration']
        if path=='refuge':assert 'quiet refuge' in d['narration']
        if path!='charm' and end=='b':assert 'spare charm' in d['narration']
        resume(g);d=send(g,'Show my guardian plan');assert 'chapter has ended' in d['narration']
        done=d['state'];d=send(g,'Review the guardian case');assert d['state']==done
        assert ('retreated unpursued' if end=='a' else 'chose to walk back') in d['narration']
        d=send(g,'What happened to the guardian?');assert d['state']==done
        resume(g);send(g,'Show my stats');d=send(g,'Is it mine?');assert d['state']==done and 'No capture, forced binding' in d['narration']
        btn(g,'Game menu').click();journal=p.locator('[data-panel="journal"]')
        if journal.get_attribute('open') is None:journal.locator('summary').click()
        expect(journal).to_contain_text('Guardian case record')
        with p.expect_download() as got:btn(g,'Download story journal').click()
        content=Path(got.value.path()).read_text();assert 'Binding: No capture, forced binding' in content
        g['ctx'].close();print(path+' '+end+': preparation, inventory, reload, journal and final location passed',flush=True)
