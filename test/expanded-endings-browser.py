"""Both endings of every expanded world through an anonymous iPhone browser."""
import os
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
outcomes={
    't': [('Tower Lobby — Floor 1','Confront Warden Iri','The Last Rewind'),('Floor 2 Gate','Open the door marked 0','The Door Marked Zero')],
    'n': [('Tower Lobby','Confront Dr. Quill with the recorder','Case Closed'),('Neon Ward — Crime Scene 14','Hand the evidence to Officer Pike','By the Book')],
    'v': [('Court Hearing','Present the deeds and ink samples to the court','The House Stands'),('Ballroom Gallery','Confront Chancellor Voss privately','A Quiet Bargain')],
    'a': [('Ventilation Corridor','Re-salt the clean vent grate','The Shelter Holds'),('Ventilation Corridor','Lead the survivors out through the vent','Out Before Dawn')],
    's': [('Survey Ship Horizon — Bridge','Change course away from Orion','A New Heading'),('Cargo Hold','Destroy the Orion beacon','The Silenced Beacon')],
}
with sync_playwright() as pw,pw.webkit.launch() as browser:
    guests=[browser.new_context(**pw.devices['iPhone 13']) for _ in range(2)]
    pages=[g.new_page() for g in guests]
    for world,paths in outcomes.items():
        for page,(location,command,ending) in zip(pages,paths):
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            with page.expect_response(lambda r:r.url.endswith('/api/campaign')) as opened:
                page.goto(base+'/?play='+world+'-full')
            assert opened.value.ok
            current=opened.value.json()['state']
            assert current['turn']==0 and current['storyModel']=='authored-v1'

            def send(line=None,button=None):
                field=page.get_by_role('textbox',name='Your message')
                expect(field).to_be_enabled()
                if button is None:
                    field.fill(line)
                    button=page.get_by_role('button',name='Send',exact=True)
                with page.expect_response(lambda r:r.url.endswith('/api/story')) as sent:
                    button.click()
                assert sent.value.ok
                expect(field).to_have_value('')
                expect(field).to_be_enabled()
                return sent.value.json()['state']

            assert send(command)['turn']==0
            assert send('What is the truth?')['turn']==0
            for _ in range(12):
                if len(current['clues'])==4:
                    break
                after=send(button=page.locator('.sug .pick').first)
                assert after['turn']==current['turn']+1 and 'ending' not in after
                current=after
            assert len(current['clues'])==4
            if current['location']!=location:
                current=send('Go to '+location)
            assert current['location']==location
            before=current
            for probe in (command+'?',command+' later',command+' and then Rest'):
                assert send(probe)==before,(world,probe)
            state=send(command)
            assert state['ending']['title']==ending,(world,command,state.get('ending'))
            assert state['quests'][0]['status']=='completed'
            page.reload()
            expect(page.locator('.gm').last).to_contain_text(ending)
            assert send(command)['turn']==state['turn']
            assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
            assert not errors,errors
        # A question/action on one guest cannot change another guest's save.
        pages[0].reload()
        expect(pages[0].locator('.gm').last).to_contain_text(paths[0][2])
        print(world+': both expanded endings, safe questions, composer and reload passed',flush=True)
    print('iPhone WebKit: all 10 expanded endings passed')
