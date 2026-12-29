"""Real typed Neon guest flow, optionally migrate on the same local-preview origin."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','webkit')
kwargs={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
if base.startswith('https:') and os.getenv('HTTPS_PROXY'):kwargs['proxy']={'server':os.environ['HTTPS_PROXY']}
with sync_playwright() as pw,getattr(pw,engine).launch(**kwargs) as b:
    config=pw.devices['iPhone 13'] if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
    if base.startswith('https:') and os.getenv('HTTPS_PROXY'):config={**config,'ignore_https_errors':True}
    ctx=b.new_context(**config);p=ctx.new_page();errors=[];api=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
    p.goto(base+'/?play=n',wait_until='domcontentloaded')
    field=p.get_by_role('textbox',name='Your message')
    expect(field).to_be_enabled()
    def send(line,phrase,button=False):
        count=p.locator('.gm').count()
        if not button:field.fill(line)
        p.get_by_role('button',name=line if button else 'Send',exact=True).click()
        expect(p.locator('.gm')).to_have_count(count+1)
        expect(p.locator('.gm').last).to_contain_text(phrase)
        expect(field).to_have_value('');expect(field).to_be_enabled()
    send('Ask Officer Pike what happened','label, not a test')
    send('Inspect the camera footage','forty minutes',True)
    p.reload(wait_until='domcontentloaded');expect(field).to_be_enabled()
    send('Ask him what this means','actually a recording')
    expect(p.locator('.sub')).to_contain_text('Turn 1')
    send('Ask Pike about the cameras','empty doorway')
    send('Keep the camera discrepancy private','Only you have',True)
    send('Ask Pike about the cameras','private clock comparison')
    send('Examine the ceiling duct','duct',True)
    send('Ask him what this means','duct as an exit')
    expect(p.locator('.sub')).to_contain_text('Turn 3')
    p.reload(wait_until='domcontentloaded');expect(field).to_be_enabled()
    send('What does this mean?','duct as an exit')
    assert not errors and not api,(errors,api)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print(engine,'Neon typed clarification, no-repeat, private report, composer, reload passed',flush=True)
