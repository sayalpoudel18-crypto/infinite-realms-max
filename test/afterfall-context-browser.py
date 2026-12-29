"""Actual Afterfall clue and conversation context, optional preparation and old saves."""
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
        assert not d['resolved'] and old=={k:v for k,v in d['state'].items() if k!='conversation'},line
        return d
    def resume(g):
        g['p'].reload();expect(g['f']).to_be_enabled()
        assert g['p'].evaluate("localStorage.getItem('irm-v1-key-a')")==g['key']
    games=[]
    for i,kind in enumerate(['voice','signal','grate']):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play=a');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'key':p.evaluate("localStorage.getItem('irm-v1-key-a')")}
        send(g,'Ask Tomas about the voice')
        if kind!='voice':
            send(g,'Listen to the recording of the voice')
            send(g,'Practice Rook’s hand signals' if kind=='signal' else 'Let Tomas call the roll')
        if kind=='grate':
            for line in ['Go to Sealed Gate','Examine the mud at the gate','Go to Ventilation Corridor','Inspect the vent grates']:send(g,line)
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
        if kind=='voice':
            ask(g,'Ask what it means','said Father')
            send(g,'Listen to the recording of the voice')
            ask(g,'What does that mean?','exact same breaths and pauses')
            send(g,'Practice Rook’s hand signals',tap=True)
        if kind in ['voice','signal']:
            ask(g,'Ask Rook why','raised hand')
            ask(g,'Show me my stats','current stats')
            ask(g,'Ask what it means','raised hand')
            send(g,'Give Tomas a ration');resume(g)
            ask(g,'Ask what it means','keeping their share')
            ask(g,'Ask her why','Do you mean Tomas or Rook')
            ask(g,'Ask Tomas why','keeping their share')
            send(g,'Tell Tomas my name is Arin')
            ask(g,'What does that mean?','Which part do you mean')
            ask(g,'Ask Tomas what my name is','Arin')
            send(g,'Go to Sealed Gate');send(g,'Examine the mud at the gate')
            ask(g,'Ask what it means','salt is a barrier')
            ask(g,'Ask her why','back at the shelter')
            ask(g,'What does that mean?','salt is a barrier')
            send(g,'Go to Ventilation Corridor');send(g,'Inspect the vent grates')
        ask(g,'What does that mean?','gap in that protection')
        send(g,'Go to Evacuation Shelter');send(g,'Study the radio log')
        ask(g,'Ask what it means','copies living voices')
        ask(g,'Ask Tomas whether we should stay or leave','carry the medicine');resume(g)
        ask(g,'Ask him why','sick may need help climbing')
        ask(g,'Ask Rook whether we should stay or leave','single file')
        ask(g,'Ask what it means','place the voice already knows')
        send(g,'Go to Ventilation Corridor')
        ask(g,'Should we stay or leave?','single file')
        ask(g,'What does that mean?','damaged grate must be sealed')
        if kind=='grate':
            d=send(g,'Lead the survivors out through the vent')
            assert d['state']['ending']['id']=='escape' and 'daughter’s real voice' in d['narration']
        else:
            d=send(g,'Re-salt the clean vent grate')
            assert d['state']['ending']['id']=='salt' and 'Rook gives the stop signal' in d['narration']
            assert 'Tomas divides the ration' in d['narration']
        assert g['p'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors']
        g['ctx'].close();print(kind+': actual clue, speech, optional preparation and ending passed',flush=True)
