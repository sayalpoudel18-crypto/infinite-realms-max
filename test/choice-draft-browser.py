"""iPhone WebKit: suggestion mode does not overwrite words the player typed."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=12000)

with sync_playwright() as pw, pw.webkit.launch() as browser:
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/?play=h')
    textbox = page.get_by_role('textbox', name='Your message')
    choice = page.get_by_role('button', name='Investigate my spirit roots', exact=True)
    notice = page.locator('#choice-notice')
    turn = page.locator('.sub')
    page.get_by_role('button', name='Game menu', exact=True).click()
    page.locator('[data-panel="reading"] summary').click()
    page.get_by_label('When I tap a choice', exact=True).select_option('draft')
    page.get_by_role('button', name='Close', exact=True).click()

    player_words = 'I ask Lin why his hands are shaking'
    textbox.fill(player_words)
    choice.click()
    expect(textbox).to_have_value(player_words)
    expect(textbox).to_be_focused()
    expect(notice).to_contain_text('Your draft is still here')
    expect(turn).to_contain_text('Turn 0')
    expect(page.locator('.you')).to_have_count(0)
    page.reload()
    expect(textbox).to_have_value(player_words)
    choice.click()
    expect(textbox).to_have_value(player_words)
    page.get_by_role('button', name='Clear message', exact=True).click()
    expect(notice).to_be_empty()
    expect(textbox).to_have_value('')
    choice.click()
    expect(textbox).to_have_value('Investigate my spirit roots')
    expect(turn).to_contain_text('Turn 0')
    page.get_by_role('button', name='Send', exact=True).click()
    expect(page.locator('.gm').last).to_contain_text('star-shaped fracture')
    expect(turn).to_contain_text('Turn 1')
    expect(textbox).to_have_value('')

    # A separate quick action in instant mode does not consume a typed draft.
    page.get_by_role('button', name='Game menu', exact=True).click()
    setting = page.get_by_label('When I tap a choice', exact=True)
    if not setting.is_visible():
        page.locator('[data-panel="reading"] summary').click()
    setting.select_option('tap')
    page.get_by_role('button', name='Close', exact=True).click()
    textbox.fill('A different draft')
    page.get_by_role('button', name='Stats', exact=True).click()
    expect(page.locator('.you').last).to_contain_text('Show me my stats')
    expect(textbox).to_have_value('A different draft')
    assert not errors, errors
    print('iPhone WebKit: typed draft preserved through suggestion, reload and quick action; deliberate Send clears it')
