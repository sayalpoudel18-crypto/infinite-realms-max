"""Fresh Orion guest and saved campaign across the stable preview update."""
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
    page.goto(base+'/?play=s')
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
    if not upgrade: expect(gm).to_contain_text('distress call',timeout=25000)
    send('Analyze the signal',True)
    if upgrade:
        print('BEFORE_READY: saved the signal on the old stable build',flush=True)
        for _ in range(110):
            try:
                check=ctx.request.get(base+'/api/health',timeout=12000)
                if check.ok and check.json().get('version')=='0.9.26': break
            except Exception:
                pass
            time.sleep(3)
        else: raise AssertionError('New version not served')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
        expect(gm).to_contain_text('A timestamp forty-two years ahead',timeout=25000)
    send('Go to lab')
    assert 'signature is valid' in send('Ask HORIZON about the timestamp')['narration']
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 2',timeout=30000)
    assert 'no independent clock' in send('Ask it why')['narration']
    if not upgrade:
        assert 'not run the voiceprint' in send('Ask HORIZON about the voiceprint')['narration']
    send('Run a voiceprint analysis in the lab')
    if not upgrade:
        assert 'aged by decades' in send('Ask HORIZON about the voiceprint')['narration']
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 3')
        assert 'compared the rhythm' in send('Ask it how')['narration']
        send('Ask HORIZON about the timestamp')
        assert 'no independent clock' in send('Ask it why')['narration']
    for line in ['Go to bridge','Check the navigation chart',
                 'Go to cargo hold','Examine the survey beacons in the cargo hold','Go to bridge']:
        result=send(line)
    assert 'pull' in result['state']['sceneEvents']
    before=result['state']
    query=send('What happens if I disable the beacon?')
    assert query['state']==before and 'recorded warning' in query['narration']
    assert send('Turn the ship away from Orion and then check the map')['state']==before
    assert 'ending' not in send('Set a course away from Orion?')['state']
    assert 'someone else can still follow it' in send('Ask Eun what she thinks we should do')['narration']
    if not upgrade:
        page.reload()
        choice=send('Ask her why')
        assert 'turn away from the bridge' in choice['narration'] and 'survey probe in the cargo hold' in choice['narration']
        assert choice['state']['turn']==8 and 'ending' not in choice['state']
    brief=send('Share the warning with Eun',True)
    assert brief['state']['turn']==8 and 'ending' not in brief['state']
    page.reload()
    assert 'You let me hear it instead' in send('Ask her why')['narration']
    result=send('Turn the ship away from Orion')
    expect(gm).to_contain_text('A New Heading',timeout=25000)
    assert result['state']['ending']['id']=='turn'
    assert 'in the outgoing warning' in result['narration']
    assert not errors,errors
    ctx.close()
    browser.close()
    print('iPhone WebKit: Orion signature dialogue, saved follow-up, typed heading and ending passed')
