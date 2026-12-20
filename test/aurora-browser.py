"""Test Kai’s follow-up and both rescue choices as different iPhone guests."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    for ending,choice,last_line in [
        ('a','Call the station tug','Hale still runs the station tonight'),
        ('b','Call independent rescue','who saw the list'),
    ]:
        guest=browser.new_context(**pw.devices['iPhone 13'])
        page=guest.new_page()
        page.goto(base+'/?play=p12')
        field=page.get_by_role('textbox',name='Your message')
        gm=page.locator('.gm').last
        expect(gm).to_contain_text('two short knocks')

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

        assert send('Ask Kai about the knock')['turn']==0
        expect(gm).to_contain_text('Mara taught me that knock')
        first=send()
        assert len(first['clues'])==1
        page.reload()
        assert send('Ask him why')['turn']==first['turn']
        expect(gm).to_contain_text('Eleven minutes is enough')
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
    print('iPhone WebKit: Kai remembers the topic; separate guests keep both rescue endings')
