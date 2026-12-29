"""Generated Horror: distinct preparations, journal, natural dialogue and finale."""
import os,pathlib
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for plan,choice,item,follow in [
        ('warning','Copy the ritual warning','Ritual warning copy','not the bargain itself'),
        ('signal','Agree on a retreat signal',None,'Two taps means we leave together')]:
        for route,index in [('a',0),('b',1)]:
            ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
            p=ctx.new_page();p.goto(base)
            btn=lambda name:p.get_by_role('button',name=name,exact=True)
            btn('New game').click()
            p.locator('#create-adventure select[name=genre]').select_option('Horror')
            p.get_by_label('Setting',exact=True).fill('The Pale Orchard')
            p.get_by_label('Hero',exact=True).fill('Ren')
            p.get_by_label('Companion (optional)').fill('Tess')
            p.get_by_label('Goal (optional)',exact=True).fill('learn to fly')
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
            d=send(choice);assert 'Read the journal' in d['narration'] and d['state']['turn']==0
            for _ in range(10):
                if len(d['state']['clues'])==3:break
                d=send()
            assert 'knows names' in d['narration'] and 'learn to fly' not in d['narration']
            p.reload();expect(field).to_be_enabled()
            assert 'keeping quiet would keep me safe' in send('Why?')['narration']
            for _ in range(10):
                if len(d['state']['clues'])==4:break
                d=send()
            assert len(d['state']['clues'])==4 and 'Neither guarantees safety' in d['narration']
            expect(btn(choice)).to_be_visible();before=d['state']
            assert send(choice+'?')['state']==before
            assert send(choice+'; Rest')['state']==before
            d=send(control=btn(choice));saved=d['state']
            assert saved['horrorPreparation']==plan and saved['turn']==before['turn']+1
            assert saved['stats']==before['stats'] and saved['clues']==before['clues']
            assert saved['inventory']==before['inventory']+([{'name':item,'qty':1}] if item else [])
            p.reload();expect(field).to_be_enabled()
            d=send('Why?');assert follow in d['narration'] and d['state']==saved
            assert not btn(choice).is_visible()
            btn('Game menu').click()
            journal=p.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            expect(journal).to_contain_text('Cellar preparation')
            with p.expect_download() as got:btn('Download story journal').click()
            content=pathlib.Path(got.value.path()).read_text()
            assert 'Cellar preparation:' in content and 'Personal aim: learn to fly' in content
            btn('Close').click()
            ending=d['director']['options'][index]
            assert send(ending+'?')['state']==saved
            d=send(control=btn(ending));assert d['state']['ending']['id']==route
            fragment={('warning','a'):'only written remnant',('warning','b'):'folded warning beside the intact journal',
                      ('signal','a'):'taps the banister twice',('signal','b'):'Two taps on the banister'}[(plan,route)]
            assert fragment in d['narration'] and 'not tracked' in d['narration']
            after=d['state'];p.reload();expect(p.locator('.gm').last).to_contain_text(fragment)
            status=send('Do I have the original journal?')
            assert ('burned' if route=='a' else 'intact') in status['narration'] and status['state']==after
            d=send('Did we copy the warning?')
            assert ('not the original bargain' if plan=='warning' else 'No separate warning copy') in d['narration'] and d['state']==after
            assert [i for i in after['inventory'] if i['name']=='Bargain journal']==([] if route=='a' else [{'name':'Bargain journal','qty':1}])
            assert [i for i in after['inventory'] if i['name']=='Ritual warning copy']==([{'name':'Ritual warning copy','qty':1}] if plan=='warning' else [])
            p.reload();expect(field).to_be_enabled()
            assert send('Do I still have it?')['state']==after
            btn('Game menu').click()
            journal=p.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            expect(journal).to_contain_text(status['director']['horrorRecord']['journal'])
            expect(journal).to_contain_text(d['director']['horrorRecord']['warning'])
            with p.expect_download() as got:btn('Download story journal').click()
            content=pathlib.Path(got.value.path()).read_text()
            assert 'Bargain journal: '+status['director']['horrorRecord']['journal'] in content
            assert 'Warning copy: '+d['director']['horrorRecord']['warning'] in content
            btn('Close').click()
            assert send('Show my cellar preparation')['state']==after
            ctx.close();print(plan+'/'+route+': preparation, memory, journal and ending passed',flush=True)
print('iPhone WebKit: all four Horror preparation/ending combinations passed')
