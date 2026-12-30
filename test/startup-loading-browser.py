"""Slow first load, failed module graph, manual reload, exact guest save/draft continuation."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3140').rstrip('/')
engine=os.getenv('BROWSER','webkit')
expect.set_options(timeout=30000)
with sync_playwright() as pw:
    opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    if os.getenv('HOSTED')=='1':opts['proxy']={'server':os.environ['HTTPS_PROXY']}
    with getattr(pw,engine).launch(**opts) as b:
        for mobile in (True,False):
            cfg={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}} if mobile else {'viewport':{'width':1440,'height':900}}
            if os.getenv('HOSTED')=='1':cfg['ignore_https_errors']=True
            c=b.new_context(**cfg);p=c.new_page();errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            # Even if the tiny bootstrap itself can't load, the honest static
            # loading/refresh instruction and disabled controls are present.
            p.route('**/startup.js',lambda r:r.abort(),times=1)
            p.goto(base,wait_until='domcontentloaded',timeout=90000)
            expect(p.locator('#startup')).to_be_visible()
            expect(p.locator('#startup-retry')).to_be_hidden()
            expect(p.locator('#theme-toggle')).to_be_disabled()
            expect(p.locator('#worlds')).to_be_disabled()
            expect(p.locator('#startup')).to_contain_text('reload it in your browser')
            # Hold the heavier game module after bootstrap execution.
            held=[];p.route('**/game.js',lambda r:held.append(r),times=1)
            p.goto(base+'/?play=p1',wait_until='commit',timeout=90000)
            expect(p.locator('#startup-retry')).to_be_visible()
            expect(p.locator('#startup-status')).to_contain_text('Loading the adventure library')
            expect(p.locator('#theme-toggle')).to_be_disabled();expect(p.locator('#worlds')).to_be_disabled()
            expect(p.locator('#app')).to_have_attribute('aria-busy','true')
            expect(p.locator('#startup-status')).to_contain_text('Still loading',timeout=20000)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if engine=='chromium':p.screenshot(path=f'/tmp/irm155-startup-{engine}-{mobile}.png')
            assert len(held)==1
            held[0].abort()
            expect(p.locator('#startup-status')).to_contain_text('The game could not load')
            expect(p.locator('#theme-toggle')).to_be_disabled()
            expect(p.locator('#app')).to_be_hidden()
            if engine=='webkit':p.screenshot(path=f'/tmp/irm155-startup-{engine}-{mobile}.png')
            assert p.evaluate('localStorage.length')==0
            p.locator('#startup-retry').click()
            f=p.locator('#msg');expect(f).to_be_enabled(timeout=120000)
            expect(p.locator('#startup')).to_be_hidden()
            expect(p.locator('#theme-toggle')).to_be_enabled()
            expect(p.locator('#worlds')).to_be_enabled()
            expect(p.locator('#app')).to_have_attribute('aria-busy','false')
            expect(p.locator('#story-heading')).to_have_text('Letters at Maple Academy')
            expect(p.locator('.sub')).to_contain_text('Turn 0')
            p.locator('#theme-toggle').click()
            expect(p.locator('html')).to_have_attribute('data-theme','light')
            p.locator('#action-choices .pick').first.click();expect(p.locator('.sub')).to_contain_text('Turn 1')
            old=p.locator('.gm').last.text_content()
            f.fill('Unsent student note')
            # Fail a dependency during a subsequent actual reload, not a
            # story API call. Then manually reload back into the same save.
            p.route('**/worlds.js',lambda r:r.abort(),times=1)
            p.reload(wait_until='commit',timeout=90000)
            expect(p.locator('#startup-status')).to_contain_text('The game could not load',timeout=120000)
            expect(p.locator('#worlds')).to_be_disabled()
            p.locator('#startup-retry').click()
            expect(f).to_be_enabled(timeout=120000)
            expect(p.locator('.sub')).to_contain_text('Turn 1')
            assert p.locator('.gm').last.text_content()==old
            expect(f).to_have_value('Unsent student note')
            expect(p.locator('html')).to_have_attribute('data-theme','light')
            expect(p.locator('#startup')).to_be_hidden()
            # Delayed successful load should remove the loading state and
            # not ask the player to retry or restart.
            held=[];p.route('**/game.js',lambda r:held.append(r),times=1)
            p.reload(wait_until='commit',timeout=90000)
            expect(p.locator('#startup-retry')).to_be_visible()
            expect(p.locator('#theme-toggle')).to_be_disabled()
            for _ in range(100):
                if held:break
                p.wait_for_timeout(50)
            assert held
            held[0].continue_()
            expect(f).to_be_enabled(timeout=120000)
            expect(p.locator('#startup')).to_be_hidden()
            expect(p.locator('.sub')).to_contain_text('Turn 1')
            expect(f).to_have_value('Unsent student note')
            assert not errors,errors
            c.close()
            print(engine,'320px phone' if mobile else 'desktop','static fallback, slow timer, failed module/dependency, guest reload, exact old turn and draft passed',flush=True)
