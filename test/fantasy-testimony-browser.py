"""Play four actual generated Fantasy guest paths with optional testimony on iPhone WebKit."""
import os,pathlib
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for plan,choice,item,follow in [
        ('signed','Record a signed witness statement','Signed witness statement','answer for that too'),
        ('anonymous','Keep the witness anonymous','Unsigned witness statement','suspect me')]:
        for route,index in [('a',0),('b',1)]:
            ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
            page=ctx.new_page();page.goto(base)
            btn=lambda name:page.get_by_role('button',name=name,exact=True)
            btn('New game').click()
            page.locator('#create-adventure select[name=genre]').select_option('Fantasy')
            page.get_by_label('Setting',exact=True).fill('The Jade Market')
            page.get_by_label('Hero',exact=True).fill('Ren')
            page.get_by_label('Companion (optional)').fill('Iris')
            page.get_by_label('Goal (optional)',exact=True).fill('become an immortal')
            btn('Create adventure').click()
            field=page.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
            def send(line=None,control=None):
                expect(field).to_be_enabled()
                if control is None:
                    if line is None:control=page.locator('.sug .pick').first
                    else:field.fill(line);control=btn('Send')
                with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
                assert got.value.ok,(line,got.value.status)
                expect(field).to_have_value('')
                return got.value.json()
            d=send(choice)
            assert 'missing pages first' in d['narration'] and d['state']['turn']==0
            for _ in range(8):
                if len(d['state']['clues'])==3:break
                d=send()
            assert len(d['state']['clues'])==3
            expect(btn(choice)).to_be_visible()
            before=d['state'];assert send(choice+'?')['state']==before
            assert send(choice+'; Rest')['state']==before
            d=send(control=btn(choice));saved=d['state']
            assert saved['turn']==before['turn']+1 and saved['stats']==before['stats'] and saved['clues']==before['clues']
            assert saved['fantasyWitnessPlan']==plan
            assert saved['inventory']==before['inventory']+[{'name':item,'qty':1}]
            page.reload();expect(field).to_be_enabled()
            d=send('Why?');assert follow in d['narration'] and d['state']==saved
            assert not btn(choice).is_visible()
            d=send('Show my testimony plan')
            assert d['state']==saved
            btn('Game menu').click()
            journal=page.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            expect(journal).to_contain_text('Witness testimony')
            expect(journal).to_contain_text('signed witness statement' if plan=='signed' else 'kept the witness anonymous')
            with page.expect_download() as got:btn('Download story journal').click()
            content=pathlib.Path(got.value.path()).read_text()
            assert 'Witness testimony:' in content and 'Personal aim: become an immortal' in content
            btn('Close').click()
            for _ in range(6):
                if len(d['state']['clues'])==4:break
                d=send()
            assert len(d['state']['clues'])==4
            ending=d['director']['options'][index]
            before=d['state'];assert send(ending+'?')['state']==before
            d=send(control=btn(ending));assert d['state']['ending']['id']==route
            fragment={
                ('signed','a'):'signed witness statement is read',
                ('signed','b'):'attach the signed witness statement',
                ('anonymous','a'):'do not identify the witness',
                ('anonymous','b'):'without naming its author',
            }[(plan,route)]
            assert fragment in d['narration'] and 'not tracked' in d['narration']
            after=d['state'];page.reload();expect(page.locator('.gm').last).to_contain_text(fragment)
            assert send('Show my testimony plan')['state']==after
            print(plan+'/'+route+': statement item, explicit choice, memory, journal, ending and reload passed',flush=True)
            ctx.close()
print('iPhone WebKit: four generated Fantasy testimony/ending combinations passed')
