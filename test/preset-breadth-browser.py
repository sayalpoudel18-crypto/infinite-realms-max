"""One fresh iPhone-profile WebKit route in every built-in preset, with both ending IDs sampled across the matrix."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
start=int(os.getenv('PRESET_START','1'));end=int(os.getenv('PRESET_END','14'))
allies=['Mina','Theo','Pera','Quill','Rex','Dex','Haru','Nuri','Sen','Mei','Mira','Kai','Sam','Wynn']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for i in range(start,end+1):
        world='p'+str(i);cfg=dict(pw.devices['iPhone 13'])
        if i%2==0:cfg.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**cfg);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda error:errors.append(str(error)))
        p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        def send(line=None,tap=False):
            expect(f).to_be_enabled()
            if line and not tap:f.fill(line)
            button=p.locator('.sug .pick').first if not line else p.get_by_role('button',name=line if tap else 'Send',exact=True)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:button.click()
            assert response.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
            return response.value.json()
        d=send('Ask '+allies[i-1]+' what I should do next')
        assert d['state']['turn']==0 and ('Try this' in d['narration'] or 'start with the witness' in d['narration']),d['narration']
        p.reload();expect(f).to_be_enabled()
        d=send('Why?');assert d['state']['turn']==0 and 'establish that part of the story' in d['narration']
        d=send('Ask '+allies[i-1]+' how they are feeling');assert d['state']['turn']==0 and 'doesn’t move' not in d['narration']
        for n in range(10):
            d=send()
            if len(d['state']['clues'])==4:break
        assert len(d['state']['clues'])==4,world
        index=i%2
        if i==6 and index==0:d=send()
        final=d['director']['options'][index]
        old=d['state'];d=send(final+'?');assert d['state']==old
        d=send(final);assert d['state']['ending']['id']==('b' if index else 'a'),(world,d['narration'])
        saved=d['state'];p.reload();expect(f).to_be_enabled()
        d=send('Show my stats');assert d['state']==saved
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth') and not errors,errors
        ctx.close();print(world,d['state']['ending']['title'],'first-person advice, feelings, tap routes, question safety and reload passed',flush=True)
