"""Mobile players can actually talk to a rival and still choose their own ending."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for preset in (True,False):
        guest=browser.new_context(**pw.devices['iPhone 13']);page=guest.new_page()
        page.goto(base+('/?play=p7' if preset else ''))
        btn=lambda name:page.get_by_role('button',name=name,exact=True)
        if not preset:
            btn('New game').click()
            page.locator('#create-adventure select[name=genre]').select_option('Slice of Life')
            page.get_by_label('Setting',exact=True).fill('The Copper Orchard')
            page.get_by_label('Hero',exact=True).fill('Ren')
            page.get_by_label('Companion (optional)').fill('Iris')
            btn('Create adventure').click()
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        choice=page.locator('.sug button[data-v^="Talk to "]')
        expect(choice).to_have_count(1)
        command=choice.get_attribute('data-v');rival=command.removeprefix('Talk to ')
        def send(line=None,control=None):
            expect(field).to_be_enabled()
            if control is None:field.fill(line);control=btn('Send')
            with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:control.click()
            assert got.value.ok,line
            expect(field).to_have_value('')
            return got.value.json()
        first=send(control=choice)
        assert first['state']['conversation']['person']==rival
        assert first['state']['turn']==0 and first['state']['clues']==[]
        assert rival in first['narration']
        page.reload()
        reply=send('Why?')
        assert rival in reply['narration'] and reply['state']==first['state']
        assert reply['narration']!=first['narration']
        assert 'not enough evidence' in send('What is the truth?')['narration']
        for _ in range(9):
            current=send(control=page.locator('.sug .pick').first)
            if len(current['state']['clues'])==4:break
        assert len(current['state']['clues'])==4
        if current['state']['location']!='Shop Kitchen' and current['state']['location']!='l1':
            current=send('Go to Shop Kitchen')
        before=current['state']
        # This everyday sentence used to be misdirected, or could finalize the generated story.
        reply=send('Talk to '+rival+' about the evidence')
        assert rival in reply['narration']
        assert reply['state']['turn']==before['turn'] and reply['state']['clues']==before['clues']
        assert not reply['state'].get('ending')
        page.reload()
        remembered=send('What do you mean by that?')
        assert rival in remembered['narration'] and remembered['state']==reply['state']
        ending=send(control=page.locator('.sug .pick').first)
        assert ending['state']['ending']['id']=='a'
        page.reload()
        expect(page.locator('.gm').last).to_contain_text(ending['state']['ending']['title'])
        guest.close()
        print(('Lantern Lane' if preset else 'Generated Slice of Life')+': rival talk, follow-ups, earned evidence, explicit ending passed',flush=True)
print('iPhone WebKit: both games preserve free rival conversation and explicit final choices')
