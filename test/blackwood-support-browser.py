"""Blackwood's two optional plans change dialogue and ending only after an explicit choice."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for choice,value,end,payoff in [
        ('Count the steps with Wynn','count',1,'whispers twelve again'),
        ('Let Wynn lead with the lantern','lead',0,'blows out the flame')
    ]:
        ctx=browser.new_context(accept_downloads=True,**pw.devices['iPhone 13'])
        page=ctx.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play=p14')
        field=page.get_by_role('textbox',name='Your message')
        def send(line=None,button=None):
            expect(field).to_be_enabled(timeout=20000)
            if button is None:
                field.fill(line);button=page.get_by_role('button',name='Send',exact=True)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:button.click()
            assert got.value.ok,line
            expect(field).to_have_value('');expect(field).to_be_enabled()
            return got.value.json()
        assert 'Find out what was kept' in send(choice)['narration']
        for _ in range(4):
            result=send(button=page.locator('.sug .pick').first)
            if len(result['state']['clues'])==2:break
        before=result['state'];assert len(before['clues'])==2
        for probe in [choice+'?',choice+'; Rest','Should I let Wynn lead with the lantern?']:
            assert send(probe)['state']==before
        result=send(button=page.get_by_role('button',name=choice,exact=True))
        assert result['state']['wynnSupport']==value and result['state']['turn']==before['turn']+1
        assert result['state']['stats']==before['stats']
        page.reload(); send('Ask Wynn about the stairs');page.reload()
        assert ('stair count changes' if value=='count' else 'choose where to look') in send('Ask them why')['narration']
        expect(page.get_by_role('button',name=choice,exact=True)).to_have_count(0)
        for _ in range(8):
            result=send(button=page.locator('.sug .pick').first)
            if len(result['state']['clues'])==4:break
        assert len(result['state']['clues'])==4
        for probe in ['Burn a copy of the journal','Seal the cellar window','Seal the cellar']:
            assert send(probe)['state']==result['state']
        finish=send(button=page.locator('.sug .pick').nth(end))
        assert finish['state']['ending']['id']==('a' if end==0 else 'b') and payoff in finish['narration']
        page.reload();expect(page.locator('.gm').last).to_contain_text(payoff)
        page.get_by_role('button',name='Game menu',exact=True).click()
        panel=page.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        memory='You counted the steps with Wynn.' if value=='count' else 'You let Wynn lead with the lantern.'
        expect(panel).to_contain_text(memory)
        with page.expect_download() as got:page.get_by_role('button',name='Download story journal',exact=True).click()
        assert 'Wynn’s plan: '+memory in Path(got.value.path()).read_text()
        assert not errors,errors
        ctx.close()
print('iPhone WebKit: Blackwood optional plans, both endings, safe choice boundaries, reload and journal passed')
