"""Typed root variations, send clearing, theme preferences, and actual browser layout."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
engine=os.getenv('BROWSER','webkit')
with sync_playwright() as pw:
    kwargs={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    with getattr(pw,engine).launch(**kwargs) as browser:
        profiles=[{**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}},{'viewport':{'width':1440,'height':900}}]
        for i,cfg in enumerate(profiles):
            ctx=browser.new_context(**cfg);p=ctx.new_page();errors=[]
            p.on('pageerror',lambda err:errors.append(str(err)))
            p.goto(base);p.get_by_role('heading',name='Select a game').wait_for()
            toggle=p.locator('#theme-toggle')
            expect(toggle).to_have_attribute('aria-pressed','false');toggle.click()
            expect(p.locator('html')).to_have_attribute('data-theme','light');expect(toggle).to_have_attribute('aria-pressed','true')
            assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
            assert p.evaluate('''()=>['theme-toggle','worlds'].every(id=>{const b=document.getElementById(id),r=document.createRange();r.selectNodeContents(b);const x=r.getBoundingClientRect(),y=b.getBoundingClientRect();return x.left>=y.left+2&&x.right<=y.right-2})'''), 'header text spills outside its button'
            p.screenshot(path='/tmp/ir-light-'+engine+'-'+str(i)+'-home.png')
            p.goto(base+'/?play=h-dual')
            f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
            expect(p.locator('html')).to_have_attribute('data-theme','light')
            def send(line):
                f.fill(line)
                with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:p.get_by_role('button',name='Send',exact=True).click()
                assert response.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
                return response.value.json()
            initial=None
            for line in ['  WHATS  MY  SPRIT  ROOT  ','Waht is my spirti roto？','What is my spiriit rott','What   are   my   sprite   roots?','Whta is my sprirt toot?','what\u00a0is\u00a0my\u00a0spirtual\u00a0rooot']:
                d=send(line);assert 'Fire and Water' in d['narration'],(line,d['narration'])
                if initial is None:initial=d['state']
                assert d['state']==initial and not d['resolved']
            assert p.evaluate(r'''()=>{const lum=c=>{const a=c.match(/[\d.]+/g).slice(0,3).map(n=>{let v=Number(n)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]};return ['.gm','.you','.composer textarea','#theme-toggle','#action-choices button'].every(q=>{const e=document.querySelector(q),s=getComputedStyle(e),x=lum(s.color),y=lum(s.backgroundColor);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)>=4.5})}''')
            p.screenshot(path='/tmp/ir-light-'+engine+'-'+str(i)+'-story.png')
            f.fill('  Culitvate  ')
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as result:p.get_by_role('button',name='Send',exact=True).click()
            expect(f).to_have_value('');expect(f).to_be_enabled();assert 'Did you mean' in result.value.json()['narration']
            assert result.value.json()['state']==initial
            d=send('Cultivate and   then Rest');assert d['state']['turn']==initial['turn']+1
            assert 'Send the next action separately' in d['narration']
            d=send('Go   to   Sect Archive');assert d['state']['location']=='Sect Archive'
            assert d['state']['turn']==initial['turn']+2
            f.fill('Unsaved text that must stay')
            f.evaluate('el=>{window.originalComposer=el;el.focus();el.setSelectionRange(2,7)}')
            # Toggle on desktop or from mobile menu; neither may replace or clear the field.
            if cfg.get('is_mobile'):
                p.get_by_role('button',name='Game menu',exact=True).click()
                panel=p.locator('[data-panel="reading"]')
                if panel.get_attribute('open') is None:panel.locator('summary').click()
                p.locator('#menu-theme-toggle').click()
                expect(p.locator('html')).to_have_attribute('data-theme','dark')
                p.get_by_role('button',name='Close',exact=True).click()
            else:toggle.click()
            expect(p.locator('html')).to_have_attribute('data-theme','dark')
            expect(f).to_have_value('Unsaved text that must stay')
            assert f.evaluate('el=>el===window.originalComposer')
            toggle.click();expect(p.locator('html')).to_have_attribute('data-theme','light')
            p.reload();expect(f).to_be_enabled();expect(f).to_have_value('Unsaved text that must stay')
            expect(p.locator('html')).to_have_attribute('data-theme','light')
            # Block the preference write, verify the selected theme applies anyway,
            # survives a reply and can be persisted later without a toggle.
            p.evaluate("""()=>{const set=Storage.prototype.setItem;window.realSet=set;Storage.prototype.setItem=function(k,v){if(k==='irm-theme')throw new DOMException('Blocked','QuotaExceededError');return set.call(this,k,v)}}""")
            toggle.click();expect(p.locator('html')).to_have_attribute('data-theme','dark')
            expect(p.locator('#theme-warning')).to_be_visible()
            d=send('What is my spirit root?');expect(p.locator('html')).to_have_attribute('data-theme','dark')
            assert d['state']['turn']==initial['turn']+2
            p.evaluate('()=>Storage.prototype.setItem=window.realSet')
            p.locator('#retry-theme').click();expect(p.locator('#theme-warning')).to_be_hidden()
            assert p.evaluate("localStorage.getItem('irm-theme')")=='dark'
            p.reload();expect(f).to_be_enabled();expect(p.locator('html')).to_have_attribute('data-theme','dark')
            # Toggle with an actual reply held in the network. A new composer
            # draft must be kept when the old message's response comes back.
            held=[];p.route('**/api/story',lambda route:held.append(route),times=1)
            f.fill('What is my spirit root?')
            p.get_by_role('button',name='Send',exact=True).click()
            for _ in range(50):
                if held:break
                p.wait_for_timeout(40)
            assert len(held)==1
            expect(f).to_have_value('')
            toggle.click();expect(p.locator('html')).to_have_attribute('data-theme','light')
            f.fill('New draft during an old reply')
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:held[0].continue_()
            assert response.value.ok
            expect(p.get_by_role('button',name='Send',exact=True)).to_be_enabled()
            expect(f).to_have_value('New draft during an old reply')
            expect(p.locator('html')).to_have_attribute('data-theme','light')
            assert response.value.json()['state']['turn']==initial['turn']+2
            assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not errors,errors
            ctx.close();print(engine,cfg['viewport'],'six root typos, composer clearing, safe commands, theme persistence and blocked storage passed',flush=True)
