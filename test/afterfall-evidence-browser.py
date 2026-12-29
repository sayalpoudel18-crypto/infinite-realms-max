"""Fresh and genuine older Afterfall saves: clue-specific survivor chats."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def send(g,line,tap=False):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            p.get_by_role('button',name=line if tap else 'Send',exact=True).click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=got.value.json();return g['d']
    def ask(g,line,expected,tap=False):
        before={k:v for k,v in g['d']['state'].items() if k!='conversation'}
        d=send(g,line,tap)
        assert expected in d['narration'],(line,d['narration'])
        assert not d['resolved'] and before=={k:v for k,v in d['state'].items() if k!='conversation'},line
        return d
    games=[]
    for i,ending in enumerate(['salt','escape']):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play=a');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'p':p,'f':f,'ctx':ctx,'errors':errors,'key':p.evaluate("localStorage.getItem('irm-v1-key-a')")}
        for line in ['Listen to the recording of the voice','Go to Sealed Gate','Examine the mud at the gate','Go to Evacuation Shelter']:send(g,line)
        if ending=='escape':
            for line in ['Go to Ventilation Corridor','Inspect the vent grates','Go to Evacuation Shelter']:send(g,line)
        games.append((g,ending))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(150):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,ending in games:
        p,f=g['p'],g['f'];p.reload();expect(f).to_be_enabled()
        assert p.evaluate("localStorage.getItem('irm-v1-key-a')")==g['key']
        if ending=='salt':
            ask(g,'Ask Rook about the salt ring','prints stop at the salt',tap=True)
            ask(g,'Show me my stats','current stats')
            p.reload();expect(f).to_be_enabled()
            ask(g,'Ask her why','where the wall meets the vents')
            ask(g,'Ask him why','Do you mean Tomas or Rook')
            ask(g,'Ask her about the vent grates','haven’t inspected the vents')
            for line in ['Go to Ventilation Corridor','Inspect the vent grates','Go to Evacuation Shelter']:send(g,line)
        ask(g,'Ask Rook about the vent grates','only clean grate',tap=True)
        ask(g,'Ask Tomas about the radio log','haven’t read the log')
        ask(g,'Ask him why','haven’t read the log')
        send(g,'Study the radio log')
        ask(g,'Ask Tomas about the radio log','names match yesterday',tap=True)
        p.reload();expect(f).to_be_enabled()
        ask(g,'Ask him why','not a new report from outside')
        ask(g,'Ask Rook about the vent grates','Now we decide')
        ask(g,'Ask Rook whether we should stay or leave','single file')
        send(g,'Go to Ventilation Corridor')
        d=send(g,'Re-salt the clean vent grate' if ending=='salt' else 'Lead the survivors out through the vent')
        assert d['state']['ending']['id']==ending
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors']
        g['ctx'].close();print(ending+': grounded questions, reload, distinct ending passed',flush=True)
