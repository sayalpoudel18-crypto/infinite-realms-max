"""Draft-mode choices apply consistently to paid training and side-story actions."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13'])
    page=ctx.new_page();page.goto(base+'/?play=h-fire')
    field=page.get_by_role('textbox',name='Your message')
    expect(field).to_be_enabled()
    actions=[]
    page.on('request',lambda r:actions.append(r.post_data_json) if r.url.endswith('/api/story') else None)
    def panel(which):
        menu=page.get_by_role('button',name='Game menu',exact=True)
        if menu.get_attribute('aria-expanded')!='true':menu.click()
        details=page.locator('[data-panel="'+which+'"]')
        if details.get_attribute('open') is None:details.locator('summary').click()
        return details
    panel('reading').get_by_label('When I tap a choice').select_option('draft')
    skill=panel('cultivation').get_by_role('button',name='Use Ember Thread',exact=True)
    expect(skill).to_be_enabled()
    skill.click()
    expect(field).to_have_value('Use Ember Thread')
    expect(field).to_be_focused()
    assert not actions
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    page.reload();expect(field).to_have_value('Use Ember Thread')
    field.fill('My own unfinished question')
    panel('cultivation').get_by_role('button',name='Train to the next stage',exact=True).click()
    expect(field).to_have_value('My own unfinished question')
    expect(page.locator('#choice-notice')).to_contain_text('Your draft is still here')
    assert not actions
    page.get_by_role('button',name='Clear message',exact=True).click()
    panel('cultivation').get_by_role('button',name='Use Ember Thread',exact=True).click()
    expect(field).to_have_value('Use Ember Thread')
    with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
        page.get_by_role('button',name='Send',exact=True).click()
    assert got.value.ok and got.value.json()['state']['turn']==1
    expect(field).to_have_value('')
    assert len(actions)==1
    panel('reading').get_by_label('When I tap a choice').select_option('tap')
    with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
        panel('cultivation').get_by_role('button',name='Use Ember Thread',exact=True).click()
    assert got.value.ok and got.value.json()['state']['turn']==2
    expect(field).to_have_value('')
    assert len(actions)==2
    ctx.close()
print('iPhone WebKit: draft mode protects paid menu actions, unsent text and reload; tap mode still executes once')
