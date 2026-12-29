"""Mobile guest Tower: disclose a clue without disclosing the attempt log."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw:
    browser=pw.webkit.launch()
    for ending,command,payoff in [
        ('door','Open the door marked 0','folds the tally sketch'),
        ('confront','Confront Warden Iri','asks Iri to check the landing')
    ]:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play=t')
        def send(line,choice=False):
            field=page.get_by_role('textbox',name='Your message')
            expect(field).to_be_enabled(timeout=20000)
            if not choice: field.fill(line)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                page.get_by_role('button',name=line if choice else 'Send',exact=True).click()
            assert got.value.ok,line
            expect(field).to_have_value('')
            expect(field).to_be_enabled()
            return got.value.json()
        initial=send('Read the interface log',True)['state']
        for probe in ['Show Kade the attempt log and then Rest','Keep the log to yourself; Rest']:
            assert send(probe)['state']==initial,probe
        for line in ['Go to Stairwell Landing','Inspect the stairwell wall','Go to Tower Lobby']:
            snapshot=send(line)['state']
        for probe in ['Tell Kade about the tally marks; Rest','Tell Kade about the tally marks and then Rest']:
            assert send(probe)['state']==snapshot,probe
        result=send('Tell Kade about the tally marks',True)
        assert result['state']['npcKnowledge']['Recruit Kade']==['t2']
        assert 'towerLog' not in result['state']
        page.reload()
        assert 'marks you told me about' in send('Ask him what the marks mean')['narration']
        assert 'which floor' in send('Ask Kade about his sister')['narration']
        for line in ['Question Warden Iri','Go to Floor 2 Gate','Examine the seam in the Floor 2 gate']:
            send(line)
        if ending=='confront': send('Go to Tower Lobby')
        result=send(command)
        assert result['state']['ending']['id']==ending
        assert payoff in result['narration']
        assert result['state']['npcKnowledge']['Recruit Kade']==['t2']
        assert 'towerLog' not in result['state']
        page.reload()
        expect(page.locator('.gm').last).to_contain_text(payoff)
        assert not errors,errors
        ctx.close()
    browser.close()
print('iPhone WebKit: both partial-disclosure Tower endings and reload passed')
