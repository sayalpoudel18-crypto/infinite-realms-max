"""Mobile guest practice choices and remembered survivor conversations."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw:
    browser=pw.webkit.launch()
    for plan,signal,rook,tomas,command,ending,payoff in [
        ('Practice Rook’s hand signals','hands','I can see your hands','cot numbers stay in my pocket',
         'Lead the survivors out through the vent','escape','Two people have fallen behind'),
        ('Let Tomas call the roll','roll','count is Tomas’s job','counting cots, not names',
         'Re-salt the clean vent grate','salt','answers only when she can see her father'),
    ]:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play=a')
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
        assert 'Listen to the recording first' in send('Ask Tomas about the roll call')['narration']
        before=send('Listen to the recording of the voice',True)['state']
        for probe in [plan+'; Rest',plan+' and then Rest']:
            assert send(probe)['state']==before,probe
        assert 'without voices' in send('Ask Rook about the hand signals')['narration']
        assert 'who’s missing' in send('Ask Tomas about the roll call')['narration']
        result=send(plan,True)
        assert result['state']['turn']==2 and result['state']['afterfallSignal']==signal
        page.reload()
        assert rook in send('Ask Rook about our signal')['narration']
        page.reload()
        assert ('raised hand' if signal=='hands' else 'miss a hand signal') in send('Ask her why')['narration']
        assert tomas in send('Ask Tomas about the roll call')['narration']
        page.reload()
        assert ('count at each stop' if signal=='hands' else 'cot list is new') in send('Ask him why')['narration']
        assert send('What signal did we practice?')['state']['turn']==2
        send('Go to Sealed Gate')
        assert 'Tomas is back at the shelter' in send('Ask Tomas about the roll call')['narration']
        for line in ['Examine the mud at the gate','Go to Ventilation Corridor','Inspect the vent grates',
                     'Go to Evacuation Shelter','Study the radio log','Go to Ventilation Corridor']:
            send(line)
        result=send(command)
        assert result['state']['ending']['id']==ending and payoff in result['narration']
        page.reload()
        expect(page.locator('.gm').last).to_contain_text(payoff)
        assert not errors,errors
        ctx.close()
    browser.close()
print('iPhone WebKit: both survivor signals, short follow-ups, two endings, reload and independent guests passed')
