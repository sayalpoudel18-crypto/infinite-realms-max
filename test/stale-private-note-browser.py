"""A note typed in a deleted run cannot overwrite a replacement run’s note."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=12000)
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'], accept_downloads=True)
    active, stale = guest.new_page(), guest.new_page()
    for page in (active, stale):
        page.goto(base+'/?play=h')
        expect(page.locator('.sub')).to_contain_text('Turn 0')

    def open_panel(page, panel):
        button = page.get_by_role('button', name='Game menu', exact=True)
        if button.get_attribute('aria-expanded') == 'false':
            button.click()
        section = page.locator(f'[data-panel="{panel}"]')
        if section.get_attribute('open') is None:
            section.locator('summary').click()

    open_panel(stale, 'notes')
    stale.locator('#my-notes').fill('Original note')
    open_panel(active, 'delete')
    active.get_by_label('Type DELETE to confirm').fill('DELETE')
    active.get_by_role('button', name='Delete playthrough', exact=True).click()
    expect(active.locator('#storage-status')).to_contain_text('Playthrough deleted')
    active.get_by_role('button', name='Play Path of the Hollow Star', exact=True).click()
    expect(active.locator('.sub')).to_contain_text('Turn 0')
    open_panel(active, 'notes')
    note = active.locator('#my-notes')
    note.fill('Private note for the replacement')
    stale.locator('#my-notes').fill('Late edit in the old tab')

    active.reload()
    expect(active.locator('.sub')).to_contain_text('Turn 0')
    open_panel(active, 'notes')
    expect(note).to_have_value('Private note for the replacement')
    expect(stale.locator('#notes-status')).to_contain_text('This tab no longer has the current playthrough')
    with stale.expect_download() as saved:
        stale.get_by_role('button', name='Download private notes').click()
    assert Path(saved.value.path()).read_text() == 'Late edit in the old tab'
    ctx_count=len(guest.pages)
    assert ctx_count==2
    guest.close()
    print('iPhone WebKit: stale note is downloadable without replacing the newer run’s note')
