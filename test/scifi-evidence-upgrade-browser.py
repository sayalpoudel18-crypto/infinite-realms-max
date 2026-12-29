"""Resume actual old Sci-Fi evidence progress without adding a plan automatically."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(setting):
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base)
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        btn('New game').click()
        p.locator('#create-adventure select[name=genre]').select_option('Sci-Fi')
        p.get_by_label('Setting',exact=True).fill(setting)
        p.get_by_label('Hero',exact=True).fill('Ren')
        p.get_by_label('Companion (optional)').fill('Tess')
        p.get_by_label('Goal (optional)',exact=True).fill('map distant stars')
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
    active=start('Old Amber Station')
    for _ in range(8):
        d=send(active)
        if len(d['state']['clues'])==4:break
    old=d['state'];assert len(old['clues'])==4 and not old.get('ending')
    completed=start('Old Jade Station')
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
    choice='Brief a neutral crew observer'
    expect(active['btn'](choice)).to_be_visible()
    d=send(active,'Show my evidence plan')
    assert 'one turn' in d['narration']
    for field in ['stats','clues','turn','progression','quests','memory','inventory','characterMemory']:
        assert d['state'].get(field)==old.get(field),field
    assert 'scifiEvidencePlan' not in d['state']
    assert not completed['btn'](choice).is_visible()
    d=send(completed,'Show my evidence plan')
    assert 'chapter has ended' in d['narration']
    for field in ['stats','clues','turn','progression','quests','memory','inventory','characterMemory','ending']:
        assert d['state'].get(field)==finished.get(field),field
    assert 'scifiEvidencePlan' not in d['state'] and 'scifiWitnessPlan' not in d['state']
    assert 'No witness presentation plan' in send(completed,'Review the witness plan')['narration']
    d=send(active,control=active['btn'](choice))
    assert d['state']['scifiEvidencePlan']=='observer'
    assert len(d['state']['clues'])==4 and d['state']['turn']==old['turn']+1
    assert d['state']['inventory']==old['inventory']+[{'name':'Crew observer note','qty':1}]
    active['page'].reload()
    expect(active['page'].get_by_role('textbox',name='Your message')).to_be_enabled()
    d=send(active,'Why?');assert 'here to agree' in d['narration']
    for _ in range(6):
        if len(d['state']['clues'])==4:break
        d=send(active)
    assert len(d['state']['clues'])==4
    d=send(active,control=active['btn']('Go to Engineering Bay'))
    before=d['state'];d=send(active,control=active['btn']('Keep the airlock witness out of the presentation'))
    assert d['state']['turn']==before['turn']+1 and d['state']['scifiWitnessPlan']=='private' and d['state']['stats']==before['stats']
    d=send(active,control=active['btn'](d['director']['options'][1]))
    assert d['state']['ending']['id']=='b' and 'observer reads the unanswered questions' in d['narration']
    assert 'not tracked' in d['narration'] and 'without reading the witness’s name' in d['narration']
    active['ctx'].close();completed['ctx'].close()
print('iPhone WebKit: .31 active and completed Sci-Fi cases preserved; new observer briefing and distinct ending verified')
