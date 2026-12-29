"""Local story search, real messages and clues, privacy, state and old save continuity."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def button(g,name):return g['p'].get_by_role('button',name=name,exact=True)
    def send(g,line):
        p=g['p'];field=g['f'];expect(field).to_be_enabled();field.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:
            button(g,'Send').click()
        assert response.value.ok
        expect(field).to_have_value('')
        expect(button(g,'Send')).to_be_enabled()
        return response.value.json()
    def resume(g):
        p=g['p'];f=g['f'];p.reload()
        expect(f.or_(button(g,'Your games')).first).to_be_visible()
        if not f.is_visible():
            button(g,'Your games').click()
            button(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
    def start(w,marker,small):
        device=dict(pw.devices['iPhone 13'])
        if small:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page()
        requests=[];errors=[]
        p.on('request',lambda req:requests.append((req.method,req.url)) if '/api/' in req.url else None)
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.goto(base+'/?play='+w)
        f=p.get_by_role('textbox',name='Your message')
        expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'requests':requests,'errors':errors,'id':w,'marker':marker,
          'title':p.locator('.story-title b').inner_text(),'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",w)}
        if w=='h':
            # Actual acquired evidence must remain findable even when dialogue ages out.
            send(g,'Inspect the pillar')
        d=send(g,marker)
        if w=='h':
            assert d['state']['clues']
            g['clue']=d['state']['clues'][0]
        g['before']=d['state']
        return g
    def panel(g,name):
        box=g['p'].locator('[data-panel="'+name+'"]')
        if box.get_attribute('open') is None:box.locator('summary').click()
        return box
    def search(g,value,match):
        p=g['p'];q=p.get_by_label('Word or phrase',exact=True)
        q.fill(value)
        expect(p.locator('#story-search-status')).to_contain_text(match)
        return p.locator('#story-search-results')
    games=[start('h','MarkerJade <svg onload=alert(1)>',True),start('a','MarkerAsh',False)]
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
        for g in games:resume(g)
    for g,other in zip(games,games[::-1]):
        p=g['p'];field=g['f'];marker=g['marker'].split()[0]
        field.fill('DraftNotSent '+marker)
        feed=p.locator('#feed')
        feed.evaluate('el=>el.scrollTop=0')
        scroll=feed.evaluate('el=>el.scrollTop')
        button(g,'Game menu').click()
        notes=panel(g,'notes')
        notes.locator('textarea').fill('PrivateNoteSecret '+marker)
        box=panel(g,'story-search')
        expect(box).to_contain_text('latest 40 saved messages, not the full story')
        # No story or save requests may be made by typing, clearing, or looking at results.
        count=len(g['requests'])
        results=search(g,'  '+marker.upper()+'  ',' match')
        expect(results).to_contain_text(g['marker'])
        expect(results.locator('svg')).to_have_count(0)
        expect(results).to_contain_text('You')
        search(g,other['marker'].split()[0],'No matches')
        search(g,'DraftNotSent','No matches')
        search(g,'PrivateNoteSecret','No matches')
        search(g,'<svg onload=alert(1)>',' match' if g['id']=='h' else 'No matches')
        if g['id']=='h':
            text=g['clue'].replace('’',"'")
            # Use a short reliable phrase taken from the actual saved clue text.
            search(g,text[:min(30,len(text))],' match')
            expect(results).to_contain_text('Clue 1')
            expect(results).to_contain_text(g['clue'])
        search(g,marker,' match')
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert p.locator('#story-search').evaluate('el=>el.getBoundingClientRect().height>=44')
        assert len(g['requests'])==count,g['requests'][count:]
        button(g,'Clear search').click()
        expect(p.get_by_label('Word or phrase')).to_have_value('')
        expect(p.get_by_label('Word or phrase')).to_be_focused()
        expect(results.locator('li')).to_have_count(0)
        search(g,marker,' match')
        button(g,'Close').click()
        expect(field).to_have_value('DraftNotSent '+marker)
        assert feed.evaluate('el=>el.scrollTop')==scroll
        # Search query is in-memory for this playthrough, not saved to disk.
        button(g,'Game menu').click()
        panel(g,'story-search')
        expect(p.get_by_label('Word or phrase')).to_have_value(marker)
        button(g,'Close').click()
        d=send(g,'Show me my stats')
        for k in ['turn','stats','clues','quests','inventory','memory','progression']:
            assert d['state'].get(k)==g['before'].get(k),k
        button(g,'Game menu').click()
        panel(g,'story-search');expect(p.get_by_label('Word or phrase')).to_have_value(marker)
        expect(p.locator('#story-search-results')).to_contain_text(g['marker'])
        button(g,'Close').click()
        resume(g)
        button(g,'Game menu').click()
        panel(g,'story-search')
        expect(p.get_by_label('Word or phrase')).to_have_value('')
        search(g,marker,' match')
        button(g,'Close').click()
        if g['id']=='a':
            # A pending story reply must refresh matches without stealing search focus.
            held=[]
            def hold(route):held.append(route)
            p.route('**/api/story',hold)
            field.fill('PendingNeedle')
            button(g,'Send').click()
            for _ in range(30):
                if held:break
                p.wait_for_timeout(100)
            assert len(held)==1
            button(g,'Game menu').click();panel(g,'story-search')
            search(g,'PendingNeedle','No matches')
            q=p.get_by_label('Word or phrase')
            expect(q).to_be_focused()
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as reply:
                held[0].continue_()
            assert reply.value.ok
            p.unroute('**/api/story',hold)
            expect(q).to_have_value('PendingNeedle')
            expect(q).to_be_focused()
            expect(p.locator('#story-search-results')).to_contain_text('PendingNeedle')
            button(g,'Close').click()
            expect(field).to_have_value('')
        if g['id']=='h':
            # More than 40 messages: an aged-out player message is not falsely searchable.
            for _ in range(21):send(g,'Look around')
            expect(feed.locator('.turn')).to_have_count(40)
            button(g,'Game menu').click();panel(g,'story-search')
            search(g,marker,'No matches')
            search(g,g['clue'][:30],' match')
            expect(results).to_contain_text('Clue 1')
            button(g,'Close').click()
        assert not g['errors'],g['errors']
        print(g['id']+': actual dialogue/clues, no private note or draft, guest isolation, local-only search, reload and 40-message limit passed',flush=True)
    for g in games:g['ctx'].close()
