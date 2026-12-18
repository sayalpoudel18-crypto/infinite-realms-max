"""A fresh mobile guest sees an optional choice pay off in Chapter II."""
import os
from urllib.parse import urlsplit, unquote
from playwright.sync_api import expect, sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
proxy=urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if base.startswith('https:') else None
launch={}
if proxy and proxy.hostname:
    launch['proxy']={'server':f'{proxy.scheme}://{proxy.hostname}:{proxy.port}'}
    if proxy.username: launch['proxy'].update(username=unquote(proxy.username),password=unquote(proxy.password or ''))
with sync_playwright() as pw:
    browser=pw.webkit.launch(**launch)
    device=browser.new_context(ignore_https_errors=base.startswith('https:'),**pw.devices['iPhone 13'])
    page=device.new_page()
    errors=[]
    page.on('pageerror', lambda error: errors.append(str(error)))
    def button(label): return page.get_by_role('button',name=label,exact=True)
    def send(line,shortcut=False):
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled(timeout=15000)
        if not shortcut: field.fill(line)
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            button(line if shortcut else 'Send').click()
        assert got.value.ok,got.value.status
        expect(field).to_be_enabled(timeout=15000)
        return got.value.json()
    page.goto(base+'/?play=h')
    gm=page.locator('.gm').last
    expect(gm).to_contain_text('at his grave every winter')
    orientation=send('Show me the map')
    assert 'Sect Archive' in orientation['narration'] and 'Sealed Chamber' not in orientation['narration']
    assert orientation['state']['turn']==0
    assert send('Would it help to warn Jae about the third bell?')['state']['turn']==0
    assert send('Warn Jae about the third bell',True)['state']['openingChoice']=='warning'
    page.reload()
    expect(gm).to_contain_text('take a second guard')
    send('Inspect the pillar')
    assert len(send('Inspect the pillar')['state']['clues'])==1
    for line in ['Inspect the prism','Go to Sect Archive','Read folio seven']:
        last=send(line)
    page.reload()
    route=send('How do I get to the Sealed Chamber?')
    assert 'Testing Plaza first' in route['narration'] and route['state']==last['state']
    for line in ['Go to Testing Plaza',
                 'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza']:
        last=send(line)
    assert send('Would Jae want to see the signed order?')['state']['npcKnowledge']['Guard Jae']==['third-bell-warning']
    send('Show Jae the signed order',True)
    expect(gm).to_contain_text('Jae offers to go with you')
    page.reload()
    expect(gm).to_contain_text('Jae offers to go with you')
    last=send('Tell Lin about the plan to murder Jae')
    expect(gm).to_contain_text('Put that in the record')
    assert 'Jae’s watch token' in [i['name'] for i in last['state']['inventory']]
    send('Read Wen Ruo’s sealed letter')
    expect(gm).to_contain_text('volunteered to stand')
    expect(gm).to_contain_text('learn to spell it instead')
    assert not errors,errors
    device.close()
    browser.close()
    print('iPhone WebKit: opening, optional warning, reload, clue repeat, and Chapter II callback passed')
