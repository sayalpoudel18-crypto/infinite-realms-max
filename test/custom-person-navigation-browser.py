"""Fresh iPhone guests find a person by name without accidental travel or conversation."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for preset in (True,False):
        guest=browser.new_context(**pw.devices['iPhone 13']);page=guest.new_page()
        page.goto(base+('/?play=p9' if preset else ''))
        btn=lambda name:page.get_by_role('button',name=name,exact=True)
        if not preset:
            btn('New game').click()
            page.locator('#create-adventure select[name=genre]').select_option('Mystery')
            page.get_by_label('Setting',exact=True).fill('Blue Lantern Harbor')
            page.get_by_label('Hero',exact=True).fill('Ren')
            page.get_by_label('Companion (optional)').fill('Iris')
            btn('Create adventure').click()
        companion='Sen' if preset else 'Iris'
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        def send(line=None,control=None):
            expect(field).to_be_enabled()
            if control is None:field.fill(line);control=btn('Send')
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
            assert got.value.ok,line
            expect(field).to_have_value('')
            return got.value.json()
        initial=send('Where is '+companion+'?')
        assert 'here with you' in initial['narration'] and initial['state']['turn']==0
        assert send('Where are they?')['state']==initial['state']
        # Learn the witness by actually following the story, not accessing hidden world data.
        for _ in range(6):
            current=send(control=page.locator('.sug .pick').first)
            command=current['director']['options'][0]
            if len(current['state']['clues'])==2 and command.startswith('Ask '):break
        else:raise AssertionError('Did not reach witness lead')
        witness=command.removeprefix('Ask ').split(' about ')[0]
        assert ' about ' in command
        before=current['state']
        assert 'here with you' in send('Where is '+witness+'?')['narration']
        assert send('Go to '+witness)['state']==before
        back=send('Go back');assert back['state']['location']!=before['location']
        answer=send('Where can I find '+witness+'?')
        assert before['location'] in answer['narration'] and answer['state']==back['state']
        assert send('Go to '+witness+'; Rest')['state']==back['state']
        moved=send('Go to '+witness)
        assert moved['state']['location']==before['location']
        assert moved['state']['turn']==back['state']['turn']+1
        assert moved['state']['clues']==before['clues']
        talked=send(command)
        assert len(talked['state']['clues'])==3
        page.reload()
        expect(field).to_be_enabled()
        before=send('Where are they?')
        assert witness in before['narration'] and before['state']==talked['state']
        assert send('Where is '+companion+'?')['state']==talked['state']
        assert send('What did you see?')['state']==talked['state']
        assert not talked['state'].get('ending')
        print(('Heian Court' if preset else 'Generated Mystery')+': named directions, safe travel, actual witness clue, reload and companion presence passed',flush=True)
        guest.close()
print('iPhone WebKit: character navigation passed')
