"""Copy a draft and a pending message while the save server is unavailable."""
import os
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13'])
    page=ctx.new_page()
    page.goto(base+'/?play=h')
    field=page.get_by_role('textbox',name='Your message',exact=True)
    def button(label): return page.get_by_role('button',name=label,exact=True)
    expect(button('Send')).to_be_enabled()
    held=[]
    page.route('**/api/story',lambda route: held.append(route))
    field.fill('Cultivate')
    button('Send').click()
    expect(page.locator('.pending-preview')).to_contain_text('Cultivate')
    draft='  Ask Lin about the pillar  '
    field.fill(draft)
    assert len(held)==1
    request=held[0].request.post_data_json
    response=held[0].fetch()
    assert response.ok and response.json()['state']['turn']==1
    held[0].abort()
    expect(button('Retry send')).to_be_enabled()
    replay=[]
    page.unroute('**/api/story')
    def forward(route):
        replay.append(route.request.post_data_json)
        route.continue_()
    page.route('**/api/story',forward)
    loads=[]
    def unavailable(route):
        loads.append(route.request.post_data_json)
        route.fulfill(status=503,json={'error':'Save server temporarily unavailable.'})
    page.route('**/api/campaign',unavailable)
    page.reload()
    expect(page.get_by_role('alert')).to_contain_text('Save server temporarily unavailable.')
    expect(button('Retry loading')).to_be_enabled()
    expect(button('Start a separate playthrough')).to_have_count(0)
    unsent=page.get_by_role('textbox',name='Unsent text',exact=True)
    pending=page.get_by_role('textbox',name='Message awaiting confirmation',exact=True)
    expect(unsent).to_have_value(draft,timeout=2500)
    expect(pending).to_have_value('Cultivate')
    expect(unsent).to_have_attribute('readonly','')
    expect(pending).to_have_attribute('readonly','')
    assert len(loads)==1 and loads[0]['resumeOnly'] is True and replay==[]
    page.unroute('**/api/campaign',unavailable)
    with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
        button('Retry loading').click()
    saved=got.value.json()
    assert replay==[request] and saved['duplicate'] and saved['state']['turn']==1
    assert sum(t['who']=='player' and t['text']=='Cultivate' for t in saved['turns'])==1
    expect(field).to_have_value(draft)
    expect(button('Send')).to_be_enabled()
    expect(pending).to_have_count(0)
    expect(unsent).to_have_count(0)
    ctx.close()
    print('iPhone WebKit: copyable drafts during outage, read-only retry, and no duplicate action')
