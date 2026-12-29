"""A mobile guest can choose optional rehearsal support without forcing the mystery."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for choice,value,ending,payoff in [
        ('Keep time for Mina’s rehearsal','practice','b','plays the opening bars without her partner'),
        ('Give Mina a quiet minute','quiet','a','doesn’t ask for a rehearsal today')
    ]:
        ctx=browser.new_context(accept_downloads=True,**pw.devices['iPhone 13'])
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play=p1')
        def send(line=None,button=None):
            field=page.get_by_role('textbox',name='Your message');expect(field).to_be_enabled(timeout=20000)
            if button is None:
                field.fill(line); button=page.get_by_role('button',name='Send',exact=True)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                button.click()
            assert got.value.ok,line
            expect(field).to_have_value('')
            expect(field).to_be_enabled()
            return got.value.json()
        assert 'look for the envelope first' in send('Ask Mina about rehearsal')['narration']
        send(button=page.locator('.sug .pick').first)
        assert 'Music Room' in send(choice)['narration']
        before=send(button=page.locator('.sug .pick').first)['state']
        for line in [choice+' and then Rest',choice+'; Rest','Should I keep time for Mina’s rehearsal?']:
            assert send(line)['state']==before
        result=send(button=page.get_by_role('button',name=choice,exact=True))
        assert result['state']['minaSupport']==value
        assert result['state']['turn']==before['turn']+1
        assert result['state']['stats']==before['stats']
        assert result['state']['clues']==before['clues']
        page.reload()
        assert ('You kept time' if value=='practice' else 'You gave me a quiet minute') in send('Ask Mina about rehearsal')['narration']
        page.reload()
        assert ('didn’t have to pretend' if value=='practice' else 'needed a minute') in send('Ask her why')['narration']
        assert send(choice)['state']['turn']==before['turn']+1
        expect(page.get_by_role('button',name=choice,exact=True)).to_have_count(0)
        for _ in range(8):
            if len(result['state']['clues'])==4:break
            result=send(button=page.locator('.sug .pick').first)
        assert len(result['state']['clues'])==4
        result=send(button=page.locator('.sug .pick').nth(0 if ending=='a' else 1))
        assert result['state']['ending']['id']==ending and payoff in result['narration']
        page.reload()
        expect(page.locator('.gm').last).to_contain_text(payoff)
        page.get_by_role('button',name='Game menu',exact=True).click()
        panel=page.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None: panel.locator('summary').click()
        memory='You kept time for Mina’s rehearsal.' if value=='practice' else 'You gave Mina a quiet minute.'
        expect(panel).to_contain_text(memory)
        with page.expect_download() as got:
            page.get_by_role('button',name='Download story journal',exact=True).click()
        assert 'Mina’s rehearsal: '+memory in Path(got.value.path()).read_text()
        assert not errors,errors
        ctx.close()
print('iPhone WebKit: optional Mina support, both endings, reload and isolated guests passed')
