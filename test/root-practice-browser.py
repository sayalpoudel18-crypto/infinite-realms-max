"""The player can ask for practical, current root advice in a fresh Safari-like guest."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,label,skill,next_skill in [('h-fire','Fire · High Grade','Ember Thread','Sunforge Array'),
           ('h-dual','Fire and Water · Normal Grade','Stillwater Veil','Steam Spiral'),
           ('h-wood','Wood · Normal Grade','Vital Bloom','Jade Lattice'),
           ('h','Void · Ancient Grade','Hollow Draw','Hollow Draw')]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page()
        page.goto(base+'/?play='+world)
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        def send(text):
            field.fill(text)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                page.get_by_role('button',name='Send',exact=True).click()
            assert got.value.ok,text
            expect(field).to_have_value('')
            return got.value.json()
        initial=send('What can I do with my root?')
        assert initial['state']['turn']==0
        if world=='h':
            assert 'not confirmed yet' in initial['narration'] and skill not in initial['narration']
        else:
            assert label in initial['narration'] and skill in initial['narration'] and next_skill in initial['narration']
            if world=='h-wood':assert 'HP is full already' in initial['narration']
        send('Inspect the pillar');send('Inspect the prism');send('Go to Sect Archive')
        before=send('Read folio seven')['state']
        ask=send('Ask Wen how should I train my root?')
        assert ask['state']==before and 'Wen' in ask['narration'] and label in ask['narration']
        assert next_skill in ask['narration']
        blocked=send('Ask Lin how do I use my root?')
        assert blocked['state']==before and 'Lin is at the Testing Plaza' in blocked['narration']
        page.reload();expect(field).to_be_enabled()
        ask=send('What powers does my spiritual root give me?')
        assert ask['state']==before and label in ask['narration'] and skill in ask['narration']
        if world in ('h-fire','h-dual'):assert 'Practice this at the Testing Plaza' in ask['narration']
        before=send('Go to Testing Plaza')['state']
        ask=send('What skills can I learn with my root?')
        assert ask['state']==before and label in ask['narration'] and 'No action taken' in ask['narration']
        if world=='h-fire':
            for _ in range(3):
                if before['stats']['qi']<12:before=send('Cultivate')['state']
                before=send('Use Ember Thread')['state']
            assert before['techniqueMastery']['Ember Thread']==3
            ask=send('What can I do with my root?')
            assert 'Ember Thread — 12 Qi, 1 energy' in ask['narration'] and ask['state']==before
        ctx.close()
        print(world+': practical root guidance, correct cost/blockers, location, reload, no turn passed',flush=True)
