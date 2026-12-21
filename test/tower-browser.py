"""Fresh Tower guest and saved campaign across the stable preview update."""
import os,time
from urllib.parse import unquote,urlsplit
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
old_version=os.getenv('OLD_VERSION')
target_version=os.getenv('TARGET_VERSION','0.9.22')
verify_witness=not upgrade or os.getenv('VERIFY_WITNESS')=='1'
p=urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if base.startswith('https:') else None
opts={}
if p and p.hostname:
    opts['proxy']={'server':f'{p.scheme}://{p.hostname}:{p.port}'}
    if p.username: opts['proxy'].update(username=unquote(p.username),password=unquote(p.password or ''))
with sync_playwright() as pw:
    browser=pw.webkit.launch(**opts)
    ctx=browser.new_context(ignore_https_errors=base.startswith('https:'),**pw.devices['iPhone 13'])
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(base+'/?play=t')
    gm=page.locator('.gm').last
    def send(line,choice=False):
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled(timeout=25000)
        if not choice: field.fill(line)
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST',timeout=30000) as got:
            page.get_by_role('button',name=line if choice else 'Send',exact=True).click()
        assert got.value.ok,(line,got.value.status)
        expect(field).to_be_enabled(timeout=25000)
        return got.value.json()
    if upgrade and old_version:
        assert ctx.request.get(base+'/api/health').json()['version']==old_version
    if not upgrade: expect(gm).to_contain_text('The other one’s my sister’s',timeout=25000)
    send('Read the interface log',True)
    if upgrade:
        print('BEFORE_READY: saved the original Tower log on the stable URL',flush=True)
        for _ in range(110):
            try:
                check=ctx.request.get(base+'/api/health',timeout=12000)
                if check.ok and check.json().get('version')==target_version: break
            except Exception:
                pass
            time.sleep(3)
        else: raise AssertionError('New version not served')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
        expect(gm).to_contain_text('Ninety-nine earlier attempts',timeout=25000)
    send('Ask Kade about his sister')
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
    assert 'kettle' in send('Ask him why')['narration']
    assert 'which floor' in send('What happened to her?')['narration']
    send('Tell Iri my name is Arin')
    wrong_target=send('Show him the attempt log')
    assert wrong_target['state']['turn']==1
    assert 'towerLog' not in wrong_target['state']
    assert 'Who should see the log?' in wrong_target['narration']
    result=send('Show Kade the attempt log?',False)
    assert result['state']['turn']==1
    if not upgrade:
        planned=send('Keep the log private until I speak to Iri')
        assert planned['state']['turn']==1 and 'towerLog' not in planned['state']
        result=send('Keep the log to yourself',True)
        assert result['state']['towerLog']=='private'
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 2',timeout=25000)
        result=send('Should I show Kade the attempt log?')
        assert 'change your mind' in result['narration'] and result['state']['turn']==2
        deferred=send('Show Kade the attempt log after I inspect the landing')
        assert deferred['state']['turn']==2 and deferred['state']['towerLog']=='private'
        assert 'attempt-log' not in deferred['state']['npcKnowledge'].get('Recruit Kade',[])
        page.reload()
        expect(gm).to_contain_text('The log is still private')
    result=send('Show Kade the attempt log',True)
    assert result['state']['towerLog']=='shared'
    page.reload()
    expect(gm).to_contain_text('Were any of them with her?',timeout=25000)
    for line in ['Go to Stairwell Landing','Inspect the stairwell wall','Go to Tower Lobby']:
        result=send(line)
    if verify_witness:
        turn=result['state']['turn']
        question=send('Tell Kade about the tally marks?')
        assert 't2' not in question['state']['npcKnowledge'].get('Recruit Kade',[])
        result=send('Tell Kade about the tally marks',True)
        assert 'You describe the scratches' in result['narration'] and result['state']['turn']==turn
        page.reload()
        assert 'marks you told me about' in send('Ask him what the marks mean')['narration']
        assert 'marks you told me about' in send('Ask Kade about Iri and the marks')['narration']
        for probe in ['Ask someone about Iri','Tell Iri I found the marks','Ask her or Kade about the marks',
                      'Ask Iri about the marks?','Ask Iri about the marks after I rest']:
            before=send(probe)['state']
            assert before['turn']==turn and 't3' not in before['discovered'], probe
        page.reload()
        assert 'you found the marks again' in send('Ask her about the marks')['narration'].lower()
    for line in ([] if verify_witness else ['Question Warden Iri']) + [
            'Go to Floor 2 Gate','Examine the seam in the Floor 2 gate']:
        result=send(line)
    finale=result['state']
    for line in ['Open the door to the stairwell','Open the door marked 0 later','What happens if I open Door Zero?']:
        assert send(line)['state']==finale,line
    expect(gm).to_contain_text('go through alone')
    page.reload()
    result=send('Step through Door Zero')
    expect(gm).to_contain_text('knock twice',timeout=25000)
    assert result['state']['ending']['id']=='door'
    if not upgrade:
        original_title='The Hundredth Floor'
        other=ctx.new_page()
        other.goto(base+'/?play=t')
        expect(other.locator('.gm').last).to_contain_text('The Door Marked Zero')
        page.get_by_role('button',name='Replay as a separate game',exact=True).click(timeout=8000)
        expect(page.locator('.story-title')).to_contain_text('(new run)')
        expect(page.locator('.sub')).to_contain_text('Turn 0')
        send('Read the interface log',True)
        page.reload()
        expect(page.locator('.story-title')).to_contain_text('(new run)')
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        page.get_by_role('button',name='Worlds',exact=True).click()
        page.get_by_role('button',name='Continue '+original_title,exact=True).click()
        expect(gm).to_contain_text('The Door Marked Zero')
        expect(gm).to_contain_text('knock twice')
        page.get_by_role('button',name='Worlds',exact=True).click()
        page.get_by_role('button',name='Continue '+original_title+' (new run)',exact=True).click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        other.get_by_role('button',name='Replay as a separate game',exact=True).click()
        expect(other.locator('.sub')).to_contain_text('Turn 0')
        def runs():
            return page.evaluate("JSON.parse(localStorage.getItem('irm-v1-extra-runs')).map(w=>w.id)")
        two=runs()
        assert len(two)==2 and len(set(two))==2, 'Stale tab hid the first replay'
        # The first tab still has the old list in memory. Deleting its run
        # must not rewrite that old list over the second tab's new card.
        page.get_by_role('button',name='Game menu',exact=True).click()
        page.locator('[data-panel="delete"] summary').click()
        page.get_by_label('Type DELETE to confirm').fill('DELETE')
        page.get_by_role('button',name='Delete playthrough',exact=True).click()
        expect(page.locator('#storage-status')).to_contain_text('Playthrough deleted')
        assert runs()==[two[0]], 'Stale deletion hid the other replay'
        other.reload()
        expect(other.locator('.story-title')).to_contain_text('(new run)')
        expect(other.locator('.sub')).to_contain_text('Turn 0')
    assert not errors,errors
    ctx.close()
    browser.close()
    print('iPhone WebKit: Tower opening or older saved entry, choice, reload and ending passed')
