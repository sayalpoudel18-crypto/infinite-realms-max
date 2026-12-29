"""Fresh mobile guests question Voss and decide whether Odile should testify."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw:
    browser=pw.webkit.launch()
    for choice,value,decision,ending,payoff in [
        ('Ask Odile to testify','testify','Present the deeds and ink samples to the court','court','change “accepted” to “received.”'),
        ('Keep Odile out of it','private','Confront Chancellor Voss privately','chancellor','not in the witness book'),
    ]:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play=v')
        def send(line,choice=False):
            field=page.get_by_role('textbox',name='Your message')
            expect(field).to_be_enabled(timeout=20000)
            if not choice: field.fill(line)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                page.get_by_role('button',name=line if choice else 'Send',exact=True).click()
            assert got.value.ok,line
            expect(field).to_have_value('')
            expect(field).to_be_enabled()
            return got.value.json()
        assert 'Compare the seal first' in send('Should I ask Odile to testify?')['narration']
        before=send('Inspect the engagement contract',True)['state']
        for probe in [choice+'; Rest',choice+' and then Rest','Should I ask Odile to testify?','What happens if I keep Odile out of it?']:
            assert send(probe)['state']==before,probe
        result=send(choice,True)
        assert result['state']['odileWitness']==value
        page.reload()
        assert ('already agreed to speak' if value=='testify' else 'promised not to put Odile’s name') in send('What happens if I ask Odile to testify?')['narration']
        send('Compare the signature ink')
        assert 'is in the gallery' in send('Ask Chancellor Voss about the ink')['narration']
        send('Go to Ballroom Gallery')
        assert 'haven’t checked the land deeds' in send('Ask Voss about the land deeds')['narration']
        assert 'iron-gall' in send('Ask Voss about the ink')['narration']
        page.reload()
        assert 'ink does not identify the hand' in send('Ask him why')['narration']
        assert 'haven’t listened to the gallery gossip' in send('Ask Voss about the courier')['narration']
        send('Listen to the gossip in the gallery')
        assert 'quiet hands' in send('Ask Voss about the courier')['narration']
        page.reload()
        assert 'discretion is not a crime' in send('Ask him why')['narration']
        send('Go to Chancellery Archive'); send('Search the Chancellery archive'); send('Go to Ballroom Gallery')
        result=send('Ask Voss about the land deeds')
        assert 'pre-signed' in result['narration'] and 'ending' not in result['state']
        page.reload()
        assert 'court has not ruled' in send('Ask him why')['narration']
        if ending=='court': send('Go to Court Hearing')
        result=send(decision)
        assert result['state']['ending']['id']==ending and payoff in result['narration']
        page.reload()
        expect(page.locator('.gm').last).to_contain_text(payoff)
        assert not errors,errors
        ctx.close()
    browser.close()
print('iPhone WebKit: Voss evidence and follow-ups, both witness choices/endings, reload and guests passed')
