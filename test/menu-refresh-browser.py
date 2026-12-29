"""A late story response must not throw a phone reader back to the menu top."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    context=browser.new_context(**pw.devices['iPhone 13'])
    page=context.new_page();page.goto(base+'/?play=h')
    field=page.get_by_role('textbox',name='Your message')
    expect(field).to_be_enabled()
    held=[]
    page.route('**/api/story',lambda route:held.append(route),times=1)
    field.fill('What should I do next?')
    page.get_by_role('button',name='Send',exact=True).click()
    for _ in range(100):
        if held:break
        page.wait_for_timeout(20)
    assert len(held)==1
    page.get_by_role('button',name='Game menu',exact=True).click()
    tools=page.get_by_role('dialog',name='Game menu')
    tools.locator('[data-panel="cultivation"] summary').click()
    summary=tools.locator('[data-panel="share"] summary')
    summary.click()
    summary.focus()
    summary.evaluate('(el)=>el.scrollIntoView({block:"center"})')
    scroll=tools.evaluate('(el)=>el.scrollTop')
    assert scroll>100
    with page.expect_response(lambda r:r.url.endswith('/api/story')):
        held[0].continue_()
    expect(page.locator('.gm').last).to_contain_text('Choices you can act on')
    expect(summary).to_be_focused()
    expect(tools.locator('[data-panel="share"]')).to_have_attribute('open','')
    assert abs(tools.evaluate('(el)=>el.scrollTop')-scroll)<30
    page.keyboard.press('Escape')
    expect(page.get_by_role('button',name='Game menu',exact=True)).to_be_focused()
    expect(field).to_have_value('')
    context.close()
print('iPhone WebKit: in-flight reply preserves scrolled menu, expanded panel and keyboard focus')
