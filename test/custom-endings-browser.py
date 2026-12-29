"""Exercise both original custom story routes per genre as separate mobile guests."""
import os
from playwright.sync_api import expect,sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    guests=[browser.new_context(**pw.devices['iPhone 13']) for _ in range(2)]
    pages=[g.new_page() for g in guests]
    genres=guests[0].request.get(base+'/api/adventures').json()['genres']
    assert len(genres)==10
    for page in pages: page.goto(base)
    def button(p,label): return p.get_by_role('button',name=label,exact=True)
    for genre in genres:
        title='Glass Lantern '+genre
        endings=[]
        keys=[]
        for index,page in enumerate(pages):
            if page.locator('#story-heading').count(): button(page,'Worlds').click()
            button(page,'New game').click()
            page.locator('#create-adventure select[name=genre]').select_option(genre)
            page.get_by_label('Setting',exact=True).fill(title)
            page.get_by_label('Hero',exact=True).fill('Ari')
            page.get_by_label('Companion (optional)',exact=True).fill('Tess')
            page.get_by_label('Goal (optional)',exact=True).fill('find the missing record')
            with page.expect_response(lambda r:r.url.endswith('/api/campaign')) as opened:
                button(page,'Create adventure').click()
            assert opened.value.ok
            keys.append(opened.value.request.post_data_json['key'])
            current=opened.value.json()['state']
            assert current['turn']==0
            field=page.get_by_role('textbox',name='Your message')
            expect(field).to_be_enabled()

            def send(line=None,control=None):
                expect(field).to_be_enabled()
                if control is None:
                    field.fill(line)
                    control=button(page,'Send')
                with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
                    control.click()
                assert got.value.ok
                expect(field).to_have_value('')
                expect(field).to_be_enabled()
                return got.value.json()

            before=current
            early=send('What is the truth?')
            assert 'not enough evidence' in early['narration']
            assert early['state']==before
            name=['Ash','Brook'][index]
            assert 'haven’t told me your name yet' in send('Ask Tess what my name is')['narration']
            current=send('Tell Tess my name is '+name)['state']
            assert current['turn']==0
            for _ in range(10):
                if len(current['clues'])==4: break
                current=send(control=page.locator('.sug .pick').first)['state']
            assert len(current['clues'])==4,genre
            page.reload()
            recalled=send('Ask Tess what my name is')
            assert 'your name is '+name in recalled['narration']
            before=recalled['state']
            proof=send('What is the truth?')
            assert 'not enough evidence' not in proof['narration']
            assert 'Here’s what you can try' not in proof['narration']
            assert proof['state']==before
            choice=page.locator('.sug .pick').nth(index).inner_text()
            for probe in (choice+'?',choice+' and then Rest'):
                assert send(probe)['state']==before,(genre,probe)
            result=send(control=page.locator('.sug .pick').nth(index))['state']
            assert result['ending']['id']==('a','b')[index]
            endings.append(result['ending']['title'])
            page.reload()
            expect(page.locator('.gm').last).to_contain_text(endings[-1])
            assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert keys[0]!=keys[1] and endings[0]!=endings[1]
        expect(pages[0].locator('.gm').last).to_contain_text(endings[0])
        print(genre+': both custom endings, earned truth and independent guest memory passed',flush=True)
    print('iPhone WebKit: all 20 custom routes passed')
