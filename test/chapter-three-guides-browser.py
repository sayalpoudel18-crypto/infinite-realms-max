"""Named guide location follows Chapter III contacts without moving or spending a turn."""
import os,secrets
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
world='h-fire'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for path,travel,choice,place,npc in [
        ('inquiry','Go to Testing Plaza','Give Lin the evidence for a private inquiry','Seal Room','Lin'),
        ('public','Go to Rain Court','Publish the evidence in Rain Court','Lantern Steps','Wen'),
        ('bargain','Go to Rain Court','Make a deal with Sui to open the south gate','Wayside Shelter','Mei')]:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        p=ctx.new_page();p.goto(base+'/?play='+world)
        field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        identity={'world':world,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)}
        d=ctx.request.post(base+'/api/campaign',data=identity).json()
        def api(line):
            global d
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':d['revision'],'requestId':secrets.token_hex(16),'message':line})
            assert r.ok,(line,r.status);d=r.json()
        def send(line):
            global d
            expect(field).to_be_enabled();field.fill(line)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                p.get_by_role('button',name='Send',exact=True).click()
            assert got.value.ok;expect(field).to_have_value('')
            d=got.value.json();return d
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
                     'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan',
                     'Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower','Ask Mei about the bell order',
                     travel,choice,'Continue to Chapter III']:api(line)
        assert d['state']['chapterThree']['path']==path and d['state']['location']==place
        p.reload();expect(field).to_be_enabled()
        send('Tell '+npc+' my name is Arin')
        p.reload();expect(field).to_be_enabled()
        before=d['state']
        r=send('Where is '+npc+'?');assert 'here at **'+place+'**' in r['narration'] and r['state']==before
        if path in ('inquiry','public'):
            r=send('Ask '+npc+' what grade my spirit root is')
            assert 'Fire · High Grade' in r['narration'] and r['state']==before and 'Go there to ask' not in r['narration']
            r=send('Ask '+npc+' what can I do with my root?')
            assert 'Fire · High Grade' in r['narration'] and r['state']==before
        if path=='inquiry':
            assert 'Ember Thread' in send('Ask Lin about Ember Thread')['narration']
            r=send('Ask Lin how much does it cost?');assert 'Current cost:' in r['narration'] and r['state']==before
            r=send('Train to the next stage');assert 'Testing Plaza' in r['narration'] and r['state']==before
            r=send('Practice footwork');assert 'Testing Plaza' in r['narration'] and r['state']==before
        else:
            r=send('Ask Lin how strong am I');assert 'Lin is at the Testing Plaza' in r['narration'] and r['state']==before
        assert 'Arin' in send('Ask '+npc+' what my name is')['narration']
        send('Go to Testing Plaza');plaza=d['state']
        r=send('Ask Lin what grade my spirit root is');assert 'Fire · High Grade' in r['narration'] and r['state']==plaza
        if path=='public':
            r=send('Ask Wen what grade my spirit root is');assert 'Lantern Steps' in r['narration'] and 'Sect Archive' in r['narration'] and r['state']==plaza
        if path=='inquiry':
            send('Go to Sect Archive');away=d['state']
            r=send('Ask Lin what grade my spirit root is');assert 'Seal Room' in r['narration'] and 'Testing Plaza' in r['narration'] and r['state']==away
        ctx.close();print(path+': actual location, memory, advice, composer and travel passed',flush=True)
