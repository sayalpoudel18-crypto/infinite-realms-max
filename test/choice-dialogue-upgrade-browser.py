"""Old .31 saves keep original clues and choices while gaining new conversations."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3137').rstrip('/')
old=os.getenv('OLD_VERSION','0.9.31')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def send(page,line):
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled(timeout=20000)
        field.fill(line)
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            page.get_by_role('button',name='Send',exact=True).click()
        assert got.value.ok,line
        expect(field).to_have_value('')
        expect(field).to_be_enabled()
        return got.value.json()
    specs=[
      ('a',['Listen to the recording of the voice','Practice Rook’s hand signals'],'afterfallSignal','hands','Ask Rook about our signal','I can see your hands','Ask her why','raised hand'),
      ('a',['Listen to the recording of the voice','Let Tomas call the roll'],'afterfallSignal','roll','Ask Tomas about the roll call','counting cots, not names','Ask him why','cot list is new'),
      ('n',['Inspect the camera footage','Sign the camera discrepancy report','Examine the ceiling duct','Go to Tower Lobby','Check the elevator access logs'],'neonReport','signed','Ask Quill about her badge','22:10','Ask her why','badge is not a person'),
      ('n',['Inspect the camera footage','Keep the camera discrepancy private','Examine the ceiling duct','Go to Tower Lobby','Check the elevator access logs'],'neonReport','private','Ask Quill about her badge','22:10','Ask her why','badge is not a person'),
      ('v',['Inspect the engagement contract','Ask Odile to testify','Compare the signature ink','Go to Ballroom Gallery','Listen to the gossip in the gallery'],'odileWitness','testify','Ask Voss about the courier','quiet hands','Ask him why','discretion is not a crime'),
      ('v',['Inspect the engagement contract','Keep Odile out of it','Compare the signature ink','Go to Ballroom Gallery','Listen to the gossip in the gallery'],'odileWitness','private','Ask Voss about the ink','iron-gall','Ask him why','ink does not identify the hand'),
    ]
    active=[]
    for world,lines,field,value,question,answer,follow,reason in specs:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        assert ctx.request.get(base+'/api/health').json()['version']==old
        page=ctx.new_page()
        page.goto(base+'/?play='+world)
        for line in lines: result=send(page,line)
        state=result['state']
        assert state[field]==value
        active.append((ctx,page,state,field,value,question,answer,follow,reason))
    print('BEFORE_READY: six old Afterfall, Neon and Villainess saves with independent choices',flush=True)
    for _ in range(90):
        try:
            if active[0][0].request.get(base+'/api/health',timeout=10000).json()['version']==target: break
        except Exception: pass
        time.sleep(2)
    else: raise AssertionError('Target version not served')
    def without_focus(state):
        return {k:v for k,v in state.items() if k!='conversation'}
    for ctx,page,oldstate,field,value,question,answer,follow,reason in active:
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn '+str(oldstate['turn']))
        result=send(page,question)
        assert answer in result['narration'],(question,result['narration'])
        assert result['state'][field]==value
        assert without_focus(result['state'])==without_focus(oldstate)
        page.reload()
        result=send(page,follow)
        assert reason in result['narration'],(follow,result['narration'])
        assert without_focus(result['state'])==without_focus(oldstate)
        ctx.close()
print('iPhone WebKit: six old .31 choices, clues, stats and memories preserved; new dialogues available')
