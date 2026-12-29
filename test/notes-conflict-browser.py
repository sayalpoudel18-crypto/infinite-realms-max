"""Concurrent private edits never silently replace another tab's saved note."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=10000)
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
    a,b=[ctx.new_page() for _ in range(2)]
    def open_notes(p):
        btn=p.get_by_role('button',name='Game menu',exact=True)
        if btn.get_attribute('aria-expanded')=='false':btn.click()
        panel=p.locator('[data-panel="notes"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        return p.locator('#my-notes')
    def stored(p,value):
        p.wait_for_function("(value)=>localStorage.getItem('irm-v1-notes-h')===value",arg=value)
    for p in (a,b):p.goto(base+'/?play=h')
    an=open_notes(a);an.fill('Common starting note');stored(a,'Common starting note')
    b.reload();bn=open_notes(b);expect(bn).to_have_value('Common starting note')
    an.fill('A saved an updated note');stored(a,'A saved an updated note')
    bn.fill('B wrote a different note')
    conflict=b.locator('#notes-conflict')
    expect(conflict).to_be_visible()
    expect(conflict.locator('#saved-note-version')).to_have_text('A saved an updated note')
    expect(bn).to_have_value('B wrote a different note')
    stored(b,'A saved an updated note')
    with b.expect_download() as got:b.get_by_role('button',name='Download private notes').click()
    assert Path(got.value.path()).read_text()=='B wrote a different note'
    # A conflict draft survives reload, without writing over the saved note.
    b.reload();bn=open_notes(b)
    expect(bn).to_have_value('B wrote a different note');expect(conflict).to_be_visible()
    stored(b,'A saved an updated note')
    an.fill('A saved again');stored(a,'A saved again')
    b.get_by_role('button',name='Save my version',exact=True).click()
    expect(conflict.locator('#saved-note-version')).to_have_text('A saved again')
    stored(b,'A saved again')
    b.get_by_role('button',name='Save my version',exact=True).click()
    expect(conflict).to_be_hidden();stored(b,'B wrote a different note')
    # A's old edit has a choice, but accepting latest doesn't mutate the shared note.
    an.fill('A stale draft');ac=a.locator('#notes-conflict')
    expect(ac).to_be_visible();expect(ac.locator('#saved-note-version')).to_have_text('B wrote a different note')
    a.get_by_role('button',name='Discard my edit and use saved note',exact=True).click()
    expect(ac).to_be_hidden();expect(an).to_have_value('B wrote a different note');stored(a,'B wrote a different note')
    # Several rapid inputs from the same tab are not confused with another-tab edits.
    an.evaluate("(el)=>{for(const value of ['One','Two','Three']){el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));}}")
    stored(a,'Three');expect(ac).to_be_hidden()
    a.reload();expect(open_notes(a)).to_have_value('Three')
    # A recovered draft belongs to its save key, not just the world card.
    bn.fill('B unsaved text from the old run');expect(conflict).to_be_visible()
    panel=a.locator('[data-panel="delete"]')
    if panel.get_attribute('open') is None:panel.locator('summary').click()
    a.get_by_label('Type DELETE to confirm').fill('DELETE')
    a.get_by_role('button',name='Delete playthrough',exact=True).click()
    expect(a.locator('#storage-status')).to_contain_text('Playthrough deleted')
    a.get_by_role('button',name='Play Path of the Hollow Star',exact=True).click()
    expect(a.locator('.sub')).to_contain_text('Turn 0')
    an=open_notes(a);an.fill('Replacement note');stored(a,'Replacement note')
    b.reload();bn=open_notes(b)
    expect(bn).to_have_value('Replacement note')
    expect(conflict).to_be_hidden()
    assert b.evaluate("sessionStorage.getItem('irm-v1-note-draft-h')") is None
    stored(b,'Replacement note')
    ctx.close()
print('iPhone WebKit: conflict recovery, reload, stale confirmation, explicit save/discard, and rapid typing passed')
