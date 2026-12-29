"""Short technique questions stay with the current topic in iPhone WebKit."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,skill,cost,locked in [
        ('h-fire','Ember Thread','12 Qi, 2 energy','Solar Meridian Crown'),
        ('h-dual','Stillwater Veil','10 Qi, 2 energy','Tideglass Domain'),
        ('h-wood','Vital Bloom','9 Qi, 2 energy','Verdant Heart'),
        ('h','Still Breath','0 Qi, 3 energy','Stillstar Return')]:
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
        if world=='h':
            for action in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']:send(action)
        start=send('What is '+skill+'?')['state']
        page.reload();expect(field).to_be_enabled()
        for prompt,answer in [('How much Qi does it cost?',cost),('How do I unlock it?','already unlocked'),('How do I master it?','/6 successful uses')]:
            r=send(prompt);assert skill in r['narration'] and answer in r['narration'],(prompt,r['narration'])
            assert r['state']==start,prompt
        send('What is '+locked+'?')
        r=send('Why can’t I use it?');assert locked in r['narration'] and 'Spirit Core — Stage 1' in r['narration']
        assert r['state']==start
        send('What is '+skill+'?')
        other='Ember Thread' if skill=='Still Breath' else 'Still Breath'
        send('Compare '+skill+' and '+other)
        r=send('How much does it cost?')
        assert 'Which technique do you mean' in r['narration'] and skill in r['narration'] and other in r['narration']
        assert r['state']==start
        ctx.close()
        print(world+': cost, unlock, mastery, comparison clarification and reload passed',flush=True)

    ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page()
    page.goto(base+'/?play=h-fire');field=page.get_by_role('textbox',name='Your message')
    expect(field).to_be_enabled()
    def send(text):
        field.fill(text)
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            page.get_by_role('button',name='Send',exact=True).click()
        assert got.value.ok,text
        expect(field).to_have_value('')
        return got.value.json()
    blocked=send('Use Solar Meridian Crown')['state']
    assert send('Show my stats')['state']==blocked
    page.reload();expect(field).to_be_enabled()
    r=send('When can I learn it?')
    assert 'Solar Meridian Crown' in r['narration'] and 'Spirit Core — Stage 1' in r['narration']
    assert r['state']==blocked
    send('Ask Lin which technique is best for XP');send('How much Qi do I have?')
    r=send('How much energy does it cost?');assert 'Ember Thread' in r['narration'] and '12 Qi, 2 energy' in r['narration']
    assert r['state']==blocked
    for action in ['Inspect the pillar','Inspect the prism','Go to Sect Archive']:send(action)
    r=send('Use Ember Thread');assert 'Testing Plaza' in r['narration']
    away=r['state'];send('Show my inventory')
    page.reload();expect(field).to_be_enabled()
    r=send('Why can’t I use it?');assert 'Ember Thread' in r['narration'] and 'Testing Plaza' in r['narration']
    assert r['state']==away
    r=send('Ask Lin how much does it cost?');assert 'Lin is at the Testing Plaza' in r['narration']
    assert r['state']==away
    ctx.close();print('Fire: blocked uses and recommendation survive status/reload; location guard passed',flush=True)
