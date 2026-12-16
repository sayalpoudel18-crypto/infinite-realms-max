"""Play the Hollow Star opening and rescue as an iPhone-profile WebKit guest."""
import os
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw:
    browser=pw.webkit.launch()
    context=browser.new_context(**pw.devices['iPhone 13'])
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(base+'/?play=h')
    def button(label):
        return page.get_by_role('button',name=label,exact=True)
    def send(line,choice=False):
        expect(button('Send')).to_be_enabled()
        if not choice:
            page.get_by_role('textbox',name='Your message').fill(line)
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:
            button(line if choice else 'Send').click()
        assert response.value.ok,line
        expect(button('Send')).to_be_enabled()
        return response.value.json()
    start=send('Ask Jae why he took the watch',True)
    assert start['state']['turn']==0 and 'My sister starts school' in start['narration']
    send('Ask Jae to check the watch roster',True)
    for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven',
                 'Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal',
                 'Go to Testing Plaza','Tell Lin about the murder plan']:
        done=send(line)
    assert 'order an audit' in done['narration']
    page.reload()
    after=send('Check on Jae',True)
    assert 'blank witness line' in after['narration']
    assert after['state']['turn']==done['state']['turn'] and after['state']['stats']==done['state']['stats']
    assert 'confirming Lin’s audit' in send('Read Wen Ruo’s sealed letter')['narration']
    assert not errors,errors
    browser.close()
    print('iPhone WebKit: motive, roster choice, rescue, reloaded payoff and Chapter II passed')
