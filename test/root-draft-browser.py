"""Draft text belongs to a specific root playthrough, not the root picker or other guests."""
import os
from playwright.sync_api import expect,sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    owner=browser.new_context(**pw.devices['iPhone 13'])
    page,other=owner.new_page(),owner.new_page()
    guest=browser.new_context(**pw.devices['iPhone 13']).new_page()
    def button(p,label): return p.get_by_role('button',name=label,exact=True)
    def field(p): return p.get_by_role('textbox',name='Your message')
    def choose(p,id):
        if p.locator('#root-options').count()==0:
            button(p,'Choose a spirit root').click()
        p.locator('[data-root="'+id+'"]').click()
        expect(field(p)).to_be_enabled()
    def worlds(p): button(p,'Worlds').click()
    page.goto(base)
    choose(page,'h-fire')
    field(page).fill('  What does my Fire root do?  ')
    worlds(page)
    choose(page,'h-dual')
    expect(field(page)).to_have_value('')
    field(page).fill('Can I use both elements?')
    worlds(page)
    choose(page,'h-fire')
    expect(field(page)).to_have_value('  What does my Fire root do?  ')
    page.reload()
    expect(field(page)).to_have_value('  What does my Fire root do?  ')
    guest.goto(base)
    choose(guest,'h-fire')
    expect(field(guest)).to_have_value('')
    other.goto(base)
    choose(other,'h-fire')
    expect(field(other)).to_have_value('')
    # A different tab can delete this same run; the original unsent text
    # must never appear as a draft in a newly created run.
    button(other,'Game menu').click()
    other.locator('[data-panel="delete"] summary').click()
    other.get_by_label('Type DELETE to confirm').fill('DELETE')
    button(other,'Delete playthrough').click()
    expect(other.locator('#storage-status')).to_contain_text('Playthrough deleted')
    worlds(page)
    # Same-device deletion removes the shared local link. A stale tab
    # must stop at the identity guard before contacting the old server key.
    if page.locator('#root-options').count()==0:
        button(page,'Choose a spirit root').click()
    page.locator('[data-root="h-fire"]').click()
    expect(page.get_by_role('alert')).to_contain_text('save link changed')
    expect(page.get_by_role('textbox',name='Unsent text',exact=True)).to_have_value('  What does my Fire root do?  ')
    worlds(page)
    choose(page,'h-fire')
    expect(field(page)).to_have_value('')
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    button(page,'Game menu').click()
    page.locator('[data-panel="recovered"] summary').click()
    expect(page.get_by_label('Older unsent draft',exact=True)).to_have_value('  What does my Fire root do?  ')
    button(page,'Close').click()
    worlds(page)
    choose(page,'h-dual')
    expect(field(page)).to_have_value('Can I use both elements?')
    with page.expect_response(lambda r:r.url.endswith('/api/story')) as reply:
        button(page,'Send').click()
    assert reply.value.ok
    assert reply.value.json()['state']['turn']==0
    expect(field(page)).to_have_value('')
    print('iPhone WebKit: root-specific drafts, reload, guest/tab isolation and new-run deletion cleanup passed.')
