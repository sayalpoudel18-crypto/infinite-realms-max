"""Custom adventures update other library tabs without interrupting an active story."""
import os
from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('BASE_URL', 'http://127.0.0.1:3134')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    context = browser.new_context(**pw.devices['iPhone 13'])
    other_guest = browser.new_context(**pw.devices['iPhone 13'])
    shelf = context.new_page()
    shelf.goto(BASE)
    shelf.get_by_role('button', name='Your games', exact=True).click()
    shelf_search = shelf.get_by_role('searchbox',name='Search')
    shelf_search.fill('Paper Moon')

    player = context.new_page()
    player.goto(BASE + '/?play=h')
    expect(player.locator('.sub')).to_contain_text('Turn 0')
    draft = player.get_by_role('textbox',name='Your message')
    draft.fill('Ask Lin what the pillar means')
    guest = other_guest.new_page()
    guest.goto(BASE)
    guest.get_by_role('button',name='Your games',exact=True).click()

    creator = context.new_page()
    creator.goto(BASE)
    creator.get_by_role('button',name='New game',exact=True).click()
    creator.locator('#create-adventure select[name=genre]').select_option('Fantasy')
    creator.get_by_label('Setting',exact=True).fill('Paper Moon')
    creator.get_by_label('Hero',exact=True).fill('Kai')
    creator.get_by_role('button',name='Create adventure',exact=True).click()
    expect(creator.locator('#story-heading')).to_have_text('Paper Moon')
    creator.locator('.sug .pick').first.click()
    expect(creator.locator('.sub')).to_contain_text('Turn 1')

    expect(shelf_search).to_have_value('Paper Moon')
    card = shelf.get_by_role('button',name='Continue Paper Moon',exact=True)
    expect(card).to_be_visible()
    expect(guest.get_by_role('button',name='Continue Paper Moon',exact=True)).to_have_count(0)
    expect(draft).to_have_value('Ask Lin what the pillar means')
    expect(player.locator('.sub')).to_contain_text('Turn 0')

    # Pinning in a second tab updates the existing library's controls only.
    creator.get_by_role('button',name='Worlds',exact=True).click()
    creator.get_by_role('button',name='Your games',exact=True).click()
    creator.get_by_role('button',name='Pin Paper Moon',exact=True).click()
    expect(shelf.get_by_role('button',name='Unpin Paper Moon',exact=True)).to_be_visible()
    card.click()
    expect(shelf.locator('.sub')).to_contain_text('Turn 1')
    expect(shelf.get_by_role('textbox',name='Your message')).to_have_value('')
    print('iPhone WebKit: same-device custom cards and pins sync; active draft and separate guest stay isolated')
    context.close()
    other_guest.close()
