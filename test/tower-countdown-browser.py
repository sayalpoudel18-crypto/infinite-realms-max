"""A guest can check the Tower timer without advancing it."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/?play=t')
    box = page.get_by_role('textbox', name='Your message')

    def send(message, turn, fragment=None):
        expect(box).to_be_enabled()
        box.fill(message)
        page.get_by_role('button', name='Send', exact=True).click()
        expect(box).to_have_value('')
        expect(page.locator('.sub')).to_contain_text(f'Turn {turn}')
        if fragment:
            expect(page.locator('.gm').last).to_contain_text(fragment)

    def check_menu(fragment):
        page.get_by_role('button', name='Game menu', exact=True).click()
        drawer = page.get_by_role('dialog', name='Game menu')
        story = drawer.locator('[data-panel="story"]')
        if story.get_attribute('open') is None:
            story.locator('summary').click()
        expect(story).to_contain_text(fragment)
        drawer.get_by_role('button', name='Close', exact=True).click()

    check_menu('8 turns until the first cull')
    send('Read the interface log', 1, 'Ninety-nine earlier attempts')
    for i in range(6):
        send('Go to Tower Lobby' if i % 2 else 'Go to Stairwell Landing', 2 + i)
    page.reload()
    check_menu('1 turn until the first cull')
    send('How long until the first cull?', 7, '1 turn until the first cull')
    send('Go to Stairwell Landing', 8, 'countdown flashes red')
    check_menu('The first cull has begun')
    send('Go to Tower Lobby', 9)
    send('Show Kade the attempt log', 9, 'The cull has started')
    assert not errors, errors
    print('iPhone WebKit: Tower menu, typed countdown, the cull boundary, and saved progress passed')
