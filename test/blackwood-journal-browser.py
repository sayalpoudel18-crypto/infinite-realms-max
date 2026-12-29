"""Physical evidence follows the saved Blackwood choice, including older saves."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    cases=[(None,0,True),(None,1,True),(None,1,False)] if upgrade else [
        ('Count the steps with Wynn',0,False),('Let Wynn lead with the lantern',1,False),(None,0,False)]
    games=[]
    for plan,end,already in cases:
        ctx=browser.new_context(accept_downloads=True,**pw.devices['iPhone 13'])
        p=ctx.new_page();errors=[];p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play=p14')
        f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled(timeout=20000)
        games.append(dict(ctx=ctx,p=p,f=f,errors=errors,plan=plan,end=end,already=already))
    def btn(g,name):return g['p'].get_by_role('button',name=name,exact=True)
    def send(g,line=None,button=None):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if button is None:f.fill(line);button=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:button.click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=got.value.json();return g['d']
    def ask(g,line,phrase):
        before=g['d']['state'];d=send(g,line)
        assert phrase in d['narration'],(line,d['narration'])
        assert d['state']==before and not d['resolved'],line
    def reload(g):
        g['p'].reload()
        expect(g['f'].or_(btn(g,'Your games')).first).to_be_visible(timeout=20000)
        if not g['f'].is_visible():
            btn(g,'Your games').click();btn(g,'Continue The House Below').click()
        expect(g['f']).to_be_enabled()
    def finish(g):
        d=send(g,button=g['p'].locator('.sug .pick').nth(g['end']))
        assert d['state']['ending']['id']==('a' if g['end']==0 else 'b')
    for g in games:
        if not upgrade:
            d=send(g,'Do I have the journal?');assert 'not found the physical journal' in d['narration'] and d['state']['turn']==0
        for _ in range(10):
            result=send(g,button=g['p'].locator('.sug .pick').first)
            if len(result['state']['clues'])==2 and g['plan']:send(g,button=btn(g,g['plan']))
            if len(result['state']['clues'])==4:break
        assert len(g['d']['state']['clues'])==4
        if g['already']:finish(g)
        g['old']=g['d']['state']
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(180):
            try:
                if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('No upgrade')
    for g in games:
        reload(g)
        d=send(g,'Do I have the journal?')
        phrase='burned' if g['already'] and g['end']==0 else 'intact'
        assert phrase in d['narration']
        for k in ['turn','stats','clues','quests','progression','ending','wynnSupport']:
            assert d['state'].get(k)==g['old'].get(k),k
        if not g['already']:finish(g)
        expected='intact' if g['end'] else 'burned'
        d=send(g,'Did we burn the journal?')
        assert expected in d['narration']
        ask(g,'Show my stats','HP');reload(g);ask(g,'Do I still have it?',expected)
        expected_items=[{'name':'Bargain journal','qty':1}] if g['end'] else []
        assert [i for i in g['d']['state']['inventory'] if i['name']=='Bargain journal']==expected_items
        btn(g,'Game menu').click()
        panel=g['p'].locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text(g['d']['director']['blackwoodRecord']['journal'])
        with g['p'].expect_download() as dl:btn(g,'Download story journal').click()
        assert 'Bargain journal: '+g['d']['director']['blackwoodRecord']['journal'] in Path(dl.value.path()).read_text()
        assert not g['errors'],g['errors']
        assert g['p'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        g['ctx'].close();print(('migrated' if upgrade else 'fresh'),g['plan'],g['end'],'custody, clues and no-cost recall passed',flush=True)
