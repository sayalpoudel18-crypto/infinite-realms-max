"""Exercise a committed action with a lost response and a separate draft on reload."""
import os
from playwright.sync_api import expect, sync_playwright

engine=os.getenv('BROWSER','webkit')
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw:
    browser=getattr(pw,engine).launch()
    ctx=browser.new_context(**(pw.devices['iPhone 13'] if engine=='webkit' else {}))
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(base+'/?play=h')
    field=page.get_by_role('textbox',name='Your message')
    def button(label): return page.get_by_role('button',name=label,exact=True)
    expect(button('Send')).to_be_enabled()

    held=[]
    page.route('**/api/story',lambda route: held.append(route))
    field.fill('Cultivate')
    button('Send').click()
    expect(page.locator('.pending-preview')).to_contain_text('Cultivate')
    expect(field).to_have_value('')
    field.fill('  Ask Lin about the pillar  ')
    expect(button('Working…')).to_be_disabled()
    assert len(held)==1
    pending=held[0].request.post_data_json
    committed=held[0].fetch()
    assert committed.ok and committed.json()['state']['turn']==1
    held[0].abort()
    expect(button('Retry send')).to_be_enabled()
    expect(field).to_have_value('  Ask Lin about the pillar  ')

    replay=[]
    page.unroute('**/api/story')
    def forward(route):
        replay.append(route.request.post_data_json)
        route.continue_()
    page.route('**/api/story',forward)
    with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
        page.reload()
    assert replay==[pending]
    saved=got.value.json()
    assert saved['duplicate'] and saved['state']['turn']==1
    assert sum(t['who']=='player' and t['text']=='Cultivate' for t in saved['turns'])==1
    expect(button('Send')).to_be_enabled()
    expect(field).to_have_value('  Ask Lin about the pillar  ')

    other=ctx.new_page()
    other.goto(base+'/?play=h')
    expect(other.get_by_role('button',name='Send',exact=True)).to_be_enabled()
    expect(other.get_by_role('textbox',name='Your message')).to_have_value('')
    other.close()

    with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
        button('Send').click()
    assert got.value.json()['turns'][-2]['text']=='Ask Lin about the pillar'
    expect(field).to_have_value('')
    page.reload()
    expect(button('Send')).to_be_enabled()
    expect(field).to_have_value('')
    field.fill('Unsent text in the original run')
    page.goto(base+'/?play=h-fire')
    expect(button('Send')).to_be_enabled()
    expect(field).to_have_value('')
    field.fill('A different run’s draft')
    page.goto(base+'/?play=h')
    expect(field).to_have_value('Unsent text in the original run')
    if button('Game menu').is_visible():
        button('Game menu').click()
    page.get_by_text('Delete this playthrough',exact=True).click()
    expect(button('Delete playthrough')).to_be_enabled()
    page.get_by_label('Type DELETE to confirm').fill('DELETE')
    with page.expect_response(lambda r:r.url.endswith('/api/campaign') and r.request.method=='DELETE') as deleted:
        button('Delete playthrough').click()
    assert deleted.value.ok and deleted.value.json()['deleted']
    page.goto(base+'/?play=h')
    expect(button('Send')).to_be_enabled()
    expect(field).to_have_value('')
    page.goto(base+'/?play=h-fire')
    expect(field).to_have_value('A different run’s draft')
    button('Clear message').click()
    page.reload()
    expect(field).to_have_value('')
    assert not errors,errors
    print(engine+': lost reply recovered without reapplying turn; same-tab draft restored and cleared on send')
    ctx.close()
    browser.close()
