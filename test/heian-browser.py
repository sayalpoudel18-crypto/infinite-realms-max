"""Test Sen’s follow-up and both court choices as different iPhone guests."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    for ending,choice,last_line in [
        ('a','Make the register public','Haku is still standing'),
        ('b','Submit the sealed petition','one more night of rice'),
    ]:
        guest=browser.new_context(**pw.devices['iPhone 13'])
        page=guest.new_page()
        page.goto(base+'/?play=p9')
        field=page.get_by_role('textbox',name='Your message')
        gm=page.locator('.gm').last
        expect(gm).to_contain_text('petition on blue paper')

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

        assert send('Ask Sen about the petition')['turn']==0
        expect(gm).to_contain_text('one sack, not a favor')
        first=send()
        assert len(first['clues'])==1
        page.reload()
        assert send('Ask them why')['turn']==first['turn']
        expect(gm).to_contain_text('stamp hasn’t dried')
        current=first
        for _ in range(7):
            if len(current['clues'])==4: break
            prior_count=len(current['clues'])
            current=send()
            if prior_count==2 and len(current['clues'])==3:
                page.reload()
                assert send('Ask them why')==current
                expect(gm).to_contain_text('come back through the gate tomorrow')
                assert send('What did you see?')==current
                assert send('Ask Haku what they saw')==current
                expect(gm).to_contain_text('Haku recognises the sleeve')
        assert len(current['clues'])==4
        assert send(choice+'?')==current
        saved=send(choice)
        assert saved['ending']['id']==ending
        expect(gm).to_contain_text(last_line)
        page.reload()
        expect(gm).to_contain_text(last_line)
        guest.close()
    print('iPhone WebKit: Sen remembers the topic; separate guests keep both court endings')
