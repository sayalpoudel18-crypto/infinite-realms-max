"""Fresh Neon City guest and saved campaign across the stable preview update."""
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
    page.goto(base+'/?play=n')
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
    if not upgrade: expect(gm).to_contain_text('whether the camera feed was live',timeout=25000)
    send('Inspect the camera footage',True)
    if upgrade:
        print('BEFORE_READY: saved the camera clue on the stable URL',flush=True)
        for _ in range(110):
            try:
                check=ctx.request.get(base+'/api/health',timeout=12000)
                if check.ok and check.json().get('version')=='0.9.23': break
            except Exception:
                pass
            time.sleep(3)
        else: raise AssertionError('New version not served')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
        expect(gm).to_contain_text('The feed drifts',timeout=25000)
    send('Ask Officer Pike about the cameras')
    expect(page.get_by_role('textbox',name='Your message')).to_have_value('')
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
    assert 'complaint' in send('Ask him why')['narration']
    if not upgrade:
        options=send('Ask Pike whether I should sign the report')
        assert 'copy to dispatch' in options['narration']
        assert options['state']['turn']==1 and 'neonReport' not in options['state']
    result=send('Sign the camera discrepancy report',True)
    assert result['state']['neonReport']=='signed'
    page.reload()
    expect(gm).to_contain_text('sends a copy to dispatch',timeout=25000)
    if not upgrade:
        status=send('What if I sign the report?')
        assert 'already has your signed copy' in status['narration'] and status['state']['turn']==2
    for line in ['Examine the ceiling duct','Go to Tower Lobby','Check the elevator access logs',
                 'Go to Service Roof','Search the service roof','Go to Crime Scene 14']:
        result=send(line)
    if os.getenv('VERIFY_NEON_ENDING_INTENT')=='1':
        before=result['state']['turn']
        advice=send('Should I give Pike the recorder or confront Quill?')
        assert 'on file with dispatch' in advice['narration']
        result=send('Hand the badge to Pike')
        assert result['state']['turn']==before and 'ending' not in result['state']
        expect(gm).to_contain_text('Nothing was handed over')
        page.reload()
        expect(gm).to_contain_text('Nothing was handed over')
        result=send('I give Pike the recorder')
    else:
        result=send('Hand the evidence to Officer Pike')
    expect(gm).to_contain_text('attaches the dispatch copy',timeout=25000)
    assert result['state']['ending']['id']=='police'
    assert not errors,errors
    ctx.close()
    browser.close()
    print('iPhone WebKit: Neon City conversation, typing, choice, reload and ending passed')
