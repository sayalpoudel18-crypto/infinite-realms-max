"""Mobile guests and genuine .31 saves; each Chapter III path needs its own evidence."""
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
        assert old==d['state'],line
        return d
    routes={
        'public':('Rain Court','Publish the evidence in Rain Court','Lantern Steps','Ask Wen for the missing names','Ask Wen to erase the names','Ask Wen why the witnesses won’t give names','cannot promise','Three accounts','basket maker points to her trade','signature lines empty'),
        'inquiry':('Testing Plaza','Give Lin the evidence for a private inquiry','Seal Room','Check Lin’s second seal','Inspect Ren’s old seal','Ask Lin why the second seal matters','compared with the register','second seal matches','matched seal in the public account','record of both keepers'),
        'bargain':('Rain Court','Make a deal with Sui to open the south gate','Wayside Shelter','Ask Mei for the gate tally','Ask Mei about her shopping list','Ask Mei why the keeper tally matters','one promise','second keeper never signed in','blank second-keeper line','who is covering the second watch')
    }
    games=[]
    for i,(world,path,ending) in enumerate([('h','public','public'),('h-fire','inquiry','private'),('h-dual','bargain','public'),('h-wood','public','private'),('h','inquiry','public'),('h-wood','bargain','private')]):
        if upgrade and i>=4:break
        device=dict(pw.devices['iPhone 13'])
        if i==0:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e,errors=errors:errors.append(str(e)))
        p.goto(base+'/?play='+world);g={'ctx':ctx,'page':p,'field':p.get_by_role('textbox',name='Your message'),'world':world,'errors':errors}
        expect(g['field']).to_be_enabled();g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        where,decision,place,lead,*_=routes[path]
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan','Read Wen Ruo’s sealed letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order','Go to '+where,decision,'Continue to Chapter III']:send(g,line)
        if upgrade and i==3:
            send(g,lead);send(g,'Go to South Gate');send(g,'Seal the shared record')
            assert g['d']['state']['chapterThree']['ending']['id']=='private'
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
        before=g['d']['state'];reload(g);d=send(g,'Review the gate record')
        for field in ['turn','stats','clues','inventory','quests','memory','npcKnowledge','chapterTwo','chapterThree','progression','location']:
            assert d['state'].get(field)==before.get(field),(g['world'],field)
        if before['chapterThree']['ending']:
            unchanged(g,'Post the shared record','already chose')
            g['ctx'].close();print(g['world']+': completed old Chapter III unchanged',flush=True);continue
        where,decision,place,lead,bad,advice,advice_pattern,proof,pub,priv=routes[path]
        assert 'haven’t collected' in d['narration']
        unchanged(g,advice,advice_pattern)
        for probe in [bad,lead+'?',lead+'; Rest',lead+' and Cultivate']:
            unchanged(g,probe,'No evidence discovered')
        unchanged(g,'Post the shared record','Collect your evidence before')
        send(g,'Go to Testing Plaza');unchanged(g,lead,place);send(g,'Go to '+place)
        old=g['d']['state'];d=send(g,lead,tap=True)
        assert proof in d['narration'] and d['state']['stats']['xp']==old['stats']['xp']+1
        reload(g);unchanged(g,lead,proof)
        unchanged(g,'Review chapter III evidence',proof)
        unchanged(g,'Seal the shared record','South Gate')
        send(g,'Go to South Gate')
        for probe in ['Post the shared record?','Seal the shared record; Rest','Post the shared record and Cultivate','Post the gate record from Chapter II']:
            unchanged(g,probe,'Neither happens until you choose')
        old=g['d']['state'];d=send(g,'Post the shared record' if ending=='public' else 'Seal the shared record',tap=True)
        assert d['state']['chapterThree']['ending']['id']==ending and d['state']['chapterTwo']['ending']['id']==path
        assert d['state']['stats']['xp']==old['stats']['xp']+4
        assert (pub if ending=='public' else priv) in d['narration']
        reload(g);unchanged(g,'Seal the shared record' if ending=='public' else 'Post the shared record','already chose')
        assert g['page'].evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['world']+': '+path+' → '+ending+' record and reload passed',flush=True)
