"""Play the opt-in side story through iPhone WebKit's game menu."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    page = browser.new_context(**pw.devices['iPhone 13']).new_page()
    root=os.getenv('SIGNAL_ROOT','h-fire')
    lead=os.getenv('SIGNAL_LEAD','schedule')
    route=os.getenv('SIGNAL_CHOICE','warning')
    page.goto(base+'/?play='+root)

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
    if lead=='schedule':
        send('Go to Sect Archive')
        expect(side()).to_contain_text('signal schedule')
        button('Close').click()
        before=send('Ask Wen about the signal schedule?')
        assert 'old duty sheet' in before['narration'] and not before['state']['secondSignal'].get('schedule')
        side()
        send(control=button('Ask Wen about the signal schedule'))
        send('Go to Testing Plaza')
        clue='One breath between the calls'
    else:
        before=send('Inspect the signal plate?')
        assert 'check the timing' in before['narration'] and not before['state']['secondSignal'].get('plate')
        side()
        send(control=button('Inspect the signal plate'))
        clue='worn notch'
    page.reload()
    panel=side()
    expect(panel).to_contain_text(clue)
    expect(button('Follow the second signal')).to_be_enabled()
    button('Close').click()
    state=send('Should I sound the courier warning?')
    assert 'couriers clear now' in state['narration'] and state['state']['secondSignal'].get('choice') is None
    for line,answer in [('What happens if I follow the second signal?', 'longer route'),
                        ('Do not sound the courier warning', 'Nothing is queued'),
                        ('Follow the second signal later', 'Nothing is queued')]:
        result=send(line)
        assert answer in result['narration']
        assert result['state']==state['state']
    expect(side()).to_contain_text(clue)
    before=send(control=button('Sound the courier warning' if route=='warning' else 'Follow the second signal'))['state']
    assert before['secondSignal']['choice']==route
    page.reload()
    expect(side()).to_contain_text('You cleared the lower landing' if route=='warning' else 'You traced the source')
    button('Close').click()
    result=send('Ask Jae about the second signal')
    assert result['state']['turn']==before['turn']
    assert ('remembers you sounded the warning' if route=='warning' else 'remembers you followed') in result['narration']
    if lead=='plate':
        side()
        review=send(control=button('Review the signal plate finding'))
        assert clue in review['narration'] and review['state']==result['state']
    send('Go to Sect Archive')
    page.reload()
    if lead=='schedule':
        side()
        review=send(control=button('Review Wen’s signal schedule'))
        assert clue in review['narration'] and 'Jae remembers' not in review['narration']
    else:
        review=send('Ask Wen about the signal schedule')
        assert 'didn’t record the signal schedule' in review['narration'] and 'Jae remembers' not in review['narration']
    assert review['state']['turn']==before['turn']+1
    assert review['state']['secondSignal']==before['secondSignal']
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    print('iPhone WebKit: '+root+' '+lead+' '+route+' completed and earned record reviewed without modifying save.')
