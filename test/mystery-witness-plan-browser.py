"""Play both witness arrangements and both finales as fresh mobile guests."""
import os,pathlib
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for plan,choice,location,follow in [
      ('escort','Escort the witness to the Records Office','Records Office','not shut up alone'),
      ('check-in','Arrange a witness check-in','Back-Alley Bar','I know who comes through')]:
        for route,index in [('a',0),('b',1)]:
            ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
            p=ctx.new_page();p.goto(base)
            btn=lambda name:p.get_by_role('button',name=name,exact=True)
            btn('New game').click()
            p.locator('#create-adventure select[name=genre]').select_option('Mystery')
            p.get_by_label('Setting',exact=True).fill('Foglight Borough')
            p.get_by_label('Hero',exact=True).fill('Ren')
            p.get_by_label('Companion (optional)').fill('Tess')
            p.get_by_label('Goal (optional)',exact=True).fill('find my missing brother')
            btn('Create adventure').click()
            field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
            def send(line=None,control=None):
                expect(field).to_be_enabled()
                if control is None:
                    if line is None:control=p.locator('.sug .pick').first
                    else:field.fill(line);control=btn('Send')
                with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
                assert got.value.ok,(line,got.value.status)
                expect(field).to_have_value('')
                return got.value.json()
            d=send(choice)
            assert 'Hear the witness’s account first' in d['narration'] and d['state']['turn']==0
            for _ in range(8):
                if len(d['state']['clues'])==3:break
                d=send()
            assert len(d['state']['clues'])==3
            witness=next(r['name'] for r in d['state']['relationships'] if r['name']!='Tess')
            assert 'one turn and is optional' in d['narration']
            expect(btn(choice)).to_be_visible()
            d=send('Ask the witness about safety');assert 'I want to choose where I wait' in d['narration']
            before=d['state']
            assert send(choice+'?')['state']==before
            assert send(choice+'; Rest')['state']==before
            d=send(control=btn(choice) if route=='a' else None,line=choice)
            saved=d['state']
            assert saved['turn']==before['turn']+1 and saved['stats']==before['stats'] and saved['clues']==before['clues']
            assert saved['mysteryWitnessPlan']==plan and saved['location']==location and saved['inventory']==before['inventory']
            p.reload();expect(field).to_be_enabled()
            d=send('Why?');assert follow in d['narration'] and d['state']==saved
            assert not btn(choice).is_visible()
            d=send('Ask '+witness+' what they know')
            assert saved['clues'][2] in d['narration']
            p.reload();expect(field).to_be_enabled()
            d=send('Why?');assert 'People stopped coming in' in d['narration'] and d['state']['turn']==saved['turn']
            btn('Game menu').click()
            journal=p.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            expect(journal).to_contain_text('Witness plan')
            expect(journal).to_contain_text('escorted the witness' if plan=='escort' else 'agreed to a check-in')
            with p.expect_download() as got:btn('Download story journal').click()
            content=pathlib.Path(got.value.path()).read_text()
            assert 'Witness plan:' in content and 'Personal aim: find my missing brother' in content
            btn('Close').click()
            d=send('Go to the scene')
            away=d['state']
            d=send('Where is '+witness+'?');assert location in d['narration'] and d['state']==away
            d=send('Tell '+witness+' my name is Ash');assert 'isn’t here' in d['narration'] and d['state']==away
            d=send('Go to '+witness);assert d['state']['location']==location
            send('Tell '+witness+' my name is Ren')
            assert 'Ren' in send('Ask '+witness+' what my name is')['narration']
            if plan=='check-in':send('Go to Records Office')
            d=send('Examine the locked drawer in the Records Office');assert len(d['state']['clues'])==4
            ending=d['director']['options'][index];before=d['state']
            assert send(ending+'?')['state']==before
            d=send(control=btn(ending));assert d['state']['ending']['id']==route
            fragment={('escort','a'):'office clerk stays with',('escort','b'):'reporter visits the staffed office',
             ('check-in','a'):'returns to the bar for the agreed check-in',('check-in','b'):'check-in takes place before the paper goes out'}[(plan,route)]
            assert fragment in d['narration'] and 'not tracked' in d['narration']
            after=d['state'];p.reload();expect(p.locator('.gm').last).to_contain_text(fragment)
            assert send('Show my witness plan')['state']==after
            ctx.close();print(plan+'/'+route+': actual travel, witness memory, journal and ending passed',flush=True)
print('iPhone WebKit: all four Mystery combinations passed')
