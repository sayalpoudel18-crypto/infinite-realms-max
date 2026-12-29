"""Resume genuine v0.9.31 Romance saves without inventing a relationship."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(setting):
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base)
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        btn('New game').click()
        p.locator('#create-adventure select[name=genre]').select_option('Romance')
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
    active=start('Old Amber Academy')
    for _ in range(8):
        d=send(active)
        if len(d['state']['clues'])==4:break
    old=d['state'];assert len(old['clues'])==4 and not old.get('ending')
    completed=start('Old Jade Academy')
    for _ in range(10):
        d=send(completed)
        if d['state'].get('ending'):break
    finished=d['state'];assert finished['ending']['id']=='a'
    public=start('Old Silver Academy')
    for _ in range(8):
        d=send(public)
        if len(d['state']['clues'])==4:break
    d=send(public,d['director']['options'][1]);publicFinished=d['state']
    assert publicFinished['ending']['id']=='b'
    print('BEFORE_READY',flush=True)
    for _ in range(120):
        try:
            if active['ctx'].request.get(base+'/api/health',timeout=2000).json()['version']==target:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('No upgrade')
    resume(active);resume(completed);resume(public)
    choice='Ask your companion on a festival date'
    expect(active['btn'](choice)).to_be_visible()
    d=send(active,'Show my relationship')
    assert 'No relationship choice has been made' in d['narration']
    for field in ['stats','clues','turn','progression','quests','memory','inventory','characterMemory']:
        assert d['state'].get(field)==old.get(field),field
    assert 'romanceRelationship' not in d['state']
    assert not completed['btn'](choice).is_visible()
    d=send(completed,'Show my relationship')
    assert 'chapter has ended' in d['narration']
    for field in ['stats','clues','turn','progression','quests','memory','inventory','characterMemory','ending']:
        assert d['state'].get(field)==finished.get(field),field
    assert 'romanceRelationship' not in d['state']
    d=send(completed,'Did the sender apologise?')
    assert 'sender apologised' in d['narration'] and 'forgave' in d['narration']
    assert 'agreed to apologise' not in d['narration']
    d=send(completed,'Did we go on the date?');assert 'No festival date is recorded' in d['narration']
    q=send(public,'Were the letters made public?');assert 'read the letters aloud' in q['narration']
    for field in ['stats','clues','turn','progression','quests','memory','inventory','characterMemory','ending']:
        assert q['state'].get(field)==publicFinished.get(field),field
    q=send(public,'Did the sender apologise?');assert 'later apology or forgiveness is not recorded' in q['narration']
    q=send(public,'Did we go on the date?');assert 'No festival date is recorded' in q['narration']
    d=send(active,control=active['btn'](choice))
    assert d['state']['romanceRelationship']=='date'
    assert len(d['state']['clues'])==4 and d['state']['turn']==old['turn']+1
    assert d['state']['inventory']==old['inventory']
    active['page'].reload()
    expect(active['page'].get_by_role('textbox',name='Your message')).to_be_enabled()
    d=send(active,'Why?');assert 'One date' in d['narration']
    d=send(active,control=active['btn'](d['director']['options'][1]))
    assert d['state']['ending']['id']=='b' and 'I agreed to a date, not to tell strangers' in d['narration']
    assert 'not tracked' in d['narration']
    active['ctx'].close();completed['ctx'].close();public['ctx'].close()
print('iPhone WebKit: .31 active and completed Romance cases preserved; new festival choice and ending verified')
