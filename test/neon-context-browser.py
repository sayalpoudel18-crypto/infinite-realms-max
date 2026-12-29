"""Neon clue and conversation context, mobile guest and older-save migration."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def send(g,line):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as reply:
            p.get_by_role('button',name='Send',exact=True).click()
        assert reply.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=reply.value.json();return g['d']
    def clarify(g,line,phrase):
        before=g['d']['state']
        d=send(g,line);assert phrase in d['narration'],(line,d['narration'])
        for k in ['turn','stats','inventory','clues','npcKnowledge','relationships','memory','neonReport','ending']:
            assert d['state'].get(k)==before.get(k),(line,k)
        assert not d['resolved'],line
    games=[]
    for stage in ['camera','badge','recorder']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play=n');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'key':p.evaluate("localStorage.getItem('irm-v1-key-n')")}
        send(g,'Inspect the camera footage')
        if stage!='camera':
            send(g,'Keep the camera discrepancy private' if stage=='badge' else 'Sign the camera discrepancy report')
            send(g,'Examine the ceiling duct');send(g,'Go to Tower Lobby')
            send(g,'Ask Quill about her alibi');send(g,'Check the elevator access logs')
        if stage=='recorder':
            send(g,'Go to Service Roof');send(g,'Search the service roof')
        games.append((g,stage))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,stage in games:
        p=g['p'];p.reload();expect(g['f']).to_be_enabled()
        assert p.evaluate("localStorage.getItem('irm-v1-key-n')")==g['key']
        clarify(g,'What does that mean?',{'camera':'actually a recording','badge':'hour before Quill','recorder':'same empty footage'}[stage])
        if stage=='camera':
            send(g,'Sign the camera discrepancy report')
            clarify(g,'What does that mean?','dispatch still has the original')
            send(g,'Examine the ceiling duct');clarify(g,'What does that mean?','duct as an exit')
            send(g,'Ask Pike about the duct');p.reload();expect(g['f']).to_be_enabled()
            clarify(g,'Ask him why','fresh scratches')
            send(g,'Go to Tower Lobby');send(g,'Check the elevator access logs')
        if stage!='recorder':
            send(g,'Ask Quill about her badge');clarify(g,'Ask her why','badge is not a person')
            send(g,'Tell Quill my name is Arin');p.reload();expect(g['f']).to_be_enabled()
            clarify(g,'What does that mean?','Which part do you mean?')
            send(g,'Go to Service Roof');send(g,'Search the service roof');clarify(g,'What does that mean?','same empty footage')
        send(g,'Go to Crime Scene 14' if stage=='badge' else 'Go to Tower Lobby')
        d=send(g,'Hand the evidence to Officer Pike' if stage=='badge' else 'Confront Dr. Quill with the recorder')
        assert d['state']['ending']['id']==('police' if stage=='badge' else 'confront')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(stage+': earned clue, reload, privacy and ending passed',flush=True)
