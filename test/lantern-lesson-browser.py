"""Mobile guest earns the optional lantern lesson through practice, then chooses its reward."""
import os,secrets
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,route,choice,payoff in [
        ('h-wood','teach','Teach Jae steady breathing','breathing you taught me'),
        ('h-dual','show','Demonstrate my root to Jae','your root demonstration')
    ]:
        ctx=browser.new_context(accept_downloads=True,**pw.devices['iPhone 13'])
        page=ctx.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'/?play='+world)
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        identity={'world':world,'key':page.evaluate("(id)=>localStorage.getItem('irm-v1-key-'+id)",world)}
        current=ctx.request.post(base+'/api/campaign',data=identity).json()
        def api(line):
            global current
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':current['revision'],'requestId':secrets.token_hex(16),'message':line})
            assert r.ok,line; current=r.json()
        def ui(line=None,button=None):
            global current
            if button is None: field.fill(line);button=page.get_by_role('button',name='Send',exact=True)
            with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:button.click()
            assert got.value.ok,line
            current=got.value.json();expect(field).to_have_value('');expect(field).to_be_enabled()
        def panel(which):
            menu=page.get_by_role('button',name='Game menu',exact=True)
            if menu.get_attribute('aria-expanded')!='true':menu.click()
            panel=page.locator('[data-panel="'+which+'"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            return panel
        ui('Ask Jae about the lantern drill')
        assert 'after the Prism Trial' in current['narration']
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']:api(line)
        for _ in range(50):
            state=current['state']
            if state['progression']['level']==3 and state['stats']['qi']==100 and state['stats']['energy']>=4:break
            api('Rest' if state['stats']['energy']<state['cultivation']['training']['cost'] or state['progression']['level']==3 and state['stats']['qi']==100 else 'Train to the next stage')
        else:raise AssertionError('Trial not ready')
        api('Take the Prism Trial independently')
        page.reload(); lesson=panel('lantern-lesson')
        expect(lesson).to_contain_text('3 times')
        expect(lesson.get_by_role('button',name=choice,exact=True)).to_have_count(0)
        page.get_by_role('button',name='Close',exact=True).click()
        api('Rest')
        for _ in range(3):api('Use Still Breath')
        page.reload(); lesson=panel('lantern-lesson')
        expect(lesson).to_contain_text('Neither awards XP')
        page.get_by_role('button',name='Close',exact=True).click()
        before=current['state']
        for probe in [choice+'; Rest',choice+' and then Rest','Should I demonstrate my root to Jae?']:
            ui(probe);assert current['state']==before,probe
        lesson=panel('lantern-lesson');ui(button=lesson.get_by_role('button',name=choice,exact=True))
        after=current['state']
        assert after['lanternLesson']==route and after['turn']==before['turn']+1
        assert after['stats']['energy']==before['stats']['energy']-2
        assert after['stats']['qi']==before['stats']['qi']-(8 if route=='show' else 0)
        assert after['stats']['xp']==before['stats']['xp']
        page.reload();lesson=panel('lantern-lesson')
        expect(lesson.get_by_role('button',name=choice,exact=True)).to_have_count(0)
        ui(button=lesson.get_by_role('button',name='Ask Jae about the lantern drill',exact=True))
        assert payoff in current['narration']
        page.reload();ui('Ask him why')
        assert ('same count at each gate' if route=='teach' else 'stopped at the mark') in current['narration']
        assert current['state']['turn']==after['turn']
        journal=panel('journal')
        expect(journal).to_contain_text('Jae’s Lantern Lesson')
        expect(journal).to_contain_text('trust increased by 1' if route=='teach' else 'reputation increased by 1')
        with page.expect_download() as got:page.get_by_role('button',name='Download story journal',exact=True).click()
        assert 'Side story: Jae’s Lantern Lesson' in Path(got.value.path()).read_text()
        assert not errors,errors
        ctx.close()
print('iPhone WebKit: both earned lantern rewards, no premature action, memory, journal and independent guests passed')
