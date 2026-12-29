"""Recent actual Orion speaker/clue context across reload and genuine 0.9.31 upgrade."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def send(g,line,tap=False):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as reply:
            p.get_by_role('button',name=line if tap else 'Send',exact=True).click()
        assert reply.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        d=reply.value.json();g['d']=d;return d
    def ask(g,line,expected):
        old={k:v for k,v in g['d']['state'].items() if k!='conversation'}
        d=send(g,line)
        assert expected in d['narration'],(line,d['narration'])
        assert not d['resolved'] and old=={k:v for k,v in d['state'].items() if k!='conversation'}
        return d
    def resume(g):
        g['p'].reload();expect(g['f']).to_be_enabled()
        assert g['p'].evaluate("localStorage.getItem('irm-v1-key-s')")==g['key']
    games=[]
    for i,kind in enumerate(['timestamp','voiceprint','eun']):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play=s');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'key':p.evaluate("localStorage.getItem('irm-v1-key-s')")}
        if kind=='eun':send(g,'Ask Navigator Eun why the course is perfect')
        else:
            send(g,'Analyze the signal');send(g,'Go to lab')
            send(g,'Ask HORIZON about the timestamp')
            if kind=='voiceprint':send(g,'Run a voiceprint analysis in the lab')
        if upgrade:assert 'dialogueContext' not in g['d']['turns'][-1]
        games.append((g,kind))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,kind in games:
        resume(g)
        if kind=='eun':
            ask(g,'Ask what it means','star keeps sliding')
            send(g,'Analyze the signal')
            ask(g,'What does that mean?','date inside the packet could be wrong')
            send(g,'Go to lab');send(g,'Run a voiceprint analysis in the lab')
        elif kind=='timestamp':
            ask(g,'Ask what it means','no independent clock')
            ask(g,'Ask HORIZON why','no independent clock')
            send(g,'Run a voiceprint analysis in the lab')
        ask(g,'What does that mean?','99.8% match')
        ask(g,'Ask it why','99.8% match')
        ask(g,'Ask her why','Which person do you mean')
        ask(g,'Ask HORIZON about the voiceprint','aged by decades')
        ask(g,'Show me my stats','current stats')
        ask(g,'Ask what it means','rhythm of the words')
        send(g,'Tell HORIZON my name is Arin')
        ask(g,'What does that mean?','Who do you want to ask')
        ask(g,'Ask HORIZON what my name is','Arin')
        send(g,'Go to bridge');send(g,'Check the navigation chart')
        ask(g,'What does that mean?','outside pull')
        send(g,'Go to cargo hold');send(g,'Examine the survey beacons in the cargo hold')
        ask(g,'What does that mean?','same loop')
        ask(g,'Ask it why','Which person do you mean')
        send(g,'Go to bridge');ask(g,'Ask Eun about the warning','haven’t heard the full warning')
        ask(g,'Ask what it means','hear the same recording')
        send(g,'Share the warning with Eun',tap=True);resume(g)
        ask(g,'Ask Eun why','You let me hear it instead')
        if kind=='eun':
            send(g,'Go to cargo hold');d=send(g,'Destroy the Orion beacon')
            assert d['state']['ending']['id']=='beacon' and 'saved a copy of the warning' in d['narration']
        else:
            d=send(g,'Turn the ship away from Orion')
            assert d['state']['ending']['id']=='turn' and 'outgoing warning' in d['narration']
        assert g['p'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors']
        g['ctx'].close();print(kind+': actual clue/speaker, reload, memory, final choice passed',flush=True)
