"""Mobile retest paths change real stats and both endings without replacing the rank mystery."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for cmd,kind,xp,rep,ending,words in [
        ('Record a witnessed retest','record',1,1,'a','witnessed retest'),
        ('Practice privately with Dex','private',2,0,'b','private practice')]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page()
        page.goto(base+'/?play=p6')
        field=page.get_by_role('textbox',name='Your message')
        btn=lambda name:page.get_by_role('button',name=name,exact=True)
        def send(line=None,control=None):
            expect(field).to_be_enabled()
            if control is None:field.fill(line);control=btn('Send')
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
            assert got.value.ok,line;expect(field).to_have_value('')
            return got.value.json()
        for _ in range(3):result=send(control=page.locator('.sug .pick').first)
        assert len(result['state']['clues'])==2 and result['state']['location']=='Training Floor'
        assert btn(cmd).is_visible()
        guide=send('Ask Dex about the retest')
        assert '3 energy' in guide['narration'] and '1 reputation' in guide['narration']
        before=guide['state']
        assert send(cmd+'?')['state']==before
        result=send(control=btn(cmd));state=result['state']
        assert state['dexRetest']==kind and state['turn']==before['turn']+1
        assert state['stats']['energy']==before['stats']['energy']-3
        assert state['stats']['xp']==before['stats']['xp']+xp
        assert state['stats']['reputation']==before['stats']['reputation']+rep
        assert state['clues']==before['clues'] and state['progression']==before['progression']
        page.reload()
        assert send('Why?')['state']==state
        assert send(cmd)['state']==state
        btn('Game menu').click()
        panel=page.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text('Dex’s retest')
        expect(panel).to_contain_text('witnessed retest' if kind=='record' else 'practiced privately')
        with page.expect_download() as got:btn('Download story journal').click()
        assert 'Dex’s retest:' in Path(got.value.path()).read_text()
        btn('Close').click()
        for _ in range(7):
            result=send(control=page.locator('.sug .pick').first)
            if len(result['state']['clues'])==4:break
        assert len(result['state']['clues'])==4
        if ending=='a':
            send('Go to Training Floor')
            result=send(control=page.locator('.sug .pick').first)
        else:result=send(control=btn('File the results with the council'))
        assert result['state']['ending']['id']==ending
        assert words in result['narration']
        page.reload();expect(page.locator('.gm').last).to_contain_text(words)
        print(kind+': choice, journal export, 3 energy, XP/reputation, recall and ending passed',flush=True)
        ctx.close()
print('iPhone WebKit: both Iron Gate retest choices and endings passed')
