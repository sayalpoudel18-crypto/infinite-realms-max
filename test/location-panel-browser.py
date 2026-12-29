"""The location menu uses real travel commands and shares choice preferences."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page()
    p.goto(base+'/?play=h-fire')
    field=p.get_by_role('textbox',name='Your message')
    expect(field).to_be_enabled()
    def send(line):
        expect(field).to_be_enabled();field.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            p.get_by_role('button',name='Send',exact=True).click()
        assert got.value.ok;expect(field).to_have_value('')
        return got.value.json()
    def menu():
        p.get_by_role('button',name='Game menu',exact=True).click()
        expect(p.locator('#game-tools')).to_be_visible()
        panel=p.locator('[data-panel="locations"]')
        if panel.get_attribute('open') is None: panel.locator('summary').click()
        expect(panel.get_by_text('You are here:',exact=True)).to_be_visible()
        return panel
    def close():
        p.get_by_role('button',name='Close',exact=True).click()
    def action(panel,name):
        return panel.get_by_role('button',name='Go to '+name,exact=True)
    # Viewing menu adds no story entry; location unknown until folio.
    panel=menu();expect(action(panel,'Sect Archive')).to_be_enabled()
    expect(action(panel,'Sealed Chamber')).to_have_count(0)
    expect(p.locator('.story-title .sub')).to_contain_text('Turn 0')
    reading=p.locator('[data-panel="reading"]')
    if reading.get_attribute('open') is None: reading.locator('summary').click()
    p.locator('#choice-mode').select_option('draft')
    close()
    panel=menu();action(panel,'Sect Archive').click()
    expect(field).to_have_value('Go to Sect Archive')
    expect(p.locator('.story-title .sub')).to_contain_text('Turn 0')
    expect(p.locator('#game-tools')).not_to_be_visible()
    p.get_by_role('button',name='Clear message').click()
    for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven']:d=send(line)
    panel=menu();expect(action(panel,'Sealed Chamber')).to_be_disabled()
    expect(panel.get_by_text('The chamber entrance is beneath the Testing Plaza. Return to the plaza first.')).to_be_visible()
    expect(panel.get_by_text('Previous stop: Azure Sect — Testing Plaza')).to_be_visible()
    reading=p.locator('[data-panel="reading"]')
    if reading.get_attribute('open') is None: reading.locator('summary').click()
    p.locator('#choice-mode').select_option('tap')
    close()
    panel=menu()
    with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
        action(panel,'Azure Sect — Testing Plaza').click()
    d2=got.value.json();assert d2['state']['turn']==d['state']['turn']+1
    expect(field).to_have_value('')
    panel=menu();expect(action(panel,'Sealed Chamber')).to_be_enabled()
    with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
        action(panel,'Sealed Chamber').click()
    assert got.value.json()['state']['location']=='Sealed Chamber'
    expect(field).to_have_value('')
    for line in ['Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Continue to Chapter III']:d=send(line)
    panel=menu();expect(action(panel,'South Gate')).to_be_disabled()
    expect(action(panel,'Lantern Steps')).to_have_count(0)
    expect(action(panel,'Wayside Shelter')).to_have_count(0)
    close();send('Check Lin’s second seal')
    p.reload();expect(field).to_be_enabled()
    panel=menu();expect(action(panel,'South Gate')).to_be_enabled()
    with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got: action(panel,'South Gate').click()
    assert got.value.json()['state']['location']=='South Gate'
    expect(field).to_have_value('')
    send('Post the shared record')
    panel=menu();expect(action(panel,'Bell Tower')).to_be_enabled()
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    ctx.close()
    print('iPhone WebKit: free viewing, draft/tap, gated chamber and South Gate, reload, no unchosen lead, chapter ending revisit',flush=True)
    ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base+'/?play=p1')
    field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
    # Complete by using the actual suggested commands.
    for _ in range(14):
        response=send(p.locator('#action-choices button').first.get_attribute('data-v'))
        if response['state'].get('ending'): break
    assert response['state']['ending']
    panel=menu()
    for b in panel.get_by_role('button').all():expect(b).to_be_disabled()
    expect(panel.get_by_text('This adventure has ended. Start a separate game to travel again.').first).to_be_visible()
    close();ctx.close()
    print('iPhone WebKit: completed preset lists places for review only',flush=True)
    # An older backend lacking navigation still renders a playable screen.
    ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page()
    def strip(route):
        res=route.fetch();data=res.json();data.get('director',{}).pop('navigation',None);route.fulfill(response=res,json=data)
    p.route('**/api/campaign',strip);p.goto(base+'/?play=h')
    field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
    p.get_by_role('button',name='Game menu',exact=True).click();expect(p.locator('[data-panel="locations"]')).to_have_count(0)
    close();send('Inspect the pillar');ctx.close()
    print('iPhone WebKit: older backend without navigation renders and accepts actions',flush=True)
