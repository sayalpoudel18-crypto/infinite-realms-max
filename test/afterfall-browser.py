"""Fresh Afterfall guest and saved campaign across the stable preview update."""
import os,time
from urllib.parse import unquote,urlsplit
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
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
    page.goto(base+'/?play=a')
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
    if not upgrade: expect(gm).to_contain_text('asleep behind that curtain',timeout=25000)
    send('Listen to the recording of the voice',True)
    if upgrade:
        print('BEFORE_READY: saved the recording on the old stable build',flush=True)
        for _ in range(110):
            try:
                check=ctx.request.get(base+'/api/health',timeout=12000)
                if check.ok and check.json().get('version')=='0.9.24': break
            except Exception:
                pass
            time.sleep(3)
        else: raise AssertionError('New version not served')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
        expect(gm).to_contain_text('The voice repeats exact phrases',timeout=25000)
    send('Ask Tomas about the voice')
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
    assert 'said Father' in send('Ask him why')['narration']
    comparison=send('Should we use hand signals or let Tomas call the roll?')
    assert 'Tomas’s roll call' in comparison['narration'] and comparison['state']['turn']==1
    result=send('Practice Rook’s hand signals',True)
    assert result['state']['afterfallSignal']=='hands'
    page.reload()
    expect(gm).to_contain_text('two people still coming',timeout=25000)
    reminder=send('What signal did we practice?')
    assert 'closed fist' in reminder['narration'] and reminder['state']['turn']==2
    for line in ['Go to Sealed Gate','Examine the mud at the gate','Go to Ventilation Corridor',
                 'Inspect the vent grates','Go to Evacuation Shelter','Study the radio log']:
        result=send(line)
    if not upgrade:
        route=send('Ask Tomas if we should evacuate?')
        assert 'carry the medicine' in route['narration'] and 'Ventilation Corridor' in route['narration']
        assert route['state']==result['state']
    result=send('Go to Ventilation Corridor')
    turn=result['state']['turn']
    question=send('What if we stay or leave?')
    assert 'single file' in question['narration']
    confirm=send('Lead the survivors out through the vent?')
    assert confirm['state']['turn']==turn and not confirm['state'].get('ending')
    page.reload()
    result=send('I lead everyone out through the vents')
    expect(gm).to_contain_text('Two people have fallen behind',timeout=25000)
    assert result['state']['ending']['id']=='escape'
    assert not errors,errors
    ctx.close()
    browser.close()
    print('iPhone WebKit: Afterfall short follow-up, signal, reload, ending advice and typed escape passed')
