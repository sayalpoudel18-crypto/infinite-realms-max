"""A stale mobile tab cannot unlink a newer playthrough on the same device."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=12000)
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'])
    active, stale = guest.new_page(), guest.new_page()
    for page in (active, stale):
        page.goto(base+'/?play=h')
        expect(page.locator('.sub')).to_contain_text('Turn 0')

    def play(page, line):
        field = page.get_by_role('textbox', name='Your message')
        field.fill(line)
        with page.expect_response(lambda r: r.url.endswith('/api/story')) as result:
            page.get_by_role('button', name='Send', exact=True).click()
        return result.value

    def panel(page, section):
        page.get_by_role('button', name='Game menu', exact=True).click()
        details = page.locator(f'[data-panel="{section}"]')
        if details.get_attribute('open') is None:
            details.locator('summary').click()

    panel(active, 'delete')
    active.get_by_label('Type DELETE to confirm').fill('DELETE')
    active.get_by_role('button', name='Delete playthrough', exact=True).click()
    expect(active.locator('#storage-status')).to_contain_text('Playthrough deleted')
    active.get_by_role('button', name='Play Path of the Hollow Star', exact=True).click()
    expect(active.locator('.sub')).to_contain_text('Turn 0')
    assert play(active, 'Investigate my spirit roots').ok
    expect(active.locator('.sub')).to_contain_text('Turn 1')
    panel(active, 'notes')
    active.locator('#my-notes').fill('Note for the replacement run')

    stale.get_by_role('textbox', name='Your message').fill('Cultivate')
    requests=[]
    stale.on('request',lambda r:requests.append(r.url) if r.url.endswith('/api/story') else None)
    stale.get_by_role('button',name='Send',exact=True).click()
    expect(stale.get_by_role('alert')).to_contain_text('save link changed')
    expect(stale.get_by_role('textbox',name='Message awaiting confirmation')).to_have_value('Cultivate')
    assert requests==[]
    stale.get_by_role('button',name='Worlds',exact=True).click()
    stale.get_by_role('button',name='Continue Path of the Hollow Star',exact=True).click()
    expect(stale.locator('.sub')).to_contain_text('Turn 1')
    assert play(stale, 'Reset the game').ok
    stale.get_by_role('button',name='Start a separate run',exact=True).click()
    expect(stale.locator('.sub')).to_contain_text('Turn 0')
    assert play(stale, 'Cultivate').ok

    active.reload()
    expect(active.locator('.sub')).to_contain_text('Turn 1')
    expect(active.locator('.gm').filter(has_text='star-shaped fracture')).to_have_count(1)
    panel(active, 'notes')
    expect(active.locator('#my-notes')).to_have_value('Note for the replacement run')
    stale.reload()
    expect(stale.locator('.gm').last).to_contain_text('Qi')
    print('iPhone WebKit: stale restart creates a separate run; newer progress and note survive reload')
