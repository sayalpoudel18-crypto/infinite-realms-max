"""Mobile guests switch topics and ask short follow-ups after reopening."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw:
    browser=pw.webkit.launch()
    for ending,choice,width in [('court','Ask Odile to testify',320),('chancellor','Keep Odile out of it',390)]:
        config=dict(pw.devices['iPhone 13'])
        config['viewport']={'width':width,'height':844}
        ctx=browser.new_context(**config)
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play=v')
        field=page.get_by_role('textbox',name='Your message')
        def send(line,pattern=None):
            expect(field).to_be_enabled(timeout=20000)
            field.fill(line)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                page.get_by_role('button',name='Send',exact=True).click()
            assert got.value.ok,line
            expect(field).to_have_value('')
            expect(field).to_be_enabled()
            data=got.value.json()
            if pattern: assert pattern in data['narration'],(line,data['narration'])
            return data
        send('Ask her about the seal','Who do you want to ask?')
        send('Ask Odile about the seal','Crown’s seal to me')
        send('Inspect the engagement contract')
        send('What does that mean?','did not come from the Crown')
        page.reload()
        send('Ask what it means','did not come from the Crown')
        send('Ask her about the seal','shallow notch')
        page.reload()
        before=send('Ask what it means','shallow notch')['state']
        for line,expected in [('Can you explain that?','shallow notch'),('Ask him about the ink','Do you mean Odile'),('Ask her about dragons','don’t know about that'),('Ask her about the ink and then Rest','one question at a time')]:
            after=send(line,expected)['state']
            assert after==before,(line,after,before)
        send(choice)
        send('Compare the signature ink')
        send('Ask her about the ink','iron-gall')
        page.reload()
        send('What does that mean?','not who held the pen')
        send('Go to Ballroom Gallery')
        send('Ask Voss about the ink','iron-gall')
        page.reload()
        send('Ask what it means','ink does not identify the hand')
        send('Ask him about the land deeds','haven’t checked the land deeds')
        send('Ask him about the courier','haven’t listened to the gallery gossip')
        send('Listen to the gossip in the gallery')
        send('Ask him about the courier','quiet hands')
        page.reload()
        send('Can you explain that?','discretion is not a crime')
        send('Go to Chancellery Archive')
        send('Search the Chancellery archive')
        send('Go to Ballroom Gallery')
        send('Ask him about the land deeds','Who do you want to ask?')
        send('Ask Voss about the land deeds','pre-signed')
        page.reload()
        assert not send('What does that mean?','court has not ruled')['state'].get('ending')
        if ending=='court':
            send('Go to Court Hearing')
            result=send('Present the deeds and ink samples to the court')
        else:
            result=send('Confront Chancellor Voss privately')
        assert result['state']['ending']['id']==ending
        page.reload()
        expect(page.locator('.gm').last).to_contain_text('change “accepted” to “received.”' if ending=='court' else 'not in the witness book')
        assert not errors,errors
        ctx.close()
    browser.close()
print('Fresh iPhone WebKit 320/390px: both finales, topic switches, reload, unknown and compound asks, composer clearing passed')
