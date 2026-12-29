"""Preserve old guest evidence and add natural witness dialogue after a release."""
import os, time
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3137').rstrip('/')
old=os.getenv('OLD_VERSION','0.9.31')
target=os.getenv('TARGET_VERSION','0.9.62')

with sync_playwright() as pw, pw.webkit.launch() as browser:
    guests=[browser.new_context(**pw.devices['iPhone 13']) for _ in range(2)]
    cases=[]
    def send(page,line=None):
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        if line is None:
            button=page.locator('.sug .pick').first
        else:
            field.fill(line)
            button=page.get_by_role('button',name='Send',exact=True)
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
            button.click()
        assert got.value.ok
        expect(field).to_have_value('')
        expect(field).to_be_enabled()
        return got.value.json()
    for genre,guest in zip(('Fantasy','Mystery'),guests):
        assert guest.request.get(base+'/api/health').json()['version']==old
        page=guest.new_page()
        page.goto(base)
        page.locator('#show-creator').click()
        page.locator('#create-adventure select[name=genre]').select_option(genre)
        page.get_by_label('Setting',exact=True).fill('Glass Lantern '+genre)
        page.get_by_label('Hero',exact=True).fill('Ari')
        page.get_by_label('Companion (optional)',exact=True).fill('Tess')
        page.get_by_role('button',name='Create adventure',exact=True).click()
        expect(page.get_by_role('textbox',name='Your message')).to_be_enabled()
        name='Ash' if genre=='Fantasy' else 'Brook'
        assert name in send(page,'Tell Tess my name is '+name)['narration']
        for _ in range(8):
            result=send(page)
            state=result['state']
            if len(state['clues'])==3: break
        assert len(state['clues'])==3
        witness=next(r['name'] for r in state['relationships'] if r['name']!='Tess')
        cases.append((genre,page,state,witness,name))
    print('BEFORE_READY: both older custom guests have earned witness clues',flush=True)
    if old!=target:
        for _ in range(120):
            try:
                result=guests[0].request.get(base+'/api/health',timeout=2000)
                if result.ok and result.json()['version']==target: break
            except Exception: pass
            time.sleep(1)
        else: raise AssertionError('candidate did not become available')
    for genre,page,before,witness,name in cases:
        page.reload()
        if not page.get_by_role('textbox',name='Your message').is_visible():
            page.get_by_role('button',name='Your games',exact=True).click()
            page.get_by_role('button',name='Continue Glass Lantern '+genre,exact=True).click()
        reply=send(page,'Ask '+witness+' why did you wait')
        expect(page.locator('.gm').last).to_contain_text('I took the money' if genre=='Fantasy' else 'People stopped coming in')
        state=reply['state']
        assert state['clues']==before['clues'] and state['stats']==before['stats'] and state['turn']==before['turn']
        page.reload()
        recall=send(page,'Can you remind me what you saw?')
        assert before['clues'][2] in recall['narration']
        assert recall['state']==state
        assert name in send(page,'Ask Tess what my name is')['narration']
        for _ in range(5):
            result=send(page)
            if len(result['state']['clues'])==4: break
        assert len(result['state']['clues'])==4
        assert 'not enough evidence' not in send(page,'What is the truth?')['narration']
        assert send(page)['state']['ending']['id']=='a'
        print(genre+': old clue, new motive, companion memory, ending passed',flush=True)
    print('iPhone WebKit: two independent guests retained old custom saves')
