"""Tower log disclosure is an exact, intentional action on mobile and older saves."""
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
    def resume(g):
        g['p'].reload();expect(g['f']).to_be_enabled()
        assert g['p'].evaluate("localStorage.getItem('irm-v1-key-t')")==g['key']
    games=[]
    for i,kind in enumerate(['untouched','private','shared']):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play=t');f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        g={'ctx':ctx,'p':p,'f':f,'errors':errors,'key':p.evaluate("localStorage.getItem('irm-v1-key-t')")}
        send(g,'Read the interface log')
        send(g,'Ask Kade about his sister')
        if kind=='private':send(g,'Keep the log to yourself',tap=True)
        if kind=='shared':send(g,'Show Kade the attempt log',tap=True)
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
        snapshot=g['d']['state'];resume(g)
        for line in ['Tell Kade I have an attempt log','Tell Kade about the attempt log',
            'Give Kade a hug and read my log','Show Kade the timer while I read the attempt log',
            'Keep the log private or show Kade','Share my water with Kade while I read the log',
            'Show Kade the attempt log and shake his hand','Show Kade my wristband',
            'Show Kade and Iri the log','Show Kade the attempt log?']:
            d=send(g,line)
            # Old saves acquire derived display fields, but core gameplay and knowledge stay intact.
            for key in ['towerLog','turn','stats','inventory','clues','npcKnowledge','relationships','quests','memory','ending']:
                assert d['state'].get(key)==snapshot.get(key),(line,key,d['narration'])
            assert not d['resolved']
        if kind=='private':
            # Keep the previous private decision, and verify its distinct ending.
            assert 'Kade hasn’t seen it' in send(g,'Tell Kade about the log')['narration']
            d=send(g,'Keep the log to yourself')
            assert d['state']['towerLog']=='private'
        elif kind=='untouched':
            d=send(g,'Let Kade read my interface log')
            assert d['state']['towerLog']=='shared'
            assert d['state']['turn']==snapshot['turn']+1
            assert 'attempt-log' in d['state']['npcKnowledge']['Recruit Kade']
        else:
            d=send(g,'Share my attempt log with Kade')
            assert d['state']['towerLog']=='shared' and d['state']['turn']==snapshot['turn']
            assert d['state']['npcKnowledge']['Recruit Kade'].count('attempt-log')==1
        chosen=d['state'];resume(g)
        d=send(g,'Show my stats')
        assert d['state']['towerLog']==chosen['towerLog'] and d['state']['turn']==chosen['turn']
        for line in ['Go to Stairwell Landing','Inspect the stairwell wall','Go to Tower Lobby','Question Warden Iri','Go to Floor 2 Gate','Examine the seam in the Floor 2 gate']:send(g,line)
        if kind=='private':
            send(g,'Go to Tower Lobby');d=send(g,'Confront Warden Iri')
            assert d['state']['ending']['id']=='confront' and 'he wasn’t part of it' in d['narration']
            assert 'attempt-log' not in d['state']['npcKnowledge'].get('Recruit Kade',[])
        else:
            d=send(g,'Open the door marked 0')
            assert d['state']['ending']['id']=='door' and 'knock twice' in d['narration']
        assert g['p'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(kind+': log privacy, exact choice, reload and ending passed',flush=True)
