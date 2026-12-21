"""Verify compound player dialogue as a guest, and resume an older save."""
import os
import time
from urllib.parse import unquote,urlsplit
from playwright.sync_api import expect,sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
old_version=os.getenv('OLD_VERSION','0.9.31')
target_version=os.getenv('TARGET_VERSION','0.9.32')
p=urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if base.startswith('https:') else None
opts={}
if p and p.hostname:
    opts['proxy']={'server':f'{p.scheme}://{p.hostname}:{p.port}'}
    if p.username: opts['proxy'].update(username=unquote(p.username),password=unquote(p.password or ''))
expect.set_options(timeout=30000)
with sync_playwright() as pw:
    browser=pw.webkit.launch(**opts)
    ctx=browser.new_context(ignore_https_errors=base.startswith('https:'),**pw.devices['iPhone 13'])
    page=ctx.new_page()
    page.goto(base+'/?play=h')
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    field=page.get_by_role('textbox',name='Your message')
    gm=page.locator('.gm').last
    def send(line):
        expect(field).to_be_enabled()
        field.fill(line)
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST',timeout=35000) as got:
            page.get_by_role('button',name='Send',exact=True).click()
        assert got.value.ok,(line,got.value.status)
        expect(field).to_be_enabled()
        return got.value.json()
    if upgrade:
        prior_health=ctx.request.get(base+'/api/health',timeout=15000)
        assert prior_health.ok and prior_health.json()['version']==old_version
        send('Tell Lin my name is Sora')
        print('BEFORE_READY: '+old_version+' guest told Lin an earlier name',flush=True)
        for _ in range(110):
            try:
                health=ctx.request.get(base+'/api/health',timeout=8000)
                if health.ok and health.json()['version']==target_version: break
            except Exception: pass
            time.sleep(3)
        else: raise AssertionError('New version not served')
        page.reload()
        prior=send('Ask Lin what my name is')
        assert 'Sora' in prior['narration']
    data=send('Tell Lin my name is Arin and then Cultivate')
    assert data['state']['turn']==0 and data['state']['stats']['xp']==0
    assert data['state']['characterMemory']['facts']['actor:Examiner Lin']['name']=='Arin'
    expect(field).to_have_value('')
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    assert 'your name is Arin.' in send('Ask Lin what my name is')['narration']
    for claim in ('Tell Lin my name is not Kael', 'Tell Lin that Jae said "my name is Noor"'):
        guarded=send(claim)
        assert guarded['state']['characterMemory']['facts']['actor:Examiner Lin']['name']=='Arin'
        assert guarded['state']['turn']==0
        expect(field).to_have_value('')
    negative=send('Tell Lin my goal is to never hurt Jae')
    assert negative['state']['stats']==data['state']['stats']
    page.reload()
    assert 'never hurt Jae' in send('Ask Lin what my goal is')['narration']
    assert 'your name is Arin.' in send('Ask Lin what my name is')['narration']
    assert 'haven’t told me your name' in send('Ask Jae what my name is')['narration']
    quoted=send('Tell Lin “my goal is to Breathe; then Listen and then Speak” and then Cultivate')
    assert 'Send the next action separately' in quoted['narration']
    assert quoted['state']['turn']==0 and quoted['state']['stats']==data['state']['stats']
    expect(field).to_have_value('')
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    assert 'Breathe; then Listen and then Speak' in send('Ask Lin what my goal is')['narration']
    single=send("Tell Lin 'my goal is to breathe and then listen'; Cultivate")
    assert single['state']['turn']==0 and single['state']['stats']==data['state']['stats']
    assert 'Send the next action separately' in single['narration']
    expect(field).to_have_value('')
    page.reload()
    assert 'breathe and then listen' in send('Ask Lin what my goal is')['narration']
    unfinished=send("Tell Lin ‘my goal is to rest; then train")
    assert 'quote looks unfinished' in unfinished['narration']
    assert 'breathe and then listen' in send('Ask Lin what my goal is')['narration']
    to_lin=send('Tell Lin my goal is to find the narrator')
    assert 'find the narrator' in to_lin['state']['characterMemory']['facts']['actor:Examiner Lin']['goal']
    assert 'actor:Narrator' not in to_lin['state']['characterMemory']['facts']
    send('Narrator, remember my goal is to reach the chamber')
    page.reload()
    assert 'find the narrator' in send('Ask Lin what my goal is')['narration']
    assert 'reach the chamber' in send('Ask the narrator what my goal is')['narration']
    assert 'haven’t told me your goal' in send('Ask Jae what my goal is')['narration']
    send('Tell Lin I promise to bring tea to Jae')
    send('Tell Lin I am worried about the night watch')
    send('Tell Jae I promise to check the bridge')
    page.reload()
    recall=send('Ask Lin what I promised')
    assert 'You promised to bring tea to Jae' in recall['narration']
    assert 'night watch' not in recall['narration'] and 'Arin' not in recall['narration']
    assert 'worried about the night watch' in send('Ask him what I was worried about')['narration']
    assert 'You promised to check the bridge' in send('Ask Jae what I promised')['narration']
    assert 'haven’t told me what you’re worried about' in send('Ask him what I was worried about')['narration']
    before=send('Ask Lin what my name is')['state']
    guarded=send('Ask Lin to forget my name?')
    assert guarded['state']==before
    forgotten=send('Tell Lin to forget my name')
    assert 'story transcript' in forgotten['narration'] and 'Arin' not in forgotten['narration']
    page.reload()
    assert 'haven’t told me your name' in send('Ask Lin what my name is')['narration']
    assert 'find the narrator' in send('Ask Lin what my goal is')['narration']
    assert 'You promised to check the bridge' in send('Ask Jae what I promised')['narration']
    planned=send('Train to the next stage after I rest')
    assert 'No action taken' in planned['narration']
    assert planned['state']['stats']==quoted['state']['stats'] and planned['state']['turn']==0
    expect(field).to_have_value('')
    assert send('Cultivate')['state']['turn']==1
    assert not errors,errors
    print('iPhone WebKit: first command only, correct name after reload, saved NPC isolation passed',flush=True)
    ctx.close()
    browser.close()
