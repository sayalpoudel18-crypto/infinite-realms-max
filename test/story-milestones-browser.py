"""Reproduce lost early recap after moves, then check saved stage summary."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','chromium')
with sync_playwright() as pw:
    opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    if base.startswith('https://') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
    with getattr(pw,engine).launch(**opts) as b:
        cfg={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}} if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
        if 'proxy' in opts:cfg['ignore_https_errors']=True
        c=b.new_context(**cfg);p=c.new_page();errors=[];api=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
        p.goto(base+'/?play=p14',wait_until='domcontentloaded',timeout=60000)
        f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
        expect(f).to_be_enabled(timeout=30000)
        p.locator('#action-choices .pick').first.click()
        expect(sub).to_contain_text('Turn 1',timeout=30000)
        expect(gm).to_contain_text('scratches mark the inside')
        for i,line in enumerate(['Whistle back']+['Go to Cellar','Go to Entrance Hall']*4):
            f.fill(line);p.locator('#send').click()
            expect(sub).to_contain_text('Turn '+str(i+2),timeout=30000);expect(f).to_be_enabled()
        p.reload(wait_until='domcontentloaded',timeout=90000)
        expect(f).to_be_enabled(timeout=30000)
        f.fill('Recap the story');p.locator('#send').click();expect(gm).to_contain_text('Story so far',timeout=30000)
        expect(gm).to_contain_text('scratches mark the inside')
        expect(gm).to_contain_text('house copied your note')
        expect(gm).to_contain_text('not a complete transcript')
        expect(gm).not_to_contain_text('Father Aldous has been feeding')
        expect(sub).to_contain_text('Turn 10');expect(f).to_have_value('')
        if engine=='webkit':p.locator('#game-menu').click()
        panel=p.locator('[data-panel=timeline]');panel.locator('summary').click()
        expect(panel).to_contain_text('Saved milestones');expect(panel).to_contain_text('scratches mark the inside')
        expect(panel).to_contain_text('house copied your note')
        expect(panel).to_contain_text('Recent events that changed your story')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if engine=='webkit':p.locator('#close-menu').click()
        p.reload(wait_until='domcontentloaded',timeout=90000)
        expect(sub).to_contain_text('Turn 10');expect(gm).to_contain_text('house copied your note')
        assert not errors and not api,(errors,api)
        c.close();print(engine,'actual guest moves and reload, retained early clue and choice, sidebar milestones, no API network requests',flush=True)
