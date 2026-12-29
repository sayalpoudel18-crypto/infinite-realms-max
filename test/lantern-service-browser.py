"""Forty real portions, no double earnings; fresh and original .31 saves."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    for idx,(plan,ending) in enumerate([('gift','b'),('service','a'),('legacy','a')] if upgrade else [('gift','a'),('service','b')]):
        cfg=dict(pw.devices['iPhone 13'])
        if idx%2==0:cfg.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**cfg,accept_downloads=True);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda error,errors=errors:errors.append(str(error)))
        p.goto(base+'/?play=p7');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        def send(line=None,tap=False,p=p,f=f):
            expect(f).to_be_enabled()
            if line and not tap:f.fill(line)
            button=p.get_by_role('button',name=line if tap else 'Send',exact=True) if line else p.locator('.sug .pick').first
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:button.click()
            assert response.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
            return response.value.json()
        key=p.evaluate("localStorage.getItem('irm-v1-key-p7')")
        for i in range(8):
            d=send()
            if len(d['state']['clues'])==4:break
        assert len(d['state']['clues'])==4
        if plan=='legacy':
            d=send();assert d['state']['ending']['id']==ending
        games.append((plan,ending,ctx,p,f,send,key,d['state'],errors))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(180):
            try:
                if games[0][2].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for plan,ending,ctx,p,f,send,key,old,errors in games:
        p.reload();expect(f).to_be_enabled()
        assert p.evaluate("localStorage.getItem('irm-v1-key-p7')")==key
        d=send('Review the serving plan')
        for k in ['turn','stats','clues','inventory','ending']:assert d['state'].get(k)==old.get(k),k
        assert not d['state'].get('lanternServiceResult')
        if plan=='legacy':
            assert 'older completed festival' in d['narration']
            assert not d['state'].get('lanternServingPlan')
            ctx.close();print('Older completed festival had no backfill',flush=True);continue
        assert 'one pot serves exactly forty bowls' in d['narration'].lower()
        d=send('Ask Haru about the serving plan');before=d['state']
        send('Show my stats');p.reload();expect(f).to_be_enabled()
        d=send('Ask him why');assert 'Forty is forty' in d['narration'] and d['state']==before
        opposite='Keep all forty bowls for service' if plan=='gift' else 'Reserve one bowl for the lantern lighter'
        cmd='Reserve one bowl for the lantern lighter' if plan=='gift' else 'Keep all forty bowls for service'
        send(opposite,True);d=send(cmd,True);assert d['state']['lanternServingPlan']==plan and d['state']['stats']==old['stats']
        p.reload();expect(f).to_be_enabled()
        d=send('Review the serving plan',True);assert 'Nothing has been served' in d['narration']
        d=send('Ask Haru about the festival');assert ('reserve one of forty' if plan=='gift' else 'all forty bowls to service') in d['narration']
        finale='Offer to share the festival stall' if ending=='a' else 'Enter the festival cooking contest'
        d=send(finale+'?');assert not d['state'].get('ending')
        d=send(finale);r=d['state']['lanternServiceResult'];assert d['state']['ending']['id']==ending
        assert r['gifted']==int(plan=='gift') and r['paid']+r['tasting']+r['gifted']==40
        assert d['state']['stats']['gold']==old['stats']['gold']+r['paid'] and d['state']['stats']['reputation']==old['stats']['reputation']+r['rep']
        p.reload();expect(f).to_be_enabled();d=send('Review the serving plan',True);assert d['state']['lanternServiceResult']==r
        p.get_by_role('button',name='Game menu',exact=True).click();panel=p.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text(r['summary'])
        with p.expect_download() as info:p.get_by_role('button',name='Download story journal',exact=True).click()
        assert 'Festival serving record: '+r['summary'] in Path(info.value.path()).read_text()
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not errors,errors
        ctx.close();print(('actual .31 migration' if upgrade else 'fresh'),plan,ending,r['summary'],'passed',flush=True)
