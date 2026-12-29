"""Mobile opening uncertainty: label accurately, reload safely, preserve exact key."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def button(page,name):return page.get_by_role('button',name=name,exact=True)
    def key(page,id):return page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",id)
    def marker(page,id):return page.evaluate("id=>localStorage.getItem('irm-v1-opening-'+id)",id)
    def shelf(p,id):
        return p.locator('.play[data-id="'+id+'"]')
    def root(p,id):return p.locator('[data-root="'+id+'"]')
    def library(p,id):
        p.goto(base)
        if id.startswith('p'):button(p,'Search & discover').click()
        else:button(p,'Choose a spirit root').click()
    def read_history(p,id):
        assert p.evaluate('history.state')=={'localResumeId':id}
        assert p.url==base+'/'
    def advance(p):
        p.locator('.sug .pick').first.click()
        expect(p.locator('.sub')).to_contain_text('Turn 1')
    games=[]
    if upgrade:
        # Real .31 pre-marker confirmed save versus a lost first request.
        for id,kind,title in [('h','confirmed','Path of the Hollow Star'),('p14','unconfirmed','The House Below')]:
            ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base+'/?play='+id) if kind=='confirmed' else library(p,id)
            if kind=='confirmed':advance(p)
            else:
                p.route('**/api/campaign',lambda r:r.abort())
                button(p,'Play '+title).click()
                expect(button(p,'Retry loading')).to_be_visible()
            k=key(p,id);assert k and not marker(p,id)
            games.append((ctx,p,id,kind,title,k))
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
        for ctx,p,id,kind,title,k in games:
            p.unroute('**/api/campaign')
            library(p,id)
            if id=='h':button(p,'Your games').click()
            expect(button(p,'Continue '+title)).to_be_visible()
            expect(p.get_by_text('Opening not confirmed',exact=True)).to_have_count(0)
            calls=[]
            def record(route):
                calls.append(route.request.post_data_json);route.continue_()
            p.route('**/api/campaign',record);button(p,'Continue '+title).click()
            if kind=='confirmed':
                expect(p.locator('.sub')).to_contain_text('Turn 1')
                read_history(p,id)
            else:
                expect(p.get_by_role('alert')).to_contain_text('Nothing was restarted')
                expect(button(p,'Finish starting this game')).to_have_count(0)
                expect(button(p,'Start a separate playthrough')).to_be_visible()
                read_history(p,id)
                p.reload();expect(p.get_by_role('alert')).to_contain_text('Nothing was restarted')
                expect(button(p,'Finish starting this game')).to_have_count(0)
            assert key(p,id)==k and all(c['key']==k and c['resumeOnly'] for c in calls)
            ctx.close();print(kind+': genuine .31 key stayed resume-only, never re-created',flush=True)
    else:
        for id,kind,title in [('h','not-reached','Path of the Hollow Star'),('p14','reply-lost','The House Below'),('h-fire','not-reached','Path of the Sunheart')]:
            device=dict(pw.devices['iPhone 13'])
            if id=='h':device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
            ctx=browser.new_context(**device);guest=browser.new_context(**device);p=ctx.new_page();watcher=ctx.new_page();other=guest.new_page()
            errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
            for page in (p,watcher,other):library(page,id)
            calls=[]
            def intercept(route):
                body=route.request.post_data_json;calls.append(body)
                if len(calls)==1:
                    if kind=='reply-lost':assert route.fetch().ok
                    route.abort()
                else:route.continue_()
            p.route('**/api/campaign',intercept)
            active=root(watcher,id) if id=='h-fire' else shelf(watcher,id)
            active.focus()
            if id=='h-fire':root(p,id).click()
            else:button(p,'Play '+title).click()
            expect(button(p,'Retry loading')).to_be_visible()
            k=key(p,id);assert k and marker(p,id)==k
            assert len(calls)==1 and not calls[0]['resumeOnly']
            read_history(p,id)
            expect(active).to_contain_text('Check opening')
            expect(active).to_be_focused()
            if id=='h-fire':
                expect(root(other,id)).to_have_text('Start: Fire · High Grade')
            else:
                expect(active).to_have_attribute('aria-label','Check opening of '+title)
                expect(active).to_have_attribute('aria-describedby','opening-status-'+id)
                expect(watcher.locator('#opening-status-'+id)).to_have_text('Opening not confirmed')
                expect(shelf(other,id)).to_have_text('Play adventure')
            assert key(other,id) is None
            p.reload()
            finish=button(p,'Finish starting this game')
            if kind=='not-reached':
                expect(finish).to_be_visible()
                assert calls[-1]['resumeOnly'] and calls[-1]['key']==k
                # Worlds shows the incomplete card as a check, not a new start.
                button(p,'Worlds').click();button(p,'Your games').click()
                check=button(p,'Check opening of '+title)
                expect(check).to_be_visible();check.click()
                expect(finish).to_be_visible()
                assert calls[-1]['resumeOnly'] and calls[-1]['key']==k
                finish.click()
                expect(p.locator('.sub')).to_contain_text('Turn 0')
                assert calls[-1]['key']==k and not calls[-1]['resumeOnly']
            else:
                expect(p.locator('.sub')).to_contain_text('Turn 0')
                assert calls[-1]['resumeOnly'] and calls[-1]['key']==k
                expect(finish).to_have_count(0)
            expect(p.locator('.sub')).to_contain_text('Turn 0')
            # Confirmation removal must refresh the watcher without a key-change event.
            expect(active).to_contain_text('Continue')
            expect(active).to_be_focused()
            assert marker(p,id) is None
            assert key(watcher,id)==k
            assert watcher.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
            advance(p)
            p.get_by_role('textbox',name='Your message').fill('Unsent draft for '+id)
            read_history(p,id);p.reload()
            expect(p.locator('.sub')).to_contain_text('Turn 1')
            expect(p.get_by_role('textbox',name='Your message')).to_have_value('Unsent draft for '+id)
            active.click();expect(watcher.locator('.sub')).to_contain_text('Turn 1')
            assert key(watcher,id)==k
            assert not errors,errors
            ctx.close();guest.close();print(id+': lost opening, same-key resume, shelf/root focus and draft passed',flush=True)
        # Custom creation is already saved as a card, but the first campaign
        # request may fail. Reload must recover the custom id, not regenerate it.
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base)
        button(p,'New game').click()
        p.locator('#create-adventure select[name=genre]').select_option('Fantasy')
        p.get_by_label('Setting',exact=True).fill('The Unopened Library')
        p.get_by_label('Hero',exact=True).fill('Nera')
        calls=[]
        def custom_open(route):
            calls.append(route.request.post_data_json)
            if len(calls)==1:route.abort()
            else:route.continue_()
        p.route('**/api/campaign',custom_open)
        button(p,'Create adventure').click()
        expect(button(p,'Retry loading')).to_be_visible()
        cards=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))")
        assert len(cards)==1;id=cards[0]['id'];k=key(p,id)
        assert marker(p,id)==k
        read_history(p,id);p.reload()
        expect(button(p,'Finish starting this game')).to_be_visible()
        assert calls[-1]['resumeOnly'] and calls[-1]['key']==k
        button(p,'Finish starting this game').click()
        expect(p.locator('.sub')).to_contain_text('Turn 0')
        assert not calls[-1]['resumeOnly'] and calls[-1]['key']==k
        advance(p)
        button(p,'Worlds').click();button(p,'Your games').click()
        expect(button(p,'Continue The Unopened Library')).to_be_visible()
        assert len(p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))"))==1
        ctx.close();print('custom: interrupted first campaign restored one card and the same key',flush=True)
