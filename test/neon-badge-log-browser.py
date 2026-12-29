"""A separate badge briefing choice and its consequences on a phone-sized browser."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for i,(report,plan,ending) in enumerate([('signed','shared','police'),('private','shared','confront'),('none','private','police'),('signed','private','confront')]):
        device=dict(pw.devices['iPhone 13'])
        if i%2==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(base+'/?play=n');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        key=p.evaluate("localStorage.getItem('irm-v1-key-n')")
        d=None
        def send(line,tap=False):
            global d
            expect(f).to_be_enabled()
            if not tap:f.fill(line)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                p.get_by_role('button',name=line if tap else 'Send',exact=True).click()
            assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
            d=got.value.json();return d
        def ask(line,phrase,tap=False):
            old={k:v for k,v in d['state'].items() if k!='conversation'}
            result=send(line,tap)
            assert phrase in result['narration'],(line,result['narration'])
            assert not result['resolved'] and old=={k:v for k,v in result['state'].items() if k!='conversation'}
        send('Inspect the camera footage')
        if report!='none':send('Sign the camera discrepancy report' if report=='signed' else 'Keep the camera discrepancy private')
        for line in ['Examine the ceiling duct','Go to Tower Lobby','Check the elevator access logs','Go to Crime Scene 14']:send(line)
        ask('Ask Pike about the badge log','haven’t seen the elevator log',tap=True)
        ask('Should I share the badge log with Pike?','only the badge log')
        assert not d['state'].get('neonBadgePlan')
        send('Share the badge log with Pike' if plan=='shared' else 'Keep the badge log private',tap=True)
        assert d['state']['neonBadgePlan']==plan
        assert d['state'].get('neonReport')==(None if report=='none' else report)
        knowledge=d['state']['npcKnowledge'].get('Officer Pike',[])
        assert ('n3' in knowledge)==(plan=='shared') and ('n1' in knowledge)==(report=='signed')
        ask('Show me my stats','current stats')
        p.reload();expect(f).to_be_enabled()
        assert p.evaluate("localStorage.getItem('irm-v1-key-n')")==key
        ask('Ask him why','badge doesn’t prove a face' if plan=='shared' else 'haven’t seen the elevator log')
        for line in ['Go to Service Roof','Search the service roof','Go to Crime Scene 14' if ending=='police' else 'Go to Tower Lobby']:send(line)
        result=send('Hand the evidence to Officer Pike' if ending=='police' else 'Confront Dr. Quill with the recorder')
        assert result['state']['ending']['id']==ending
        assert ('22:10 note' if plan=='shared' else 'badge log you kept private') in result['narration']
        p.reload();expect(f).to_be_enabled()
        ask('Review badge log decision','shared the badge log' if plan=='shared' else 'kept the badge log private')
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not errors,errors
        ctx.close();print(report+' '+plan+' '+ending+': exact disclosure, reload, no forced finale',flush=True)
