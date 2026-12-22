"""Play the opt-in side story through iPhone WebKit's game menu."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    page = browser.new_context(**pw.devices['iPhone 13']).new_page()
    page.goto(base+'/?play=h-fire')

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def send(line=None, control=None):
        draft = page.get_by_role('textbox', name='Your message')
        expect(draft).to_be_enabled()
        if control is None:
            draft.fill(line)
            control = button('Send')
        with page.expect_response(lambda r: r.url.endswith('/api/story')) as got:
            control.click()
        assert got.value.ok
        expect(draft).to_have_value('')
        return got.value.json()

    def side():
        button('Game menu').click()
        panel = page.locator('[data-panel="signal"]')
        if panel.get_attribute('open') is None:
            panel.locator('summary').click()
        return panel

    assert page.locator('[data-panel="signal"]').count()==0
    send('Inspect the pillar')
    state = send('Inspect the prism')
    for _ in range(36):
        if state['state']['progression']['level']>=4:
            break
        if 'Break through' in state['director']['options']:
            state=send('Take the Prism Trial independently')
        else:
            state=send('Rest' if state['state']['stats']['energy']<5 else 'Train to the next stage')
    assert state['state']['progression']['level']==4
    expect(side()).to_contain_text('An optional errand')
    send(control=button('Ask Jae about the second signal'))
    send('Go to Sect Archive')
    expect(side()).to_contain_text('signal schedule')
    send(control=button('Ask Wen about the signal schedule'))
    send('Go to Testing Plaza')
    page.reload()
    panel=side()
    expect(panel).to_contain_text('One breath between the calls')
    expect(button('Follow the second signal')).to_be_enabled()
    before=send(control=button('Sound the courier warning'))['state']
    assert before['secondSignal']['choice']=='warning'
    page.reload()
    expect(side()).to_contain_text('You cleared the lower landing')
    button('Close').click()
    result=send('Ask Jae about the second signal')
    assert result['state']['turn']==before['turn']
    assert 'remembers you sounded the warning' in result['narration']
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    print('iPhone WebKit: opt-in signal errand, menu buttons, archived clue and Jae recall after reload passed.')
