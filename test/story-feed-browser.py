"""Verify the transcript keeps its live log and reading position across replies."""
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser=pw.webkit.launch()
    ctx=browser.new_context(**pw.devices['iPhone 13'])
    page=ctx.new_page()
    page.goto('http://127.0.0.1:3134/?play=h')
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
    expect(page.get_by_role('log',name='Story transcript')).to_have_count(1)
    expect(feed.locator('.turn')).to_have_count(40)
    feed.focus()
    assert feed.evaluate('el=>el===document.activeElement')
    feed.evaluate('el=>{el.scrollTop=el.scrollHeight}')
    send('Look around')
    assert feed.evaluate('el=>el.scrollHeight-el.scrollTop-el.clientHeight<3')
    print('iPhone WebKit: same live log, rolling transcript preserves reading position, latest reply follows at bottom')
    ctx.close()
    browser.close()
