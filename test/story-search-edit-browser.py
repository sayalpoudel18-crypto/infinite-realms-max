"""A delayed story response must not replace the search input or its selection."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
engine=os.getenv('BROWSER','webkit')
with sync_playwright() as pw:
    kwargs={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    with getattr(pw,engine).launch(**kwargs) as browser:
        for config in [{**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568}}, {'viewport':{'width':1440,'height':900}}]:
            ctx=browser.new_context(**config);p=ctx.new_page();errors=[]
            p.on('pageerror',lambda error:errors.append(str(error)))
            p.goto(base+'/?play=a')
            field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
            requests=[];held=[]
            p.on('request',lambda req:requests.append(req.url) if '/api/' in req.url else None)
            p.route('**/api/story',lambda route:held.append(route))
            field.fill('LanternNeedle "a quote"');p.get_by_role('button',name='Send',exact=True).click()
            for _ in range(50):
                if held:break
                p.wait_for_timeout(40)
            assert len(held)==1
            if config.get('is_mobile'):p.get_by_role('button',name='Game menu',exact=True).click()
            panel=p.locator('[data-panel="story-search"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            q=p.get_by_label('Word or phrase',exact=True)
            q.fill('LanternNeedle');expect(q).to_be_focused()
            expect(p.locator('#story-search-status')).to_contain_text('No matches')
            q.evaluate("el=>{window.searchInput=el;el.setSelectionRange(7,13,'backward')}")
            before=q.evaluate('el=>[el.selectionStart,el.selectionEnd,el.selectionDirection]')
            count=len(requests)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as reply:held[0].continue_()
            assert reply.value.ok
            expect(p.locator('#story-search-results')).to_contain_text('LanternNeedle')
            expect(q).to_be_focused()
            assert q.evaluate('el=>el===window.searchInput'),'story search input was replaced during a reply'
            assert q.evaluate('el=>[el.selectionStart,el.selectionEnd,el.selectionDirection]')==before,'selection changed on reply'
            expect(q).to_have_value('LanternNeedle')
            # Replace the selected characters, then clear. Both are local.
            q.press('Backspace');expect(q).to_have_value('Lantern')
            expect(p.locator('#story-search-results')).to_contain_text('LanternNeedle')
            assert len(requests)==count
            if config.get('is_mobile'):p.get_by_role('button',name='Close',exact=True).click()
            expect(field).to_have_value('')
            field.fill('Show my stats');p.get_by_role('button',name='Send',exact=True).click()
            for _ in range(50):
                if len(held)==2:break
                p.wait_for_timeout(40)
            assert len(held)==2
            if config.get('is_mobile'):p.get_by_role('button',name='Game menu',exact=True).click()
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            q.focus()
            expect(q).to_have_value('Lantern')
            q.evaluate("el=>{window.searchInput=el;el.setSelectionRange(2,4);window.oldHit=document.querySelector('#story-search-results li');window.statusChanges=0;window.statusObserver=new MutationObserver(()=>window.statusChanges++);window.statusObserver.observe(document.querySelector('#story-search-status'),{childList:true,subtree:true,characterData:true})}")
            count2=len(requests)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as reply:held[1].continue_()
            assert reply.value.ok
            expect(p.locator('.gm').last).to_contain_text('HP:')
            expect(q).to_be_focused()
            assert q.evaluate('el=>el===window.searchInput && el.selectionStart===2 && el.selectionEnd===4')
            assert p.evaluate("document.querySelector('#story-search-results li')===window.oldHit && window.statusChanges===0"),'unchanged result or status was repainted'
            assert len(requests)==count2
            p.get_by_role('button',name='Clear search',exact=True).click()
            expect(q).to_be_focused();expect(q).to_have_value('')
            expect(p.locator('#story-search-results').locator('li')).to_have_count(0)
            if config.get('is_mobile'):p.get_by_role('button',name='Close',exact=True).click()
            expect(field).to_have_value('')
            assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not errors,errors
            ctx.close();print(engine,config['viewport'],'preserved actual search field, selection, local matches and composer',flush=True)
