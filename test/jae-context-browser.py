"""Verify the Jae dialogue regression, optionally across an actual preview upgrade."""
import os,time
from urllib.parse import unquote,urlsplit
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
opts={}
p=urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if base.startswith('https:') else None
if p and p.hostname:
    opts['proxy']={'server':f'{p.scheme}://{p.hostname}:{p.port}'}
    if p.username: opts['proxy'].update(username=unquote(p.username),password=unquote(p.password or ''))
with sync_playwright() as pw:
    browser=pw.webkit.launch(**opts)
    ctx=browser.new_context(ignore_https_errors=base.startswith('https:'),**pw.devices['iPhone 13'])
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base+'/?play=h')
    def send(message):
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled(timeout=18000)
        field.fill(message)
        with page.expect_response(lambda r:r.request.method=='POST' and r.url.endswith('/api/story'),timeout=25000) as reply:
            page.get_by_role('button',name='Send',exact=True).click()
        assert reply.value.ok,(message,reply.value.status)
        expect(field).to_be_enabled(timeout=18000)
        return reply.value.json()
    if not upgrade: send('Investigate my spirit roots')
    send('Ask Jae to check the watch roster')
    page.reload()
    if upgrade:
        seen=send('Ask him why')
        assert 'Lin' in seen['narration'],seen['narration']
        seen=send('Tell Jae my name is Arin')
        assert seen['state']['characterMemory']['facts']['actor:Examiner Lin']['name']=='Arin'
        print('BEFORE_READY: hosted old bugs reproduced, with a saved roster and separate legacy memory',flush=True)
        for _ in range(115):
            current=ctx.request.get(base+'/api/health',timeout=12000)
            if current.ok and current.json().get('version')=='0.9.20': break
            time.sleep(3)
        else: raise AssertionError('New version not served')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        send('Ask Jae about the roster')
    expected_turn=1 if upgrade else 2
    if not upgrade:
        for line in ['Go to him and ask about it','Walk over to him and ask about it']:
            seen=send(line)
            assert 'Nobody signed mine' in seen['narration'],seen['narration']
            assert seen['state']['turn']==expected_turn
            assert seen['state']['conversation']['person']=='Guard Jae'
            assert 'offer' not in seen['state']['conversation']
    seen=send('Ask him why')
    assert 'Nobody signed mine' in seen['narration'],seen['narration']
    assert seen['state']['turn']==expected_turn
    send('Tell Jae my name is Mira')
    page.reload()
    seen=send('Ask him what my name is')
    assert 'Jae' in seen['narration'] and 'Mira' in seen['narration'],seen['narration']
    seen=send('Ask Lin what my name is')
    assert 'Lin' in seen['narration'] and 'Mira' not in seen['narration'],seen['narration']
    assert ('Arin' if upgrade else 'haven’t told me your name') in seen['narration'],seen['narration']
    assert seen['state']['turn']==expected_turn
    assert seen['state']['openingChoice']=='roster'
    assert not errors,errors
    ctx.close()
    browser.close()
    print('iPhone WebKit: correct speaker after reload, private memories, and saved story choice passed')
