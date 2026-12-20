"""Cover mobile reflow, readable controls and keyboard focus as a guest."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    profile = {**pw.devices['iPhone 13'], 'viewport': {'width': 320, 'height': 568}}
    phone = browser.new_context(**profile)
    page = phone.new_page()
    page.goto(base)
    page.get_by_role('button', name='Play Path of the Hollow Star', exact=True).click()
    def no_horizontal_scroll():
        assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
    no_horizontal_scroll()
    page.locator('#game-menu').click()
    menu = page.get_by_role('dialog', name='Game menu')
    menu.get_by_text('Reading settings', exact=True).click()
    size = menu.get_by_label('Story text size')
    font = menu.get_by_label('Story font')
    no_horizontal_scroll()
    for control in (size, font):
        expect(control).to_have_css('font-size', '16px')
    size.select_option('large')
    font.select_option('sans')
    page.keyboard.press('Escape')
    turn = page.locator('#feed .gm').first
    expect(turn).to_have_css('font-size', '20px')
    expect(page.locator('#feed')).to_have_attribute('data-font', 'sans')
    no_horizontal_scroll()
    suggestion = page.locator('.sug .pick').first
    page.locator('#feed').focus()
    page.keyboard.press('Tab')
    expect(suggestion).to_be_focused()
    expect(suggestion).to_have_css('outline-width', '2px')
    expect(suggestion).to_have_css('outline-offset', '-3px')
    suggestion.press('Enter')
    expect(page.locator('#feed .gm')).to_have_count(2)
    page.reload()
    expect(page.locator('#feed .gm').first).to_have_css('font-size', '20px')
    expect(page.locator('#feed')).to_have_attribute('data-font', 'sans')
    no_horizontal_scroll()
    print('320px iPhone WebKit: phone reading controls, keyboard action, and preferences after reload passed')
