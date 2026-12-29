"""Mobile generated romance: agency, read-only conversation, changes and both endings."""
import os,pathlib
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for path in ['date','friends']:
        for route,index in [('a',0),('b',1)]:
            ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
            p=ctx.new_page();p.goto(base)
            btn=lambda name:p.get_by_role('button',name=name,exact=True)
            btn('New game').click()
            p.locator('#create-adventure select[name=genre]').select_option('Romance')
            p.get_by_label('Setting',exact=True).fill('Amber Lantern Academy')
            p.get_by_label('Hero',exact=True).fill('Ari')
            p.get_by_label('Companion (optional)').fill('Tess')
            p.get_by_label('Goal (optional)',exact=True).fill('become a famous musician')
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
            date='Ask your companion on a festival date'
            friends='Tell your companion you want to stay friends'
            d=send(control=btn('Ask your companion about your relationship'))
            assert 'anything unsigned' in d['narration'] and d['state']['turn']==0
            assert send(date)['state']['turn']==0
            while len(d['state']['clues'])<2:d=send()
            first= friends if path=='date' else date
            second=date if path=='date' else friends
            expect(btn(first)).to_be_visible()
            ready=d['state']
            assert send(first+'?')['state']==ready
            d=send(control=btn(first))
            assert d['state']['turn']==ready['turn']+1
            expect(btn(first)).to_have_count(0)
            d=send(control=btn(second))
            saved=d['state'];assert saved['romanceRelationship']==path and saved['turn']==ready['turn']+2
            assert saved['stats']==ready['stats'] and saved['clues']==ready['clues']
            p.reload();expect(field).to_be_enabled()
            assert send('Why?')['state']==saved
            expect(p.locator('.gm').last).to_contain_text('One date' if path=='date' else 'friendship')
            for _ in range(10):
                if len(d['state']['clues'])==4:break
                d=send()
            assert len(d['state']['clues'])==4
            before=d['state'];q=send('Did we go on the date?')
            assert 'has not happened yet' in q['narration'] and q['state']==before
            d=send('Should I read the letters aloud at the festival?')
            assert 'private feelings on display' in d['narration'] and d['state']==before
            btn('Game menu').click()
            journal=p.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            expect(journal).to_contain_text('Relationship')
            expect(journal).to_contain_text('one festival date' if path=='date' else 'festival as friends')
            with p.expect_download() as got:btn('Download story journal').click()
            content=pathlib.Path(got.value.path()).read_text()
            assert 'Relationship:' in content and 'Personal aim: become a famous musician' in content
            btn('Close').click()
            ending=d['director']['options'][index]
            assert send(ending+'?')['state']==before
            d=send(control=btn(ending));assert d['state']['ending']['id']==route
            fragment={('date','a'):'No audience this time',('date','b'):'I agreed to a date, not to tell strangers',
                      ('friends','a'):'split a snack as friends',('friends','b'):'I’m still your friend'}[(path,route)]
            assert fragment in d['narration'] and 'not tracked' in d['narration']
            done=d['state'];p.reload();expect(p.locator('.gm').last).to_contain_text(fragment)
            assert send('Show my relationship')['state']==done
            q=send('Did we go on the date?');assert q['state']==done and ('shared the one festival date' if path=='date' else 'as friends') in q['narration']
            q=send('Were the letters made public?');assert q['state']==done and ('privately on the Rooftop' if route=='a' else 'read the letters aloud') in q['narration']
            q=send('Did the sender apologise?');assert q['state']==done and ('agreed to apologise' if route=='a' else 'publicly exposed') in q['narration']
            p.reload();expect(field).to_be_enabled()
            send('Show my stats');q=send('Did they apologise?')
            assert q['state']==done and ('apologies and their forgiveness have not been recorded' if route=='a' else 'later apology or forgiveness is not recorded') in q['narration']
            btn('Game menu').click();journal=p.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            expect(journal).to_contain_text('Letter case')
            with p.expect_download() as got:btn('Download story journal').click()
            content=pathlib.Path(got.value.path()).read_text()
            assert 'Relationship:' in content and 'Letter case:' in content and 'Apology:' in content
            assert ('shared the one festival date' if path=='date' else 'as friends') in content
            ctx.close();print(path+'/'+route+': relationship, memory, journal and ending passed',flush=True)
