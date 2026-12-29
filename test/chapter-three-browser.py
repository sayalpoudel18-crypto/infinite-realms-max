"""An anonymous phone player carries a Chapter II choice into Chapter III."""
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
    path=os.getenv('CHAPTER_PATH','bargain')
    scene,choice,lead,proof={
       'bargain':('Wayside Shelter','Make a deal with Sui to open the south gate','Ask Mei for the gate tally','second keeper never signed in'),
       'public':('Lantern Steps','Publish the evidence in Rain Court','Ask Wen for the missing names','Three accounts'),
       'inquiry':('Seal Room','Give Lin the evidence for a private inquiry','Check Lin’s second seal','second seal matches'),
    }[path]
    if path=='inquiry': send('Go to Testing Plaza')
    before_choice=send('Show my stats')['state']
    for probe in (choice+'; Rest',choice+' and then Rest','Should I '+choice.lower()+'?'):
        answer=send(probe)
        assert 'haven’t made a decision yet' in answer['narration']
        assert answer['state']==before_choice
    completed=send(choice)['state']
    for probe in ('Continue to Chapter III; Rest','Continue to Chapter III and then Rest'):
        assert send(probe)['state']==completed
    started=send('Continue to Chapter III', shortcut=True)['state']
    expect(page.locator(".sub")).to_contain_text(scene)
    for probe in (lead+'; Rest',lead+' and then Rest'):
        assert send(probe)['state']==started
    send(lead, shortcut=True)
    expect(gm).to_contain_text(proof)
    page.reload()
    expect(gm).to_contain_text(proof)
    pending=send('Go to the South Gate', shortcut=True)['state']
    for hypothetical in ['Seal the shared record after I rest', 'Post the shared record or seal it',
        'Should I post the shared record?', 'What happens if I seal the shared record?',
        'Ask Sui whether to post or seal the shared record']:
        not_yet=send(hypothetical)
        assert 'Neither happens until you choose' in not_yet['narration']
        assert not_yet['state']==pending
    page.reload()
    ending=os.getenv('CHAPTER_ENDING','private')
    title='Under Two Keys' if ending=='private' else 'On the Public Board'
    result = send('Seal the shared record' if ending=='private' else 'Post the shared record', shortcut=True)
    expect(gm).to_contain_text(title)
    assert result['state']['chapterThree']['path']==path
    assert result['state']['chapterThree']['ending']['id']==ending
    assert not errors, errors
    guest.close()
    browser.close()
    print('iPhone WebKit: Chapter II '+path+', Chapter III '+ending+', natural questions, single-action guard and reload passed')
