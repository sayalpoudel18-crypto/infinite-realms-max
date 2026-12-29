"""Recover a tapped choice after a revision conflict or unknown network outcome."""
import os,secrets
from playwright.sync_api import expect,sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13'])
    page=ctx.new_page()
    field=page.get_by_role('textbox',name='Your message')
    button=lambda name:page.get_by_role('button',name=name,exact=True)
    page.goto(base+'/?play=h')
    expect(button('Send')).to_be_enabled()
    held=[]
    page.route('**/api/story',lambda route:held.append(route))
    field.fill('Keep this newer thought')
    choice=page.locator('.sug .pick').first
    action=choice.get_attribute('data-v')
    choice.click()
    expect(page.locator('.pending-preview')).to_contain_text(action)
    expect(field).to_have_value('Keep this newer thought')
    request=held[0].request.post_data_json
    assert request['fromComposer'] is False
    other=ctx.new_page()
    advanced=other.request.post(base+'/api/story',data={**request,'message':'Cultivate','requestId':secrets.token_hex(16)})
    assert advanced.ok and advanced.json()['state']['turn']==1
    with page.expect_response(lambda r:r.url.endswith('/api/story')) as conflict:
        held[0].continue_()
    assert conflict.value.status==409
    expect(button('Restore unsent text (1)')).to_be_visible()
    expect(field).to_have_value('Keep this newer thought')
    page.unroute('**/api/story')
    page.reload()
    expect(button('Restore unsent text (1)')).to_be_visible()
    expect(field).to_have_value('Keep this newer thought')
    button('Restore unsent text (1)').click()
    expect(field).to_have_value('Keep this newer thought')
    button('Clear message').click()
    button('Restore unsent text (1)').click()
    expect(field).to_have_value(action)
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    with page.expect_response(lambda r:r.url.endswith('/api/story')) as restored:
        button('Send').click()
    assert restored.value.ok and restored.value.json()['state']['turn']==2
    expect(field).to_have_value('')
    expect(button('Restore unsent text (1)')).to_have_count(0)

    # A quick action really committed, but the response never reached the client.
    held.clear()
    page.route('**/api/story',lambda route:held.append(route))
    field.fill('Draft while the choice is pending')
    choice=page.locator('.sug .pick').first
    next_action=choice.get_attribute('data-v')
    choice.click()
    expect(page.locator('.pending-preview')).to_contain_text(next_action)
    request=held[0].request.post_data_json
    commit=held[0].fetch()
    assert commit.ok and commit.json()['state']['turn']==3
    held[0].abort()
    expect(button('Retry send')).to_be_enabled()
    page.unroute('**/api/story')
    page.route('**/api/campaign',lambda r:r.fulfill(status=503,json={'error':'Save server temporarily unavailable.'}))
    page.reload()
    expect(page.get_by_role('alert')).to_contain_text('Save server temporarily unavailable.')
    expect(page.get_by_role('textbox',name='Unsent text',exact=True)).to_have_value('Draft while the choice is pending')
    expect(page.get_by_role('textbox',name='Message awaiting confirmation',exact=True)).to_have_value(next_action)
    page.unroute('**/api/campaign')
    with page.expect_response(lambda r:r.url.endswith('/api/story')) as replay:
        button('Retry loading').click()
    assert replay.value.request.post_data_json==request
    assert replay.value.json()['duplicate'] and replay.value.json()['state']['turn']==3
    expect(field).to_have_value('Draft while the choice is pending')
    expect(button('Restore unsent text (1)')).to_have_count(0)
    expect(button('Send')).to_be_enabled()
    print('iPhone WebKit: tapped choices recover without overwriting drafts or duplicating committed turns')
