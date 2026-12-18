"""An anonymous phone player carries the Chapter II bargain into Chapter III."""
import os
from urllib.parse import urlsplit, unquote
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
proxy = urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if base.startswith('https:') else None
launch = {}
if proxy and proxy.hostname:
    launch['proxy'] = {'server': f'{proxy.scheme}://{proxy.hostname}:{proxy.port}'}
    if proxy.username:
        launch['proxy'].update(username=unquote(proxy.username), password=unquote(proxy.password or ''))

with sync_playwright() as pw:
    browser = pw.webkit.launch(**launch)
    guest = browser.new_context(ignore_https_errors=base.startswith('https:'), **pw.devices['iPhone 13'])
    page = guest.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    def button(label):
        return page.get_by_role('button', name=label, exact=True)
    def send(line, shortcut=False):
        field = page.get_by_role('textbox', name='Your message')
        expect(field).to_be_enabled(timeout=15000)
        if not shortcut:
            field.fill(line)
        with page.expect_response(lambda r: r.url.endswith('/api/story') and r.request.method=='POST') as info:
            button(line if shortcut else 'Send').click()
        assert info.value.ok, info.value.status
        expect(field).to_be_enabled(timeout=15000)
        return info.value.json()
    gm = page.locator('.gm').last
    page.goto(base + '/?play=h')
    for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven',
                 'Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza',
                 'Tell Examiner Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive',
                 'Compare the night ledger','Go to Bell Tower']:
        send(line)
    wait=send('Should I ask Mei about the bell order?')['state']
    assert 'witness' not in wait['chapterTwo']['evidence']
    assert send('Ask Mei what the order said after I rest')['state']==wait
    response=send('Mei, what did the bell order say?')
    assert 'witness' in response['state']['chapterTwo']['evidence']
    assert response['state']['turn']==wait['turn']+1
    page.reload()
    response=send('Ask her why the bell was silent?')
    assert 'You have the duplicate' in response['narration']
    assert response['state']['turn']==wait['turn']+1
    send('Go to Rain Court')
    before=send('Read my journal aloud in Rain Court')['state']
    assert before['chapterTwo']['ending'] is None
    page.reload()
    for line in ['Tell Sui about the south gate','Publish the evidence after I speak with Mei']:
        result=send(line)
        assert result['state']==before,line
    send('Make a deal with Sui to open the south gate')
    send('Continue to Chapter III', shortcut=True)
    expect(gm).to_contain_text('Wayside Shelter')
    send('Ask Mei for the gate tally', shortcut=True)
    expect(gm).to_contain_text('second keeper never signed in')
    page.reload()
    expect(gm).to_contain_text('second keeper never signed in')
    pending=send('Go to the South Gate', shortcut=True)['state']
    for hypothetical in ['Seal the shared record after I rest', 'Post the shared record or seal it']:
        not_yet=send(hypothetical)
        assert 'Neither happens until you choose' in not_yet['narration']
        assert not_yet['state']==pending
    page.reload()
    result = send('Seal the shared record', shortcut=True)
    expect(gm).to_contain_text('Under Two Keys')
    assert result['state']['chapterThree']['path']=='bargain'
    assert result['state']['chapterThree']['ending']['id']=='private'
    assert not errors, errors
    guest.close()
    browser.close()
    print('iphone WebKit: Chapter II bargain, Chapter III evidence, reload, and sealed ending passed')
