"""Resume actual old Horror evidence progress without adding a plan automatically."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(setting):
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base)
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        btn('New game').click()
        p.locator('#create-adventure select[name=genre]').select_option('Horror')
        p.get_by_label('Setting',exact=True).fill(setting)
        p.get_by_label('Hero',exact=True).fill('Ren')
        p.get_by_label('Companion (optional)').fill('Tess')
        p.get_by_label('Goal (optional)',exact=True).fill('learn to fly')
        btn('Create adventure').click()
        expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        world=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        return {'ctx':ctx,'page':p,'btn':btn,'setting':setting,'world':world,'key':key}
    def send(s,line=None,control=None):
        p=s['page'];field=p.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        if control is None:
            if line is None:control=p.locator('.sug .pick').first
            else:field.fill(line);control=s['btn']('Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,(line,got.value.status)
        expect(field).to_have_value('')
        return got.value.json()
    def resume(s):
        p=s['page'];p.goto(base);field=p.get_by_role('textbox',name='Your message')
        expect(field.or_(s['btn']('Your games')).first).to_be_visible()
        if not field.is_visible():
            s['btn']('Your games').click();s['btn']('Continue '+s['setting']).click()
        expect(field).to_be_enabled()
        assert s['page'].evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",s['world'])==s['key']
    active=start('Old Amber House')
    for _ in range(8):
        d=send(active)
        if len(d['state']['clues'])==4:break
    old=d['state'];assert len(old['clues'])==4 and not old.get('ending')
    completed=start('Old Jade House')
    for _ in range(10):
        d=send(completed)
        if d['state'].get('ending'):break
    finished=d['state'];assert finished['ending']['id']=='a'
    print('BEFORE_READY',flush=True)
    for _ in range(120):
        try:
            if active['ctx'].request.get(base+'/api/health',timeout=2000).json()['version']==target:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('No upgrade')
    resume(active);resume(completed)
    choice='Copy the ritual warning'
    expect(active['btn'](choice)).to_be_visible()
    d=send(active,'Show my cellar preparation')
    assert 'one turn' in d['narration']
    for field in ['stats','clues','turn','progression','quests','memory','characterMemory']:
        assert d['state'].get(field)==old.get(field),field
    assert d['state']['inventory']==old['inventory']+[{'name':'Bargain journal','qty':1}]
    assert 'horrorPreparation' not in d['state']
    assert not completed['btn'](choice).is_visible()
    d=send(completed,'Show my cellar preparation')
    assert 'chapter has ended' in d['narration']
    for field in ['stats','clues','turn','progression','quests','memory','inventory','characterMemory','ending']:
        assert d['state'].get(field)==finished.get(field),field
    assert 'horrorPreparation' not in d['state']
    d=send(active,control=active['btn'](choice))
    assert d['state']['horrorPreparation']=='warning'
    assert len(d['state']['clues'])==4 and d['state']['turn']==old['turn']+1
    assert d['state']['inventory']==old['inventory']+[{'name':'Bargain journal','qty':1},{'name':'Ritual warning copy','qty':1}]
    active['page'].reload()
    expect(active['page'].get_by_role('textbox',name='Your message')).to_be_enabled()
    d=send(active,'Why?');assert 'not the bargain itself' in d['narration']
    for _ in range(6):
        if len(d['state']['clues'])==4:break
        d=send(active)
    assert len(d['state']['clues'])==4
    d=send(active,control=active['btn'](d['director']['options'][1]))
    assert d['state']['ending']['id']=='b' and 'folded warning beside the intact journal' in d['narration']
    assert 'not tracked' in d['narration']
    final=d['state'];d=send(active,'Did we burn the journal?')
    assert 'intact' in d['narration'] and d['state']==final
    assert 'not the original bargain' in send(active,'Do I have the warning copy?')['narration']
    d=send(completed,'Do I have the journal?')
    assert 'burned' in d['narration'] and d['state']['inventory']==finished['inventory']
    active['ctx'].close();completed['ctx'].close()
print('iPhone WebKit: .31 active and completed Horror cases preserved; new warning copy and distinct ending verified')
