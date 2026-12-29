"""Mobile Orion guests: evidence-aware HORIZON and explicit Eun briefing."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for ending,decision,payoff in [
        ('turn','Turn the ship away from Orion','in the outgoing warning'),
        ('beacon','Destroy the Orion beacon','saved a copy of the warning')
    ]:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        page=ctx.new_page(); errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play=s')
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
        send('Analyze the signal',True); send('Go to lab')
        result=send('Ask HORIZON about the beacon log')
        assert 'haven’t examined the survey beacons' in result['narration'] and 'same loop' not in result['narration']
        send('Run a voiceprint analysis in the lab')
        result=send('Ask HORIZON who sent the signal')
        assert 'does not prove' in result['narration'] and 'future self' not in result['narration']
        for line in ['Go to bridge','Check the navigation chart','Go to cargo hold','Examine the survey beacons in the cargo hold','Go to lab']:
            send(line)
        assert 'same loop' in send('Ask HORIZON about the beacon log')['narration']
        page.reload()
        assert 'no thruster burn' in send('Ask it how')['narration']
        assert 'future self is the best explanation' in send('Ask HORIZON who sent the signal')['narration']
        page.reload()
        assert 'not an independent clock' in send('Ask it why')['narration']
        before=send('Go to bridge')['state']
        for probe in ['Share the warning with Eun; Rest','Share the warning with Eun and then Rest','What if I share the warning with Eun?']:
            assert send(probe)['state']==before,probe
        assert 'haven’t heard the full warning' in send('Ask Eun about the warning')['narration']
        page.reload()
        assert 'hear the same recording' in send('Ask her why')['narration']
        result=send('Share the warning with Eun',True)
        assert result['state']['turn']==before['turn'] and result['state']['npcKnowledge']['Navigator Eun']==['heard-the-warning']
        page.reload()
        assert 'You let me hear it instead' in send('Ask her why')['narration']
        if ending=='beacon': send('Go to cargo hold')
        result=send(decision)
        assert result['state']['ending']['id']==ending and payoff in result['narration']
        page.reload(); expect(page.locator('.gm').last).to_contain_text(payoff)
        assert not errors,errors
        ctx.close()
print('iPhone WebKit: earned beacon log, sender dialogue, both deliberate briefing endings and reload passed')
