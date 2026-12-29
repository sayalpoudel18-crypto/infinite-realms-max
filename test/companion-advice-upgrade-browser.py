"""Actual older .124 guest saves retain progress while companion wording improves."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    for world,ally in [('p1','Mina'),('p6','Dex')]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base+'/?play='+world);f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
        def send(line=None,p=p,f=f):
            if line:f.fill(line)
            button=p.get_by_role('button',name='Send',exact=True) if line else p.locator('.sug .pick').first
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:button.click()
            assert response.value.ok;expect(f).to_have_value('');expect(f).to_be_enabled()
            return response.value.json()
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        d=send('Tell my companion my goal is to help my sister')
        assert 'help my sister' in d['narration']
        d=send();assert len(d['state']['clues'])==1
        games.append((world,ally,ctx,p,f,send,key,d['state']))
    print('BEFORE_READY',flush=True)
    for i in range(180):
        try:
            if games[0][2].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('upgrade not started')
    for world,ally,ctx,p,f,send,key,old in games:
        p.reload();expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)==key
        d=send('Ask '+ally+' what my goal is');assert 'help my sister' in d['narration']
        for k in ['turn','stats','clues','inventory','quests','characterMemory']:assert d['state'][k]==old[k],k
        d=send('Ask '+ally+' what I should do next');assert 'Go' in d['narration'] or 'go to' in d['narration'] or 'Try this' in d['narration'],d['narration']
        send('Show my stats');p.reload();expect(f).to_be_enabled()
        d=send('Why?');assert 'establish that part of the story' in d['narration']
        assert d['state']['turn']==old['turn'] and d['state']['stats']==old['stats']
        ctx.close();print(world,'genuine old save, memory, current lead and no turn spent passed',flush=True)
