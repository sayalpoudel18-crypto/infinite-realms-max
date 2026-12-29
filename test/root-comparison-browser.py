"""Read-only root comparisons work for independent phone guests without leaking mystery identity."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=20000)
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,root in [('h',None),('h-fire','Fire'),('h-dual','Fire and Water'),('h-wood','Wood'),('h-earth','Earth'),('h-metal','Metal')]:
        config=dict(pw.devices['iPhone 13'])
        if world=='h':config.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**config);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(base+'/?play='+world)
        field=p.get_by_role('textbox',name='Your message')
        def btn(n):return p.get_by_role('button',name=n,exact=True)
        def send(line,pattern=None):
            expect(field).to_be_enabled();field.fill(line)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn('Send').click()
            assert got.value.ok,line
            d=got.value.json();expect(field).to_have_value('');expect(field).to_be_enabled()
            if pattern:assert pattern in d['narration'],(line,d['narration'])
            return d
        btn('Game menu').click()
        details=p.locator('[data-panel="cultivation"]')
        if details.get_attribute('open') is None:details.locator('summary').click()
        expect(details.locator('#root-comparison-hint')).to_contain_text('Compare spirit roots')
        btn('Close').click()
        d=send('Compare spirit roots','no single strongest root')
        before=d['state']
        assert before['turn']==0 and not before['clues']
        assert 'Void ·' not in d['narration']
        for text in ['Fire · High Grade','Fire and Water · Normal Grade','Wood · Normal Grade','Metal · Normal Grade','Earth · Normal Grade']:
            assert text in d['narration']
        for line,answer in [('Ask Lin which root is best for healing?','For healing, Wood'),('Which root is best for shielding?','For shielding, Earth'),('Which root is best for sparring?','For sparring focus, Metal'),('Compare Fire and Water with Fire','Root comparison'),('Compare spirit roots; Cultivate','one comparison at a time')]:
            assert send(line,answer)['state']==before,line
        p.reload()
        d=send('Compare my root with Fire','not confirmed yet' if not root else 'same root' if root=='Fire' else 'Root comparison')
        assert d['state']==before
        if world=='h':
            for line in ['Investigate my spirit roots','Investigate my spirit roots','Go to Sect Archive','Read folio seven in the Sect Archive']:d=send(line)
            p.reload()
            d=send('Compare my root with Fire','Void · Ancient Grade')
            assert '9 Qi per 5 energy' in d['narration'] and d['state']['spiritRoot']['confirmed']
            assert d['state']['turn']==4
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not errors,errors
        ctx.close()
        print(world,'comparison, reload, no spend and narrow layout passed',flush=True)
