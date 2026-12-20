"""Play the new trial as a fresh iPhone guest, including reload and its story payoff."""
import os
from urllib.parse import urlsplit, unquote
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
proxy=urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if base.startswith('https:') else None
launch={}
if proxy and proxy.hostname:
    launch['proxy']={'server':f'{proxy.scheme}://{proxy.hostname}:{proxy.port}'}
    if proxy.username:
        launch['proxy'].update(username=unquote(proxy.username),password=unquote(proxy.password or ''))
with sync_playwright() as pw:
    browser=pw.webkit.launch(**launch)
    ctx=browser.new_context(ignore_https_errors=base.startswith('https:'),**pw.devices['iPhone 13'])
    page=ctx.new_page()
    page.goto(base+'/?play=h-fire')
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    def send(message, shortcut=False):
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled(timeout=18000)
        if not shortcut:
            field.fill(message)
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST',timeout=25000) as reply:
            page.get_by_role('button',name=message if shortcut else 'Send',exact=True).click()
        assert reply.value.ok,(message,reply.value.status)
        expect(field).to_be_enabled(timeout=18000)
        return reply.value.json()
    send('Inspect the pillar')
    current=send('Inspect the prism')
    send('Train to the next stage')
    before=send('Train to the next stage')
    assert before['state']['progression']['level']==3
    blocked=send('Ask Lin about the Prism Trial')
    assert blocked['state']==before['state']
    expect(page.locator('.gm').last).to_contain_text('more Qi')
    expect(page.get_by_role('button',name='Take the Prism Trial with Lin',exact=True)).to_have_count(0)
    current=blocked
    for _ in range(38):
        state=current['state']
        if state['progression']['level']==3 and state['stats']['qi']==100 and state['stats']['energy']>=4:
            break
        current=send('Rest' if state['stats']['energy']<4 else 'Cultivate')
    else:
        raise AssertionError('Trial readiness not reached')
    turn=current['state']['turn']
    readiness=send('Can I take the Prism Trial now?')
    assert readiness['state']==current['state']
    expect(page.locator('.gm').last).to_contain_text('ready for the Prism Trial')
    expect(page.get_by_role('button',name='Take the Prism Trial with Lin',exact=True)).to_have_count(0)
    offer=send('Break through')
    assert offer['state']['turn']==turn
    expect(page.locator('.gm').last).to_contain_text('Both routes lead to Qi Condensation')
    page.reload()
    reply=send('Take the Prism Trial independently',True)
    assert reply['state']['progression']['level']==4
    assert reply['state']['turn']==turn+1
    for message in ['Go to Sect Archive','Read folio seven','Go to Testing Plaza',
        'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza',
        'Tell Lin about the murder plan','Read Wen Ruo’s sealed letter']:
        send(message)
    expect(page.locator('.gm').last).to_contain_text('harder to order around')
    assert not errors,errors
    ctx.close()
    browser.close()
    print('iPhone WebKit: guest entry, Prism choices, reload, breakthrough and Chapter II payoff passed')
