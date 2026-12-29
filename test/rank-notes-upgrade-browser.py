"""Open an actual .31 Iron Gate save, migrate notes and verify rank and retest."""
import os,time,secrets
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
    a=ctx.new_page()
    a.goto(base+'/?play=p6')
    def send(p,line=None,control=None):
        field=p.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        if control is None:field.fill(line);control=p.get_by_role('button',name='Send',exact=True)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,line
        expect(field).to_have_value('')
        return got.value.json()
    def open_panel(p,name):
        btn=p.get_by_role('button',name='Game menu',exact=True)
        if btn.get_attribute('aria-expanded')=='false':btn.click()
        panel=p.locator('[data-panel="'+name+'"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        return panel
    def notes(p):return open_panel(p,'notes').locator('#my-notes')
    def close(p):p.get_by_role('button',name='Close',exact=True).click()
    for i in range(3):before=send(a,control=a.locator('.sug .pick').first)['state']
    assert len(before['clues'])==2 and before['location'] in ('l2','Training Floor')
    original_key=a.evaluate("localStorage.getItem('irm-v1-key-p6')")
    notes(a).fill('Old private note: test record')
    assert a.evaluate("localStorage.getItem('irm-v1-notes-p6')")=='Old private note: test record'
    close(a)
    # A completed legacy duel explicitly restored the actual public rank. Keep this outcome.
    finished_id={'world':'p6','key':secrets.token_hex(32)}
    finished=ctx.request.post(base+'/api/campaign',data=finished_id).json()
    for i in range(10):
        finished=ctx.request.post(base+'/api/story',data={**finished_id,'revision':finished['revision'],'requestId':secrets.token_hex(16),'message':finished['director']['options'][0]}).json()
        if finished['state'].get('ending'):break
    assert finished['state']['ending']['id']=='a' and 'Your rank is restored' in finished['state']['quests'][0]['description']
    print('BEFORE_READY',flush=True)
    for i in range(120):
        try:
            if ctx.request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==target:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('No upgrade')
    legacy=ctx.request.post(base+'/api/campaign',data={**finished_id,'resumeOnly':True}).json()['state']
    assert legacy['hunterRank']['registered']=='Rank 3' and legacy['ending']==finished['state']['ending']
    assert legacy['quests']==finished['state']['quests']
    a.reload()
    expect(a.locator('.sub')).to_contain_text('Turn '+str(before['turn']))
    data=ctx.request.post(base+'/api/campaign',data={'world':'p6','key':original_key,'resumeOnly':True}).json()
    assert data['state']['hunterRank']['registered']=='Rank 0'
    assert 'unverified' in data['state']['hunterRank']['verified']
    for field in ['stats','progression','clues','turn','characterMemory']:assert data['state'].get(field)==before.get(field),field
    assert data['state']['location']=='Training Floor'
    an=notes(a);expect(an).to_have_value('Old private note: test record')
    b=ctx.new_page();b.goto(base+'/?play=p6')
    bn=notes(b);expect(bn).to_have_value('Old private note: test record')
    an.fill('A refined the original note')
    a.wait_for_function("localStorage.getItem('irm-v1-notes-p6')==='A refined the original note'")
    bn.fill('B conflicting note')
    conflict=b.locator('#notes-conflict');expect(conflict).to_be_visible()
    expect(conflict.locator('#saved-note-version')).to_have_text('A refined the original note')
    b.reload();expect(notes(b)).to_have_value('B conflicting note')
    expect(conflict).to_be_visible()
    b.get_by_role('button',name='Discard my edit and use saved note').click()
    expect(b.locator('#my-notes')).to_have_value('A refined the original note')
    close(a)
    status=send(a,'What is my true rank?')
    assert 'exact rank unverified' in status['narration'] and status['state']==data['state']
    practice=send(a,'Record a witnessed retest')['state']
    assert practice['stats']['xp']==before['stats']['xp']+1
    assert practice['stats']['reputation']==before['stats']['reputation']+1
    assert practice['stats']['energy']==before['stats']['energy']-3
    assert practice['progression']==before['progression'] and practice['clues']==before['clues']
    panel=open_panel(a,'character');expect(panel).to_contain_text('Rank 0')
    close(a)
    for i in range(7):
        result=send(a,control=a.locator('.sug .pick').first)
        if len(result['state']['clues'])==4:break
    assert result['state']['hunterRank']['verified']=='Rank 3'
    assert result['state']['hunterRank']['registered']=='Rank 0'
    result=send(a,'File the results with the council');assert result['state']['ending']['id']=='b'
    assert result['state']['hunterRank']['registered']=='Rank 3'
    a.reload();expect(open_panel(a,'character')).to_contain_text('Rank 3')
    open_panel(a,"journal")
    with a.expect_download() as got:a.get_by_role('button',name='Download story journal').click()
    journal=Path(got.value.path()).read_text()
    assert 'Public rank: Rank 3 · Verified rank: Rank 3' in journal
    assert 'A refined the original note' not in journal and 'B conflicting note' not in journal
    print('iPhone WebKit: actual .31 strength save, note conflict, rank restoration, and private export passed')
