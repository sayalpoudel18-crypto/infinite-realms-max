"""Hollow Star memory follow-ups must not interrupt the examination or leak facts."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world in ['h','h-fire','h-dual']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base+'/?play='+world)
        field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        def send(line):
            field.fill(line)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                p.get_by_role('button',name='Send',exact=True).click()
            assert got.value.ok,line
            expect(field).to_have_value('')
            return got.value.json()
        send('Inspect the pillar')
        d=send('Ask Lin what it means');assert d['state']['conversation']['offer']=='prism'
        d=send('Tell Lin my goal is to protect my sister');before=d['state']
        send('Show my stats');p.reload();expect(field).to_be_enabled()
        for line in ['Why?','Ask what it means','Ask Lin what that means']:
            d=send(line);assert 'aim is to protect my sister' in d['narration'] and d['state']==before
        d=send('Yes');assert len(d['state']['clues'])==2
        send('Tell Lin my name is Arin');send('Ask Jae what my name is')
        d=send('Ask him why');assert 'Jae' in d['narration'] and 'Arin' not in d['narration']
        send('Ask Lin what my name is')
        p.reload();expect(field).to_be_enabled();d=send('Ask Lin why');assert 'know you as Arin' in d['narration']
        send('Ask Lin about the prism');d=send('Why?');assert 'know you as Arin' not in d['narration']
        send('Tell Lin I am worried about the third bell');d=send('Why?');assert 'worried about the third bell' in d['narration']
        send('Tell Lin to forget my concern');p.reload();expect(field).to_be_enabled()
        d=send('What does that mean?');assert 'has been forgotten' in d['narration'] and 'third bell' not in d['narration']
        send('Go to Sect Archive');send('Tell Wen my name is Sage')
        d=send('Ask what it means');assert 'Wen' in d['narration'] and 'know you as Sage' in d['narration']
        send('Go to Testing Plaza');d=send('Ask what it means');assert 'know you as Sage' not in d['narration']
        ctx.close();print(world+': live offer, read-only status, personal focus, separate actors and forget/reload passed',flush=True)
