"""Play the four generated sci-fi evidence preparation/ending combinations in WebKit."""
import os,pathlib
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for plan,choice,item,follow in [
      ('verified','Verify the log timeline','Verified log timeline','check our sequence'),
      ('observer','Brief a neutral crew observer','Crew observer note','here to agree')]:
        for route,index in [('a',0),('b',1)]:
            ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
            p=ctx.new_page();p.goto(base)
            btn=lambda name:p.get_by_role('button',name=name,exact=True)
            btn('New game').click()
            p.locator('#create-adventure select[name=genre]').select_option('Sci-Fi')
            p.get_by_label('Setting',exact=True).fill('Silver Meridian Station')
            p.get_by_label('Hero',exact=True).fill('Ren')
            p.get_by_label('Companion (optional)').fill('Tess')
            p.get_by_label('Goal (optional)',exact=True).fill('map distant stars')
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
            assert 'Find the sealed case first' in d['narration'] and d['state']['turn']==0
            for _ in range(10):
                if len(d['state']['clues'])==4:break
                d=send()
            assert len(d['state']['clues'])==4
            assert 'Either preparation takes one turn' in d['narration']
            expect(btn(choice)).to_be_visible()
            before=d['state']
            assert send(choice+'?')['state']==before
            assert send(choice+'; Rest')['state']==before
            d=send(control=btn(choice));saved=d['state']
            assert saved['turn']==before['turn']+1 and saved['stats']==before['stats'] and saved['clues']==before['clues']
            assert saved['scifiEvidencePlan']==plan
            assert saved['inventory']==before['inventory']+[{'name':item,'qty':1}]
            p.reload();expect(field).to_be_enabled()
            d=send('Why?');assert follow in d['narration'] and d['state']==saved
            assert not btn(choice).is_visible()
            btn('Game menu').click()
            journal=p.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            expect(journal).to_contain_text('Evidence plan')
            expect(journal).to_contain_text('verified the log timeline' if plan=='verified' else 'briefed a neutral crew observer')
            with p.expect_download() as got:btn('Download story journal').click()
            content=pathlib.Path(got.value.path()).read_text()
            assert 'Evidence plan:' in content and 'Personal aim: map distant stars' in content
            btn('Close').click()
            d=send(control=btn('Go to Engineering Bay'))
            witness='Invite the airlock witness to speak' if plan=='verified' else 'Keep the airlock witness out of the presentation'
            before=d['state'];assert send(witness+'?')['state']==before
            d=send(control=btn(witness));saved=d['state']
            assert saved['scifiWitnessPlan']==('public' if plan=='verified' else 'private') and saved['turn']==before['turn']+1
            assert saved['stats']==before['stats'] and saved['clues']==before['clues']
            p.reload();expect(field).to_be_enabled();d=send('Why?')
            assert ('did not inspect' if plan=='verified' else 'original statement is already on record') in d['narration'] and d['state']==saved
            ending=d['director']['options'][index]
            assert send(ending+'?')['state']==saved
            d=send(control=btn(ending));assert d['state']['ending']['id']==route
            fragment={('verified','a'):'compare the original reading',('verified','b'):'broadcast includes the verified timeline',
             ('observer','a'):'observer asks both sides',('observer','b'):'observer reads the unanswered questions'}[(plan,route)]
            assert fragment in d['narration'] and 'not tracked' in d['narration']
            after=d['state'];p.reload();expect(p.locator('.gm').last).to_contain_text(fragment)
            assert send('Show my evidence plan')['state']==after
            d=send('Review the witness plan');assert d['state']==after and ('chose to speak' if plan=='verified' else 'without reading the witness') in d['narration']
            btn('Game menu').click();journal=p.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            expect(journal).to_contain_text('Airlock witness')
            with p.expect_download() as got:btn('Download story journal').click()
            assert 'Airlock witness:' in pathlib.Path(got.value.path()).read_text()
            ctx.close();print(plan+'/'+route+': preparation, memory, journal and ending passed',flush=True)
print('iPhone WebKit: all four Sci-Fi preparation/ending combinations passed')
