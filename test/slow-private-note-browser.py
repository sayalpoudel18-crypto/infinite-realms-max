"""iPhone WebKit: a story reply must not interrupt a private note edit."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/?play=h')
    held = []
    page.route('**/api/story', lambda route: held.append(route))
    page.get_by_role('textbox', name='Your message').fill('Cultivate')
    page.get_by_role('button', name='Send', exact=True).click()
    expect(page.get_by_role('button', name='Working…')).to_be_visible()
    page.get_by_role('button', name='Game menu').click()
    dialog = page.get_by_role('dialog', name='Game menu')
    dialog.get_by_text('Private notes', exact=True).click()
    note = dialog.get_by_role('textbox', name='Saved on this device. Never sent to the game.')
    note.fill('My private note')
    note.evaluate("(el) => { window.noteBeforeReply = el; el.setSelectionRange(3, 10); }")
    expect(note).to_be_focused()
    assert len(held) == 1
    assert held[0].request.post_data_json['message'] == 'Cultivate'
    with page.expect_response(lambda response: response.url.endswith('/api/story')) as got:
        held[0].continue_()
    assert got.value.ok
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    expect(note).to_be_visible()
    assert note.evaluate('(el) => el === window.noteBeforeReply'), 'The reply replaced the live note editor'
    expect(note).to_be_focused()
    assert note.evaluate('(el) => [el.selectionStart, el.selectionEnd]') == [3, 10]
    page.keyboard.insert_text('new')
    expect(note).to_have_value('My new note')
    dialog.get_by_role('button', name='Close').click()
    page.reload()
    page.get_by_role('button', name='Game menu').click()
    dialog.get_by_text('Private notes', exact=True).click()
    expect(note).to_have_value('My new note')
    assert not errors, errors
    print('iPhone WebKit: private note stayed focused, kept its selection and saved through a slow reply')
