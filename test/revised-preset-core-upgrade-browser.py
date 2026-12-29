"""Actual .31 preset and Spirit Core saves, not injected state, upgrade without lost records."""
import os,secrets,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(world):
        ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page();page.goto(base+'/?play='+world)
        expect(page.get_by_role('textbox',name='Your message')).to_be_enabled()
        identity={'world':world,'key':page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        return {'ctx':ctx,'page':page,'id':identity,'data':ctx.request.post(base+'/api/campaign',data=identity).json()}
    def api(s,line):
        r=s['ctx'].request.post(base+'/api/story',data={**s['id'],'revision':s['data']['revision'],'requestId':secrets.token_hex(16),'message':line})
        assert r.ok,(line,r.status);s['data']=r.json();return s['data']
    def ui(s,line=None,control=None):
        p=s['page'];field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        if control is None:field.fill(line);control=p.get_by_role('button',name='Send',exact=True)
        with p.expect_response(lambda r:r.url.endswith('/api/story')) as got:control.click()
        assert got.value.ok;expect(field).to_have_value('');s['data']=got.value.json();return s['data']
    def read(s):
        s['data']=s['ctx'].request.post(base+'/api/campaign',data={**s['id'],'resumeOnly':True}).json()
        return s['data']
    def next_choice(s):return api(s,s['data']['director']['options'][0])
    active=start('p10')
    for _ in range(3):next_choice(active)
    old=active['data']['state'];assert len(old['clues'])==2
    assert 'cut' in old['clues'][0] and 'boot' in old['clues'][1]
    finished=start('p10')
    for _ in range(12):
        if finished['data']['state'].get('ending'):break
        next_choice(finished)
    old_finished=finished['data']['state'];assert old_finished['ending']['id']=='a'
    core=start('h')
    for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
                 'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan']:api(core,line)
    def train(level):
        for _ in range(70):
            s=core['data']['state'];a=s['stats']
            if s['progression']['level']==level and a['qi']==100 and a['xp']>=level*3:
                if a['energy']<4:api(core,'Rest')
                return
            api(core,'Rest' if a['energy']<s['cultivation']['training']['cost'] else 'Train to the next stage')
        raise AssertionError('Training failed: '+str(level))
    train(3);api(core,'Take the Prism Trial independently')
    train(6);api(core,'Take the Chamber Trial');api(core,'Steady the practice seal')
    train(9)
    for line in ['Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower',
                 'Tell Mei I promise to keep her safe','Ask her what happened to the bell','Go to the Testing Plaza',
                 'Give Lin the evidence for a private inquiry']:api(core,line)
    api(core,'Take the Silent Bell Trial')
    assert core['data']['state']['progression']['level']==10,core['data']['narration']
    api(core,'Rest');api(core,'Use Still Breath')
    old_core=core['data']['state']
    print('BEFORE_READY',flush=True)
    for i in range(120):
        try:
            if core['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==target:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('No upgrade')
    p=active['page'];p.reload();expect(p.locator('.sub')).to_contain_text('Turn '+str(old['turn']))
    notice=p.locator('#story-update-notice');expect(notice).to_contain_text('original clues')
    new=read(active)['state']
    for key in ['stats','clues','turn','progression','quests','memory']:assert new[key]==old[key],key
    action=p.get_by_role('button',name='Review updated scene',exact=True);expect(action).to_be_visible()
    result=ui(active,control=action)
    assert result['state']==new
    assert 'same saved progress' in result['narration'] and 'tether' in result['narration'] and 'Webbed tracks' in result['narration']
    assert 'bill under the flood bell' not in result['narration']
    assert 'not enough evidence' in ui(active,'What is the truth?')['narration']
    assert 'Current story:' in ui(active,'What is my goal?')['narration']
    assert active['data']['state']==new
    assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    p.reload();expect(notice).to_be_visible()
    p.get_by_role('button',name='Game menu').click()
    panel=p.locator('[data-panel="journal"]')
    if panel.get_attribute('open') is None:panel.locator('summary').click()
    for clue in old['clues']:expect(panel).to_contain_text(clue)
    p.get_by_role('button',name='Close',exact=True).click()
    for _ in range(8):
        if len(active['data']['state']['clues'])==4:break
        ui(active,control=p.locator('.sug .pick').first)
    assert active['data']['state']['clues'][:2]==old['clues']
    assert 'sold the flood bell' in ui(active,'What is the truth?')['narration']
    assert 'In the revised story:' in active['data']['narration']
    assert ui(active,'Mark the safe road with Mei')['state']['pinePlan']=='route'
    result=ui(active,'Break the bell and open the gate by hand')
    assert result['state']['ending']['id']=='b' and 'marked route' in result['narration']
    expect(notice).to_have_count(0)
    finished['page'].reload();expect(finished['page'].locator('#story-update-notice')).to_have_count(0)
    ended=read(finished)['state']
    for key in ['ending','quests','clues','turn','stats']:assert ended[key]==old_finished[key],key
    fresh=start('p10');assert 'storyUpdate' not in fresh['data']['director'];expect(fresh['page'].locator('#story-update-notice')).to_have_count(0)
    print('Legacy Hollow Pine: original clue records, read-only non-spoiler briefing, current truth, preparation, ending and old finished story passed',flush=True)
    core['page'].reload();now=read(core)['state']
    for key in ['stats','progression','turn','clues','characterMemory','chamberTrialMethod','prismTrialPath','techniqueMastery','chapterTwo']:
        assert now.get(key)==old_core.get(key),key
    assert 'storyUpdate' not in core['data']['director']
    skill=next(t for t in now['cultivation']['techniques'] if t['name']=='Stillstar Return');assert skill['unlocked'] and skill['uses']==0
    core['page'].get_by_role('button',name='Game menu').click()
    panel=core['page'].locator('[data-panel="cultivation"]')
    if panel.get_attribute('open') is None:panel.locator('summary').click()
    result=ui(core,control=panel.get_by_role('button',name='Use Stillstar Return',exact=True))
    after=result['state'];assert after['stats']['qi']==min(100,now['stats']['qi']+24)
    assert after['stats']['energy']==now['stats']['energy']-6 and after['stats']['xp']==now['stats']['xp']+2
    assert after['progression']==now['progression'] and after['turn']==now['turn']+1
    assert after['techniqueMastery']['Stillstar Return']==1
    core['page'].reload();assert read(core)['state']['techniqueMastery']['Stillstar Return']==1
    print('Legacy Spirit Core: original chapter, trial, stats and mastery preserved; new recovery technique verified',flush=True)
