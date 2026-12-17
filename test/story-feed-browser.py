"""Verify the transcript keeps its live log and reading position across replies."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser=pw.webkit.launch()
    ctx=browser.new_context(**pw.devices['iPhone 13'])
    page=ctx.new_page()
    page.goto(os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')+'/?play=h')
    field=page.get_by_role('textbox',name='Your message')
    feed=page.locator('#feed')
    button=page.get_by_role('button',name='Send',exact=True)
    def send(line):
        expect(button).to_be_enabled()
        field.fill(line)
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:
            button.click()
        assert response.value.ok
        expect(button).to_be_enabled()

    # Fill beyond the transcript cap so a reply must also remove old rows.
    for i in range(21):
        send(['Look around','What should I do next?','Show me my stats'][i%3])
    expect(feed.locator('.turn')).to_have_count(40)
    assert feed.evaluate("""el=>{
        window.oldLog=el; window.oldFirst=el.firstElementChild;
        window.anchor=el.children[8];
        el.scrollTop += window.anchor.getBoundingClientRect().top-el.getBoundingClientRect().top-15;
        window.anchorOffset=window.anchor.getBoundingClientRect().top-el.getBoundingClientRect().top;
        return el.scrollTop>0 && el.scrollHeight-el.scrollTop-el.clientHeight>40;
    }""")
    send('Ask Lin why the pillar went dark')
    assert feed.evaluate('el=>el===window.oldLog')
    assert feed.evaluate('el=>!el.contains(window.oldFirst) && el.contains(window.anchor)')
    assert feed.evaluate('el=>Math.abs(window.anchor.getBoundingClientRect().top-el.getBoundingClientRect().top-window.anchorOffset)<2')
    def reading(size=None,font=None):
        page.get_by_role('button',name='Game menu',exact=True).click()
        dialog=page.get_by_role('dialog',name='Game menu')
        if not dialog.get_by_label('Story text size').is_visible():
            dialog.get_by_text('Reading settings',exact=True).click()
        if size: dialog.get_by_label('Story text size').select_option(size)
        if font: dialog.get_by_label('Story font').select_option(font)
        dialog.get_by_role('button',name='Close',exact=True).click()

    reading(size='large',font='sans')
    assert feed.evaluate('el=>Math.abs(window.anchor.getBoundingClientRect().top-el.getBoundingClientRect().top-window.anchorOffset)<2'), 'Reading preferences shifted the passage'
    expect(feed).to_have_attribute('data-size','large')
    expect(feed).to_have_attribute('data-font','sans')
    expect(page.get_by_role('log',name='Story transcript')).to_have_count(1)
    expect(feed.locator('.turn')).to_have_count(40)
    feed.focus()
    assert feed.evaluate('el=>el===document.activeElement')
    feed.evaluate('el=>{el.scrollTop=el.scrollHeight}')
    reading(size='regular',font='serif')
    assert feed.evaluate('el=>el.scrollHeight-el.scrollTop-el.clientHeight<3')
    send('Look around')
    assert feed.evaluate('el=>el.scrollHeight-el.scrollTop-el.clientHeight<3')
    print('iPhone WebKit: live log stays mounted, font and size changes keep the passage, latest reply follows at bottom')
    ctx.close()
    browser.close()
