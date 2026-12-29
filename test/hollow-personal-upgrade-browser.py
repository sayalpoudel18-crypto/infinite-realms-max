"""A genuine v0.9.31 goal and pending prism choice survive migration."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base+'/?play=h');field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
    def send(line):
        expect(field).to_be_enabled();field.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:p.get_by_role('button',name='Send',exact=True).click()
        assert response.value.ok,line;expect(field).to_have_value('');expect(field).to_be_enabled()
        return response.value.json()
    key=p.evaluate("localStorage.getItem('irm-v1-key-h')")
    send('Inspect the pillar');d=send('Ask Lin what it means');assert d['state']['conversation']['offer']=='prism'
    d=send('Tell Lin my goal is to protect my sister');assert 'protect my sister' in d['narration'];old=d['state']
    assert old['conversation']['offer']=='prism'
    print('BEFORE_READY',flush=True)
    for i in range(180):
        try:
            if ctx.request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('upgrade not started')
    p.reload();expect(field).to_be_enabled()
    assert p.evaluate("localStorage.getItem('irm-v1-key-h')")==key
    d=send('Ask Lin what my goal is');assert 'protect my sister' in d['narration'];before=d['state']
    for k in ['turn','stats','clues','inventory','conversation']:assert before[k]==old[k],k
    send('Show my stats');p.reload();expect(field).to_be_enabled()
    d=send('Why?');assert 'aim is to protect my sister' in d['narration'] and d['state']==before
    d=send('Yes');assert len(d['state']['clues'])==2 and d['state']['turn']==before['turn']+1
    print('Actual .31 remembered goal, pending prism, same key, read-only followup and deliberate acceptance passed',flush=True)
