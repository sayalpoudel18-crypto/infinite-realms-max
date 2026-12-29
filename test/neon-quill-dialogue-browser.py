"""Mobile guest questioning Quill without prematurely discovering/committing evidence."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw:
    browser=pw.webkit.launch()
    for choice,report,decision,ending,payoff in [
        ('Sign the camera discrepancy report','signed','Confront Dr. Quill with the recorder','confront','holds up the dispatch receipt'),
        ('Keep the camera discrepancy private','private','Hand the evidence to Officer Pike','police','reads your clock comparison for the first time')
    ]:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play=n')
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
        before=send('Inspect the camera footage',True)['state']
        for probe in [choice+'; Rest',choice+' and then Rest']:
            assert send(probe)['state']==before,probe
        assert send(choice,True)['state']['neonReport']==report
        send('Examine the ceiling duct')
        assert 'Quill is in the Tower Lobby' in send('Ask Quill about her badge')['narration']
        send('Go to Tower Lobby')
        assert 'haven’t checked the elevator logs' in send('Ask Quill about her badge')['narration']
        assert 'lab all night' in send('Ask Quill about her alibi')['narration']
        page.reload()
        assert 'Do you mean Quill or Pike?' in send('Ask him why')['narration']
        assert 'access records' in send('Ask her why')['narration']
        send('Check the elevator access logs')
        assert '22:10' in send('Ask Quill about her badge')['narration']
        page.reload()
        assert 'badge is not a person' in send('Ask her why')['narration']
        result=send('Ask Quill about the recorder')
        assert 'haven’t found a recorder' in result['narration'] and 'fingerprints' not in result['narration']
        assert len(result['state']['discovered'])==3 and 'ending' not in result['state']
        send('Go to Service Roof'); send('Search the service roof'); send('Go to Tower Lobby')
        result=send('Ask Quill about the recorder')
        assert 'chain of custody' in result['narration'] and 'ending' not in result['state']
        page.reload()
        assert 'not a confession' in send('Ask her why')['narration']
        if ending=='police': send('Go to Crime Scene 14')
        result=send(decision)
        assert result['state']['ending']['id']==ending and payoff in result['narration']
        page.reload()
        expect(page.locator('.gm').last).to_contain_text(payoff)
        assert not errors,errors
        ctx.close()
    browser.close()
print('iPhone WebKit: Quill evidence dialogue, deliberate report, both endings, reload and guest isolation passed')
