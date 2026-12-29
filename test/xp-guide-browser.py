"""The XP guide and menu use the same saved progression on a narrow phone."""
import os
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    profile={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568}}
    guest=browser.new_context(**profile)
    page=guest.new_page()
    page.goto(base+'/?play=h-fire')
    field=page.get_by_role('textbox',name='Your message',exact=True)
    button=lambda label: page.get_by_role('button',name=label,exact=True)
    def send(line):
        field.fill(line)
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
            button('Send').click()
        assert got.value.ok
        expect(field).to_have_value('')
        return got.value.json()
    def menu(xp, qi):
        button('Game menu').click()
        panel=page.locator('[data-panel="cultivation"]')
        if panel.get_attribute('open') is None:
            panel.locator('summary').click()
        expect(panel.locator('#stage-requirements')).to_have_text(f'Next stage requirements: XP {xp}/3 · Qi {qi}/100')
        button('Close').click()
    menu(0,92)
    guide=send('How can I earn XP?')
    assert guide['state']['turn']==0 and 'Ember Thread: 2 XP' in guide['narration']
    assert 'Steam Spiral: 3 XP' not in guide['narration']
    for line,answer in [('How much energy do I need for my next stage?','12 energy'),
        ('Ask Lin how much energy will it take to reach the next stage','3 cultivation turns'),
        ('How much energy does cultivating cost?','One cultivation turn costs 4 energy')]:
        cost=send(line)
        assert cost['state']==guide['state'] and answer in cost['narration']
    qi=send('How do I recover Qi?')
    assert qi['state']==guide['state'] and 'Still Breath: recover 8 Qi for 3 energy' in qi['narration']
    assert 'Rest restores HP and energy, not Qi' in qi['narration']
    trained=send('Cultivate')['state']
    assert trained['stats']['xp']==1 and trained['stats']['qi']==100
    page.reload()
    menu(1,100)
    full=send('How can I refill my Qi?')
    assert full['state']==trained and 'Qi is already full' in full['narration']
    carry=send('Will I keep my Qi after I advance?')
    assert carry['state']==trained and 'Qi resets to 0' in carry['narration']

    guide=send('How much XP do I need for my next stage?')
    assert guide['state']==trained
    assert 'XP: 1/3 (2 more needed)' in guide['narration']
    assert 'Qi: 100/100' in guide['narration']
    away=send('Go to Sect Archive')['state']
    advice=send('How can I earn XP?')
    assert advice['state']==away and 'Return to the Testing Plaza to practice footwork' in advice['narration']
    send('Go to Testing Plaza')
    send('Practice footwork')
    ready=send('Practice footwork')['state']
    page.reload()
    advice=send('How can I earn XP?')
    assert 'already have enough XP for the next stage' in advice['narration'] and advice['state']==ready
    budget=send('How much energy until the next stage?')
    assert '4 energy' in budget['narration'] and '1 cultivation turn' in budget['narration'] and budget['state']==ready
    result=send('Cultivate')
    assert result['state']['progression']['level']==2 and result['state']['stats']['energy']==ready['stats']['energy']-4
    assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
    guest.close()
    print('320px iPhone WebKit: XP guide and menu agree before and after reload without spending a turn.')
