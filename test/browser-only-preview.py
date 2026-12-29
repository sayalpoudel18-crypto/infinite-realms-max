"""Test the exact static preview in real browsers: no API network calls allowed."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','webkit')
with sync_playwright() as pw:
    kwargs={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    if base.startswith('https://') and os.getenv('HTTPS_PROXY'):kwargs['proxy']={'server':os.environ['HTTPS_PROXY']}
    with getattr(pw,engine).launch(**kwargs) as browser:
        for cfg in [{'viewport':{'width':1440,'height':900}},{**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}}]:
            if base.startswith('https://') and os.getenv('HTTPS_PROXY'):cfg['ignore_https_errors']=True # Cloud proxy CA is not in test browser trust store; curl TLS checked separately.
            ctx=browser.new_context(**cfg);p=ctx.new_page();errors=[];api=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
            p.goto(base,wait_until='domcontentloaded');expect(p.get_by_text('Browser-only playtest · v'+os.getenv('PREVIEW_VERSION','0.9.126-local.2'))).to_be_visible()
            expect(p.locator('#st')).to_have_text('● Local play ready')
            p.get_by_role('button',name='Search & discover').click();expect(p.locator('.card')).to_have_count(20)
            for card in p.locator('.card').all():
                card.scroll_into_view_if_needed();art=card.locator('img.world-art')
                expect(art).to_have_js_property('complete',True);assert art.evaluate('e=>e.naturalWidth>0')
            assert len(set(p.locator('.card img.world-art').evaluate_all('els=>els.map(e=>e.src)')))==20
            p.locator('#theme-toggle').click();expect(p.locator('html')).to_have_attribute('data-theme','light')
            p.goto(base+'/?play=h-dual',wait_until='domcontentloaded');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
            def send(line,match):
                f.fill(line);p.get_by_role('button',name='Send',exact=True).click()
                expect(f).to_have_value('');expect(f).to_be_enabled();expect(p.locator('.gm').last).to_contain_text(match)
            send('What is my spirit toot?','Fire and Water')
            send('Investigate my spirit roots','prism')
            p.reload(wait_until='domcontentloaded');expect(f).to_be_enabled()
            expect(p.locator('.you').last).to_contain_text('Investigate my spirit roots')
            expect(p.locator('html')).to_have_attribute('data-theme','light')
            # All 25 entry paths use the same local engine, open and resume in each browser.
            result=p.evaluate("""async()=>{const {localApi}=await import('/local-api.js');
                const ids=['h','t','n','v','a','s','h-dual','h-fire','h-wood','h-earth','h-metal',...Array.from({length:14},(_,i)=>'p'+(i+1))];
                const key='c'.repeat(64);let out=[];
                for(const world of ids){const body={world,key};const r=await localApi('/api/campaign',body);
                  const q=await localApi('/api/story',{...body,message:'Show my stats',revision:r.result.revision,requestId:'a'.repeat(32)});
                  const s=await localApi('/api/campaign',{...body,resumeOnly:true});
                  out.push([world,r.status,q.status,s.status,s.result.revision]);
                }
                return out;}""")
            assert all(x[1:]==[200,200,200,1] for x in result),result
            # Two simultaneous requests with same revision and one duplicate must not double-apply.
            stress=p.evaluate("""async()=>{const {localApi}=await import('/local-api.js');const b={world:'h',key:'e'.repeat(64)};
              const r=await localApi('/api/campaign',b);const p={...b,message:'Cultivate',revision:r.result.revision,requestId:'f'.repeat(32)};
              const [a,c,d]=await Promise.all([localApi('/api/story',p),localApi('/api/story',p),localApi('/api/story',{...p,requestId:'b'.repeat(32)})]);
              const saved=await localApi('/api/campaign',{...b,resumeOnly:true});
              return [a.status,c.status,d.status,saved.result.revision,saved.result.state.turn];}""")
            assert stress==[200,200,409,1,1],stress
            assert not api and not errors,(api,errors)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            ctx.close();print(engine,cfg['viewport'],'25/25 opens/resumes, actual composer, art, theme, idempotency; zero network API calls',flush=True)
