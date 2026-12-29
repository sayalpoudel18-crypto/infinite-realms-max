"""Mobile guest conversation continuity; real .31 transcripts, no inferred remote speaker."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def send(g,line,tap=False):
        p,f=g['page'],g['field'];expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            p.get_by_role('button',name=line if tap else 'Send',exact=True).click()
        assert got.value.ok,line;expect(f).to_have_value('')
        d=got.value.json();g['d']=d;return d
    def reload(g):
        g['page'].reload();expect(g['field']).to_be_enabled()
        assert g['page'].evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['world'])==g['key']
    def unchanged(g,line,pattern):
        old=g['d']['state'];d=send(g,line)
        assert pattern in d['narration'],(line,d['narration'])
        assert old==d['state'] and not d['resolved'],line
        return d
    routes={
        'public':('Rain Court','Publish the evidence in Rain Court','Lantern Steps','Ask Wen for the missing names','Ask Wen why the witnesses won’t give names','Ask him why','Ask her why','Wen','Wen Ruo','price of being heard','every witness wants to be named'),
        'inquiry':('Testing Plaza','Give Lin the evidence for a private inquiry','Seal Room','Check Lin’s second seal','Ask Lin why the second seal matters','What does that mean?','Ask her how','Lin','Examiner Lin','matching mark in wax','two independent records'),
        'bargain':('Rain Court','Make a deal with Sui to open the south gate','Wayside Shelter','Ask Mei for the gate tally','Ask Mei why the keeper tally matters','Ask her how','Ask him why','Mei','Courier Mei','One cannot answer for the other','two promises must still be judged separately')
    }
    games=[]
    for i,(world,path,ending) in enumerate([('h','public','public'),('h-fire','inquiry','private'),('h-dual','bargain','public'),('h-wood','bargain','private')]):
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);g={'ctx':ctx,'page':p,'field':p.get_by_role('textbox',name='Your message'),'world':world,'errors':errors}
        expect(g['field']).to_be_enabled();g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        where,decision,place,lead,*_=routes[path]
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to '+where,decision,'Continue to Chapter III']:send(g,line)
        if upgrade and i<3:
            d=send(g,lead)
            assert d['state']['chapterThree']['record'] and 'dialogueContext' not in d['turns'][-1]
        games.append((g,path,ending))
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,path,ending in games:
        before=g['d']['state'];reload(g)
        where,decision,place,lead,advice,short,wrong,npc,full,pre,after=routes[path]
        if before['chapterThree']['record']:
            d=send(g,short)
            assert after in d['narration'],d['narration']
            for k in ['turn','stats','clues','inventory','quests','memory','npcKnowledge','chapterTwo','chapterThree','progression','location']:assert d['state'].get(k)==before.get(k),k
            assert d['turns'][-1]['dialogueContext']['speaker']==full
        else:
            send(g,'Show my stats')
            unchanged(g,'What does that mean?','Which part do you mean')
            unchanged(g,advice,{'public':'cannot promise','inquiry':'compared with the register','bargain':'one promise'}[path])
            reload(g);unchanged(g,short,pre)
            unchanged(g,'Show my inventory','Your inventory')
            unchanged(g,'Ask what it means?',pre)
            unchanged(g,wrong,'Do you mean '+full)
            unchanged(g,'Ask '+npc+' why',pre)
            send(g,lead,tap=True)
        reload(g);unchanged(g,'What does that mean?',after)
        unchanged(g,'Review the gate record',{'public':'Three accounts','inquiry':'second seal matches','bargain':'second keeper never signed in'}[path])
        unchanged(g,short,after)
        send(g,'Tell '+npc+' my name is Arin')
        unchanged(g,'What does that mean?','know you as Arin')
        unchanged(g,'Ask '+npc+' what my name is','Arin')
        unchanged(g,'Ask '+npc+' why','know you as Arin')
        send(g,advice)
        unchanged(g,short,after)
        send(g,'Go to South Gate')
        unchanged(g,short,full+' is at '+place)
        unchanged(g,'Ask Sui about the gate record','folders')
        reload(g);unchanged(g,'Ask him why','public has to trust')
        unchanged(g,'Ask her why','Do you mean Marshal Sui')
        unchanged(g,'Ask Sui whether to post or seal the shared record','Neither happens until you choose')
        unchanged(g,'What does that mean?','Neither has been chosen')
        send(g,'Go to '+place);unchanged(g,'Ask him why','Marshal Sui is at South Gate')
        unchanged(g,'Ask '+npc+' why',after)
        send(g,'Go to South Gate')
        send(g,'Post the shared record' if ending=='public' else 'Seal the shared record',tap=True)
        unchanged(g,'Ask Sui about the gate record','You chose a public account' if ending=='public' else 'You chose sealed testimony')
        reload(g);unchanged(g,'Ask him why','names are not' if ending=='public' else 'Two people hold the keys')
        assert g['d']['state']['characterMemory']['facts']['actor:'+full]['name']=='Arin'
        assert g['page'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['world']+': '+path+' route and Sui follow-ups, personal memory, reload passed',flush=True)
