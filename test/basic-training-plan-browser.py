"""Read-only training planner and costs in fresh mobile guests."""
import re,os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for i,world in enumerate(['h','h-fire','h-dual','h-wood','h-earth','h-metal']):
        device=dict(pw.devices['iPhone 13'])
        if i%2==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(base+'/?play='+world)
        f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        def btn(name):return p.get_by_role('button',name=name,exact=True)
        def send(line,tap=False):
            expect(f).to_be_enabled()
            if not tap:f.fill(line)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn(line if tap else 'Send').click()
            assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
            return got.value.json()
        d=send('Train to the next stage');assert d['state']['progression']['level']==2
        d=send('Rest');before=d['state']
        btn('Game menu').click()
        panel=p.locator('[data-panel="cultivation"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        d=send('Compare safe training plans',tap=True)
        assert d['state']==before and not d['resolved']
        match=re.search(r'Lowest energy with basic practice: (\d+) energy[^\n]*\nSteps: ([^\n]+)',d['narration'])
        assert match,d['narration']
        assert 'Nothing is queued' in d['narration']
        p.reload();expect(f).to_be_enabled()
        same=send('How can I train efficiently?');assert same['state']==before and same['narration']==d['narration']
        if world in ['h','h-dual']:
            spent=0
            for group in match[2].split(' → '):
                action,n=group.rsplit(' ×',1)
                for _ in range(int(n)):
                    if d['state']['stats']['energy']<4:d=send('Rest')
                    prior=d['state']['stats']['energy']
                    d=send(action);assert d['resolved'];spent+=prior-d['state']['stats']['energy']
            assert spent==int(match[1]) and d['state']['progression']['level']==3
            check=send('Compare safe training plans')
            assert 'Prism Trial' in check['narration'] and 'separate 4 energy' in check['narration']
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not errors,errors
        ctx.close();print(world+': menu and typed plan agree after reload; read-only, costs and trial verified where executed',flush=True)
