"""Regression: mobile typed text clears on send, not on quick actions or retry."""
import os
import secrets
from urllib.parse import urlsplit, unquote
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
u=urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if base.startswith('https:') else None
launch={}
if u and u.hostname:
    launch['proxy']={'server':f'{u.scheme}://{u.hostname}:{u.port}'}
    if u.username: launch['proxy'].update(username=unquote(u.username),password=unquote(u.password or ''))

with sync_playwright() as pw:
    browser=pw.webkit.launch(**launch)
    ctx=browser.new_context(ignore_https_errors=base.startswith('https:'),**pw.devices['iPhone 13'])
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    def button(label): return page.get_by_role('button',name=label,exact=True)
    def send(label='Send'):
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as got: button(label).click()
        expect(button('Send')).to_be_enabled(timeout=15000)
        return got.value.json()
    page.goto(base+'/?play=h')
    field=page.get_by_role('textbox',name='Your message')
    field.fill('  Look around  ')
    result=send()
    assert result['turns'][-2]['text']=='Look around'
    expect(field).to_have_value('')
    field.fill('My next question')
    field.press('End')
    field.evaluate('el => {window.testComposer=el; el.setSelectionRange(4,4)}')
    send('Stats')
    expect(field).to_have_value('My next question')
    assert field.evaluate('el=>el===window.testComposer && el.selectionStart===4')
    button('Clear message').click()
    expect(field).to_have_value('')
    field.fill('Compose first')
    field.evaluate("""el => {
        el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
        el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
        el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
    }""")
    expect(field).to_have_value('Compose first')
    button('Clear message').click()

    # Keep the request unresolved while the player writes the next line.
    held=[]
    page.route('**/api/story',lambda route: held.append(route))
    field.fill('Inspect the pillar')
    button('Send').click()
    expect(button('Working…')).to_be_disabled()
    expect(field).to_have_value('')
    field.fill('Ask Lin what happened')
    expect(page.locator('.pending-preview')).to_contain_text('Inspect the pillar')
    assert len(held)==1
    request_id=held[0].request.post_data_json['requestId']
    held[0].fulfill(status=503,json={'error':'Please retry this synthetic request.'})
    expect(button('Retry send')).to_be_enabled()
    expect(field).to_have_value('Ask Lin what happened')
    retried=[]
    page.unroute('**/api/story')
    def forward(route):
        retried.append(route.request.post_data_json['requestId'])
        route.continue_()
    page.route('**/api/story',forward)
    send('Retry send')
    assert retried==[request_id]
    expect(field).to_have_value('Ask Lin what happened')
    send()
    expect(field).to_have_value('')

    # A definitively rejected draft can be recovered without replacing newer text.
    page.unroute('**/api/story')
    held.clear()
    page.route('**/api/story',lambda route: held.append(route))
    field.fill('Draft that was rejected')
    button('Send').click()
    expect(page.locator('.pending-preview')).to_contain_text('Draft that was rejected')
    field.fill('New draft')
    # Another tab writes at the held request's revision. The original request must
    # be rejected as stale rather than applying a second action to the newer scene.
    stale=held[0].request.post_data_json
    other=ctx.new_page()
    advanced=other.request.post(base+'/api/story',data={**stale,'requestId':secrets.token_hex(16),'message':'Cultivate'})
    assert advanced.ok
    with page.expect_response(lambda r:r.url.endswith('/api/story')) as conflict:
        held[0].continue_()
    assert conflict.value.status==409
    other.close()
    expect(button('Restore unsent text (1)')).to_be_visible()
    page.reload()
    expect(field).to_have_value('New draft')
    expect(button('Restore unsent text (1)')).to_be_visible()
    page.goto(base+'/?play=h-fire')
    expect(field).to_have_value('')
    expect(button('Restore unsent text (1)')).to_have_count(0)
    page.goto(base+'/?play=h')
    expect(field).to_have_value('New draft')
    button('Restore unsent text (1)').click()
    expect(field).to_have_value('New draft')
    button('Clear message').click()
    button('Restore unsent text (1)').click()
    expect(field).to_have_value('Draft that was rejected')
    page.reload()
    expect(field).to_have_value('Draft that was rejected')
    expect(button('Restore unsent text (1)')).to_have_count(0)
    assert not errors,errors
    ctx.close()
    browser.close()
    print('iPhone WebKit: whitespace clears, caret stays, no IME send, retry keeps fresh text, rejected draft recoverable')
