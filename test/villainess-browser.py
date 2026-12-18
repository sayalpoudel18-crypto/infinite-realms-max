"""Fresh Villainess guest and saved campaign across the stable preview update."""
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
    page.goto(base+'/?play=v')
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
    if not upgrade: expect(gm).to_contain_text('the ink is still wet',timeout=25000)
    send('Inspect the engagement contract',True)
    if upgrade:
        print('BEFORE_READY: saved the contract clue on the old stable build',flush=True)
        for _ in range(110):
            try:
                check=ctx.request.get(base+'/api/health',timeout=12000)
                if check.ok and check.json().get('version')=='0.9.25': break
            except Exception:
                pass
            time.sleep(3)
        else: raise AssertionError('New version not served')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
        expect(gm).to_contain_text('The seal does not match',timeout=25000)
    assert 'courier brought it' in send('Ask Odile who delivered the contract')['narration']
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 1',timeout=30000)
    assert 'charged against the staff' in send('Ask her why')['narration']
    result=send('Ask Odile to testify',True)
    assert result['state']['odileWitness']=='testify'
    page.reload()
    expect(gm).to_contain_text('writes the time of delivery',timeout=25000)
    if not upgrade:
        answer=send('Ask her why')
        assert 'I can tell them who carried it' in answer['narration'] and answer['state']==result['state']
    for line in ['Compare the signature ink','Go to Ballroom Gallery','Listen to the gossip in the gallery',
                 'Go to Chancellery Archive','Search the Chancellery archive','Go to Court Hearing']:
        result=send(line)
    if not upgrade:
        saved_turn=result['state']['turn']
        advice=send('Should I go to court or speak to Voss in private?')
        assert 'without a public ruling' in advice['narration']
        assert 'Odile has agreed' in advice['narration']
        denied=send('Bring the deeds to Odile')
        assert 'Nothing filed' in denied['narration']
        assert denied['state']['turn']==saved_turn and 'ending' not in denied['state']
        page.reload()
        expect(gm).to_contain_text('Nothing filed')
        result=send('I submit the evidence to the judges')
    else:
        result=send('Present the deeds and ink samples to the court')
    expect(gm).to_contain_text('makes him change',timeout=25000)
    assert result['state']['ending']['id']=='court'
    assert not errors,errors
    ctx.close()
    browser.close()
    print('iPhone WebKit: Odile follow-up, witness choice, reload and hearing passed')
