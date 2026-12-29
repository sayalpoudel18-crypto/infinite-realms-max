"""WCAG 2.2 text-spacing adaptations at a 320 CSS-pixel phone width."""
import os
from playwright.sync_api import expect,sync_playwright

BASE=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
# User style override values from https://www.w3.org/WAI/WCAG22/Understanding/text-spacing
SPACING='* {line-height:1.5!important; letter-spacing:.12em!important; word-spacing:.16em!important} p {margin-bottom:2em!important}'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    profile={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568}}
    page=browser.new_context(**profile).new_page()
    def button(name): return page.get_by_role('button',name=name,exact=True)
    def check(label):
        bad=page.evaluate("""() => {
          const width=document.documentElement.clientWidth;
          const bad=[];
          if (document.documentElement.scrollWidth>width) bad.push(['document',document.documentElement.scrollWidth,width]);
          for (const el of document.querySelectorAll('button,summary,h1,h2,h3,.tag,.root-choice,.turn')) {
            if (!el.getClientRects().length) continue;
            const r=el.getBoundingClientRect();
            if (r.right>width+1 || r.left<-1 || el.scrollWidth>el.clientWidth+1)
              bad.push([el.tagName,el.textContent.trim().slice(0,65),r.left,r.right,el.scrollWidth,el.clientWidth]);
          }
          return bad;
        }""")
        assert not bad,(label,bad)
    page.goto(BASE)
    page.add_style_tag(content=SPACING)
    check('featured')
    button('Search & discover').click()
    check('library')
    button('Choose a spirit root').click()
    check('root picker')
    page.locator('[data-root="h-dual"]').click()
    field=page.get_by_role('textbox',name='Your message')
    expect(field).to_be_enabled()
    check('story')
    button('Game menu').click()
    menu=page.get_by_role('dialog',name='Game menu')
    menu.get_by_text('Reading settings',exact=True).click()
    menu.get_by_label('Story text size').select_option('large')
    menu.get_by_label('Story font').select_option('sans')
    check('reading menu')
    page.keyboard.press('Escape')
    expect(button('Game menu')).to_be_focused()
    check('large story')
    field.fill('What is my spirit root?')
    pending=[]
    page.route('**/api/story',lambda route:pending.append(route))
    button('Send').click()
    expect(button('Working…')).to_be_disabled()
    check('working')
    for _ in range(100):
        if pending: break
        page.wait_for_timeout(20)
    assert len(pending)==1
    pending[0].abort()
    expect(button('Retry send')).to_be_enabled()
    check('retry')
    button('Retry send').click()
    for _ in range(100):
        if len(pending)==2: break
        page.wait_for_timeout(20)
    assert len(pending)==2
    with page.expect_response(lambda r:r.url.endswith('/api/story')):
        pending[1].continue_()
    expect(button('Send')).to_be_enabled()
    expect(field).to_have_value('')
    expect(page.locator('.gm').last).to_contain_text('Fire and Water')
    check('reply')
    print('320px WebKit: adapted spacing, root picker, library, readable conversation and keyboard menu passed')
