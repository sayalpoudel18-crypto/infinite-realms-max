"""Migrate existing prepared and completed Horror saves without inventing copies."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,name):return g['p'].get_by_role('button',name=name,exact=True)
    def send(g,line=None,control=None):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if control is None:
            if line is None:control=p.locator('.sug .pick').first
            else:f.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,line;expect(f).to_have_value('')
        g['d']=got.value.json();return g['d']
    for i,(plan,end) in enumerate([('warning',None),('warning',0),('signal',1)]):
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base)
        f=p.get_by_role('textbox',name='Your message');g=dict(ctx=ctx,p=p,f=f,plan=plan,end=end,title='Saved Copper House '+str(i))
        btn(g,'New game').click()
        p.locator('#create-adventure select[name=genre]').select_option('Horror')
        p.get_by_label('Setting',exact=True).fill(g['title']);p.get_by_label('Hero',exact=True).fill('Ren')
        p.get_by_label('Companion (optional)').fill('Tess')
        btn(g,'Create adventure').click();expect(f).to_be_enabled()
        g['world']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])
        for _ in range(10):
            d=send(g)
            if len(d['state']['clues'])==4:break
        assert len(d['state']['clues'])==4
        send(g,control=btn(g,'Copy the ritual warning' if plan=='warning' else 'Agree on a retreat signal'))
        if end is not None:send(g,control=p.locator('.sug .pick').nth(end))
        g['old']=g['d']['state'];games.append(g)
        assert not any(i['name']=='Bargain journal' for i in g['old']['inventory'])
    print('BEFORE_READY',flush=True)
    for _ in range(120):
        try:
            if games[0]['ctx'].request.get(base+'/api/health',timeout=2000).json()['version']==target:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('No upgrade')
    for g in games:
        p,f=g['p'],g['f'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
        d=send(g,'Do I have the original journal?')
        for k in ['turn','stats','clues','quests','memory','ending','horrorPreparation','progression']:
            assert d['state'].get(k)==g['old'].get(k),k
        extra=[] if g['end']==0 else [{'name':'Bargain journal','qty':1}]
        assert d['state']['inventory']==g['old']['inventory']+extra
        assert ('burned' if g['end']==0 else 'intact') in d['narration']
        snapshot=d['state'];d=send(g,'Do I have the warning copy?')
        assert ('not the original bargain' if g['plan']=='warning' else 'No separate warning copy') in d['narration'] and d['state']==snapshot
        if g['end'] is None:
            d=send(g,control=btn(g,d['director']['options'][0]))
            assert d['state']['ending']['id']=='a'
            assert d['state']['inventory']==g['old']['inventory']
        g['ctx'].close();print(g['plan'],g['end'],'exact old state and correct journal custody',flush=True)
