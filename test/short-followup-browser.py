"""Actual guest play: a natural clarification remembers the last companion/witness."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,ask,opening,second in [
        ('p7','Ask Haru about the festival','promise is to feed people','person knew our broth'),
        ('p8','Ask Nuri about the frost','frost came faster','tag is a lead'),
        ('p2','Ask Theo about the festival','better headline','Two letters')
    ]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play='+world)
        field=page.get_by_role('textbox',name='Your message')
        def send(line=None,button=None):
            expect(field).to_be_enabled(timeout=20000)
            if button is None:field.fill(line);button=page.get_by_role('button',name='Send',exact=True)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:button.click()
            assert got.value.ok,line;expect(field).to_have_value('');expect(field).to_be_enabled()
            return got.value.json()
        assert 'Who are you asking' in send('Ask what it means')['narration']
        before=send(ask)['state'];page.reload()
        reply=send('Ask what it means')
        assert opening in reply['narration'] and reply['state']==before
        after=send(button=page.locator('.sug .pick').first)['state']
        page.reload();reply=send('Can you explain that?')
        assert second in reply['narration'] and reply['state']==after
        for _ in range(8):
            r=send(button=page.locator('.sug .pick').first)
            if len(r['state']['clues'])==3:break
        assert len(r['state']['clues'])==3
        snapshot=r['state'];witness=snapshot['conversation']['person']
        page.reload();r=send('What do you mean by that?')
        assert witness in r['narration'] and snapshot['clues'][-1] in r['narration']
        assert r['state']==snapshot
        send(ask);page.reload()
        r=send('Why?');assert r['state']['conversation']['person']!=witness and r['state']['turn']==snapshot['turn']
        for _ in range(8):
            r=send(button=page.locator('.sug .pick').first)
            if len(r['state']['clues'])==4:break
        r=send(button=page.locator('.sug .pick').first)
        assert r['state']['ending']['id']=='a'
        assert not errors,errors;ctx.close()
print('iPhone WebKit: three companion voices, witness readback, reload, composer and endings passed')
