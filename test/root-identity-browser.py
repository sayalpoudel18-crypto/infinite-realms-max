"""Actual iPhone guests ask simple root questions without accidentally accepting a trial."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,label in [('h','Void · Ancient Grade'),('h-fire','Fire · High Grade'),('h-dual','Fire and Water · Normal Grade'),('h-wood','Wood · Normal Grade')]:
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
        initial=send('What grade is my spiritual root?')
        assert initial['state']['turn']==0
        if world=='h':assert 'not confirmed' in initial['narration'] and label not in initial['narration']
        else:assert label in initial['narration']
        before=send('Investigate my spirit roots')['state']
        assert before['turn']==1
        for prompt in ['Ask Lin what grade my spirit root is','What root do I have?','Can I change my sprit root?','Is my spirit root lightning?']:
            r=send(prompt);assert r['state']==before,prompt
            assert ('not confirmed' if world=='h' else label) in r['narration']
            if 'change' in prompt:assert 'fixed for this playthrough' in r['narration']
        # Refresh from the exact same run before the explicitly requested second test.
        page.reload();expect(field).to_be_enabled()
        assert send('Ask Lin what my spiritual root is')['state']==before
        r=send('yes');assert r['state']==before,'identity question must not create a prism offer'
        after=send('Inspect the prism')['state'];assert len(after['clues'])==2 and after['turn']==2
        send('Go to Sect Archive')
        final=send('Read folio seven')['state'];assert final['turn']==4 and len(final['clues'])==3
        for prompt in ['Ask Wen what grade my spiritual root is','What is my root affinity?','Check my root grade','How rare is my spirit root?']:
            r=send(prompt);assert label in r['narration'] and r['state']==final,prompt
        r=send('Ask Lin what grade my spirit root is')
        assert 'Lin is at the Testing Plaza' in r['narration'] and r['state']==final
        page.reload();expect(field).to_be_enabled()
        r=send('What type of spirit root do I have?')
        assert r['state']==final and label in r['narration']
        page.get_by_role('button',name='Game menu',exact=True).click()
        expect(page.locator('[data-panel="character"]')).to_contain_text(label)
        ctx.close()
        print(world+': actual root grade, unconfirmed information, no accidental prism/travel and reload passed',flush=True)
print('iPhone WebKit: all four root paths passed')
