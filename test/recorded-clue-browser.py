"""Actual mobile clue replay, title labels, export, and old preset records."""
import os,time,secrets
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(world=None,genre=None):
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
        p=ctx.new_page();p.goto(base+('/?play='+world if world else '/'))
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        ident={}
        if genre:
            custom={'genre':genre,'setting':'Amber Records','hero':'Arin','companion':'Tess','goal':''}
            btn('New game').click()
            p.locator('#create-adventure select[name=genre]').select_option(genre)
            p.get_by_label('Setting',exact=True).fill(custom['setting'])
            p.get_by_label('Hero',exact=True).fill(custom['hero'])
            p.get_by_label('Companion (optional)').fill(custom['companion'])
            btn('Create adventure').click()
            expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
            ident['custom']=custom
            world=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        ident.update(world=world,key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world))
        d=ctx.request.post(base+'/api/campaign',data=ident).json()
        return {'ctx':ctx,'p':p,'btn':btn,'field':field,'id':ident,'d':d,'title':genre or world}
    def advance(g,cmd):
        r=g['ctx'].request.post(base+'/api/story',data={**g['id'],'revision':g['d']['revision'],'requestId':secrets.token_hex(16),'message':cmd})
        assert r.ok;g['d']=r.json();return g['d']
    def send(g,cmd):
        p=g['p'];f=g['field'];expect(f).to_be_enabled();f.fill(cmd)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:g['btn']('Send').click()
        assert got.value.ok;expect(f).to_have_value('');g['d']=got.value.json();return g['d']
    def resume(g):
        p=g['p'];p.reload();f=g['field'];expect(f.or_(g['btn']('Your games')).first).to_be_visible()
        if not f.is_visible():
            g['btn']('Your games').click()
            g['btn']('Continue '+g['id']['custom']['setting']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id']['world'])==g['id']['key']
    sessions=[]
    for args in [{'world':'t'},{'world':'p10'},{'genre':'Isekai'},{'genre':'Mystery'}]:
        g=start(**args)
        for _ in range(8):
            if len(g['d']['state']['clues'])==2:break
            advance(g,g['d']['director']['options'][0])
        assert len(g['d']['state']['clues'])==2
        sessions.append((g,g['d']['state']))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for _ in range(160):
            try:
                if sessions[0][0]['ctx'].request.get(base+'/api/health',timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,before in sessions:
        resume(g)
        p=g['p'];ctx=g['ctx'];btn=g['btn']
        d=send(g,'Review clue 1')
        assert before['clues'][0] in d['narration'] and before['clues'][1] not in d['narration']
        for k in ['clues','turn','stats','memory','inventory','quests','progression']:
            assert d['state'][k]==before[k],(g['title'],k)
        records=d['director']['evidenceRecords']
        assert len(records)==2
        if upgrade and g['title']=='p10':assert records[0]['title']=='Original record'
        else:assert records[0]['title']!='Original record'
        d=send(g,'Review clue 3')
        assert 'not been recorded' in d['narration'] and d['state']['turn']==before['turn']
        btn('Game menu').click();panel=p.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        for i,record in enumerate(records):
            expect(panel.locator('ol.journal li').nth(i)).to_contain_text(record['title'])
            expect(panel.locator('ol.journal li').nth(i)).to_contain_text(before['clues'][i])
        expect(panel).to_contain_text('Review clue 1')
        with p.expect_download() as got:btn('Download story journal').click()
        journal=Path(got.value.path()).read_text()
        assert 'Clue 1 — '+records[0]['title'] in journal
        assert before['clues'][0] in journal and before['clues'][1] in journal
        btn('Close').click()
        d=send(g,'Review clue #2')
        assert before['clues'][1] in d['narration'] and before['clues'][0] not in d['narration']
        assert d['state']['turn']==before['turn']
        for _ in range(10):
            if d['state'].get('ending'):break
            d=send(g,d['director']['options'][0])
        assert d['state'].get('ending'),(g['title'],d['narration'])
        snapshot=d['state'];d=send(g,'Review clue 1')
        assert d['state']==snapshot and before['clues'][0] in d['narration']
        ctx.close();print(g['title']+': journal, exact records, export and completed review passed',flush=True)
