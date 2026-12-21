"""Test Pera’s follow-up and both gate choices as different iPhone guests."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    for ending,choice,last_line in [
        ('a','Read the decree at the gate','Your sentence is struck out'),
        ('b','Cut the names from the seal','your sentence stays on the books'),
    ]:
        guest=browser.new_context(**pw.devices['iPhone 13'])
        page=guest.new_page()
        page.goto(base+'/?play=p3')
        field=page.get_by_role('textbox',name='Your message')
        gm=page.locator('.gm').last
        expect(gm).to_contain_text('your own signature')

        def send(line=None):
            button=page.locator('.sug .pick').first
            if line:
                field.fill(line)
                button=page.get_by_role('button',name='Send',exact=True)
            with page.expect_response(lambda r:r.url.endswith('/api/story')) as result:
                button.click()
            assert result.value.ok
            expect(field).to_have_value('')
            return result.value.json()['state']

        assert send('Ask Pera about the decree')['turn']==0
        expect(gm).to_contain_text('My sister’s name was Petra')
        first=send()
        assert len(first['clues'])==1
        page.reload()
        assert send('Ask her why')['turn']==first['turn']
        expect(gm).to_contain_text('original order')
        current=first
        for _ in range(7):
            if len(current['clues'])==4: break
            current=send()
        assert len(current['clues'])==4
        assert send(choice+'?')==current
        saved=send(choice)
        assert saved['ending']['id']==ending
        expect(gm).to_contain_text(last_line)
        page.reload()
        expect(gm).to_contain_text(last_line)
        guest.close()
    print('iPhone WebKit: Pera remembers the topic; separate guests keep both gate endings')
