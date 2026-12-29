"""Mastery hints on a small iPhone-screen, driven by real saved technique uses."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(**pw.devices['iPhone 13'])
    page = guest.new_page()
    page.goto(base + '/?play=h-fire')
    panel = page.locator('[data-panel="cultivation"]')
    ember = panel.locator('.technique').filter(has=page.get_by_role('button', name='Use Ember Thread', exact=True))
    field = page.get_by_role('textbox', name='Your message')

    def open_guide():
        menu = page.get_by_role('button', name='Game menu', exact=True)
        if menu.get_attribute('aria-expanded') != 'true':
            menu.click()
        if panel.get_attribute('open') is None:
            panel.locator('summary').click()

    def send(text=None, button=None):
        if button is None:
            field.fill(text)
            button = page.get_by_role('button', name='Send', exact=True)
        with page.expect_response(lambda r: r.url.endswith('/api/story') and r.request.method == 'POST') as result:
            button.click()
        assert result.value.ok
        expect(field).to_be_enabled()
        return result.value.json()

    for inquiry in ('Ask Lin about Ember Thread', 'Ask Examiner Lin how Ember Thread works', 'Tell me about Ember Thread'):
        answer = send(inquiry)
        assert answer['state']['turn'] == 0 and '12 Qi, 2 energy' in answer['narration']
        assert 'No action taken' in answer['narration']
    for probe in ('Use Ember Thread on the door','Use Ember Thread without spending Qi','Use Ember Thread; rest'):
        answer = send(probe)
        assert answer['state']['turn']==0 and answer['state'].get('techniqueMastery') is None
        assert 'No Qi or time spent' in answer['narration']
    open_guide()
    expect(ember).to_contain_text('3 more successful uses to reach Practiced')
    expect(ember).to_contain_text('1 less energy')
    for _ in range(3):
        open_guide()
        send(button=ember.get_by_role('button', name='Use Ember Thread', exact=True))
    page.reload()
    open_guide()
    expect(ember).to_contain_text('3 more successful uses to reach Mastered')
    expect(ember).to_contain_text('2 less Qi')
    expect(ember).to_contain_text('12 Qi · 1 energy')
    page.get_by_role('button', name='Close', exact=True).click()
    answer = send('How many more uses until I master Ember Thread?')
    assert answer['state']['turn'] == 3 and '3 more successful uses' in answer['narration']
    assert not page.evaluate('document.documentElement.scrollWidth > window.innerWidth')
    refill = browser.new_context(**pw.devices['iPhone 13'])
    page2 = refill.new_page()
    page2.goto(base + '/?play=h-fire')
    field2 = page2.get_by_role('textbox', name='Your message')
    field2.fill('Use Still Breath')
    with page2.expect_response(lambda r: r.url.endswith('/api/story') and r.request.method == 'POST') as result:
        page2.get_by_role('button', name='Send', exact=True).click()
    assert result.value.ok
    data = result.value.json()
    assert data['state']['stats']['qi'] == 100 and 'recover 8 Qi' in data['narration']
    expect(field2).to_have_value('')
    expect(page2.locator('.turn.gm').filter(has_text='You slow your breathing until the Qi settles. You recover 8 Qi.')).to_be_visible()
    refill.close()
    guest.close()
    print('iPhone WebKit: mastery counts and real costs stay consistent after reload')
