"""Chapter route maps and backtracking in actual mobile guest play."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for path,choice,where,lead,record in [
        ('inquiry','Give Lin the evidence for a private inquiry','Testing Plaza','Seal Room','Check Lin’s second seal'),
        ('public','Publish the evidence in Rain Court','Rain Court','Lantern Steps','Ask Wen for the missing names'),
        ('bargain','Make a deal with Sui to open the south gate','Rain Court','Wayside Shelter','Ask Mei for the gate tally')]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page()
        p.goto(base+'/?play=h-fire');field=p.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        def send(line):
            expect(field).to_be_enabled();field.fill(line)
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
                p.get_by_role('button',name='Send',exact=True).click()
            assert got.value.ok;expect(field).to_have_value('')
            return got.value.json()
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza',
                     'Enter the Sealed Chamber','Inspect the chamber seal','Go to Testing Plaza','Tell Lin about the murder plan',
                     'Read the letter','Go to Sect Archive','Compare the night ledger','Go to Bell Tower']:d=send(line)
        old=d['state']
        d=send('Show me the map');assert 'Rain Court' in d['narration'] and 'Sect Archive' in d['narration'] and d['state']==old
        assert 'Sect Archive' in send('Where was I before this?')['narration']
        d=send('Go back');assert d['state']['location']=='Sect Archive' and d['state']['turn']==old['turn']+1
        p.reload();expect(field).to_be_enabled()
        assert 'Bell Tower' in send('Where was I before this?')['narration']
        assert send('Go back')['state']['location']=='Bell Tower'
        for line in ['Ask Mei about the bell order','Go to '+where,choice,'Continue to Chapter III']:d=send(line)
        assert d['state']['location']==lead and d['state']['chapterThree']['path']==path
        old=d['state'];d=send('Show me the map')
        assert 'South Gate (after you collect the gate record)' in d['narration'] and d['state']==old
        assert send('Go to South Gate')['state']==old
        d=send('Go to Testing Plaza');old=d['state']
        p.reload();expect(field).to_be_enabled()
        d=send('Where was I before this?');assert lead in d['narration'] and d['state']==old
        assert send('Go back?')['state']==old
        assert send('Go back; Rest')['state']==old
        d=send('Go back');assert d['state']['location']==lead and d['state']['turn']==old['turn']+1
        d=send(record);assert d['state']['chapterThree']['record']
        d=send('Go to South Gate');assert d['state']['location']=='South Gate'
        p.reload();expect(field).to_be_enabled()
        assert lead in send('Where was I before this?')['narration']
        assert send('Go back')['state']['location']==lead
        assert send('Go back')['state']['location']=='South Gate'
        d=send('Post the shared record');ending=d['state']['chapterThree']
        assert ending['ending']['id']=='public'
        d=send('Go to Bell Tower');assert d['state']['location']=='Bell Tower' and d['state']['chapterThree']==ending
        ctx.close();print(path+': map, gated travel, backtrack, reload, saved ending passed',flush=True)
