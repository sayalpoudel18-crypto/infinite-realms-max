"""Four guest paths, including deliberate plan, reload, journal, and both endings."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for plan,action,follow,summary in [
        ('route','Mark the safe road with Mei','steps stay above','marked the safe road'),
        ('winch','Prepare the market winch with Mei','where to stand','prepared the market winch')]:
        for ending,final in [('a','Ring the flood bell'),('b','Break the bell and open the gate by hand')]:
            ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
            page=ctx.new_page();page.goto(base+'/?play=p10')
            field=page.get_by_role('textbox',name='Your message')
            btn=lambda name:page.get_by_role('button',name=name,exact=True)
            def send(line=None,control=None):
                expect(field).to_be_enabled()
                if control is None:field.fill(line);control=btn('Send')
                with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
                assert got.value.ok;expect(field).to_have_value('')
                return got.value.json()
            pre=send(action);assert pre['state']['turn']==0 and 'inscription first' in pre['narration']
            for _ in range(8):
                result=send(control=page.locator('.sug .pick').first)
                if len(result['state']['clues'])==4:break
            assert len(result['state']['clues'])==4
            assert btn(action).is_visible()
            assert send('Ask Mei about the flood plan')['narration'].find('Each takes one turn')>=0
            before=send(action+'?')['state']
            assert 'pinePlan' not in before
            assert send(action+'; '+final)['state']==before
            result=send(control=btn(action));saved=result['state']
            assert saved['pinePlan']==plan and saved['turn']==before['turn']+1
            assert saved['stats']==before['stats'] and saved['clues']==before['clues']
            page.reload()
            result=send('Why?')
            assert follow in result['narration'] and saved==result['state']
            assert not btn(action).is_visible()
            btn('Game menu').click()
            journal=page.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            expect(journal).to_contain_text('Mei’s flood plan')
            expect(journal).to_contain_text(summary)
            with page.expect_download() as got:btn('Download story journal').click()
            assert 'Mei’s flood plan:' in Path(got.value.path()).read_text()
            btn('Close').click()
            result=send(final+'?');assert result['state']==saved
            result=send(control=btn(final));assert result['state']['ending']['id']==ending
            assert ('marked route' if plan=='route' else 'prepared winch') in result['narration']
            assert ('tether holds' if ending=='a' else 'Far downriver') in result['narration']
            page.reload();expect(page.locator('.gm').last).to_contain_text('marked route' if plan=='route' else 'prepared winch')
            print(plan+'/'+ending+': preparation, choice guards, memory, journal, ending and reload passed',flush=True)
            ctx.close()
print('iPhone WebKit: all four flood plan/ending combinations passed')
