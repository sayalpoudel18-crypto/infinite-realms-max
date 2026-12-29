"""Guest iPhone WebKit guild affiliation, reversibility, journal and actual .31 upgrades."""
import os,time,secrets
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def start(title,done=False,end="a"):
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True);p=ctx.new_page();p.goto(base)
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        custom={'genre':'Isekai','setting':title,'hero':'Arin','companion':'Tess','goal':''}
        btn('New game').click();p.locator('#create-adventure select[name=genre]').select_option('Isekai')
        p.get_by_label('Setting',exact=True).fill(title);p.get_by_label('Hero',exact=True).fill('Arin')
        p.get_by_label('Companion (optional)').fill('Tess');btn('Create adventure').click()
        field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        world=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        identity={'world':world,'key':p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world),'custom':custom}
        g={'ctx':ctx,'p':p,'btn':btn,'field':field,'id':identity,'title':title}
        d=ctx.request.post(base+'/api/campaign',data=identity).json()
        for _ in range(12):
            if (d['state'].get('ending') if done else len(d['state']['clues'])==2):break
            r=ctx.request.post(base+'/api/story',data={**identity,'revision':d['revision'],'requestId':secrets.token_hex(16),'message':d['director']['options'][1 if done and end=='b' and len(d['state']['clues'])==4 else 0]})
            assert r.ok;d=r.json()
        assert d['state'].get('ending') if done else len(d['state']['clues'])==2
        g['d']=d;return g
    def resume(g):
        p=g['p'];f=g['field'];p.reload()
        expect(f.or_(g['btn']('Your games')).first).to_be_visible()
        if not f.is_visible():g['btn']('Your games').click();g['btn']('Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id']['world'])==g['id']['key']
    def send(g,cmd=None,choice=None):
        p=g['p'];f=g['field'];expect(f).to_be_enabled()
        if choice:button=g['btn'](choice)
        else:f.fill(cmd);button=g['btn']('Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:button.click()
        assert got.value.ok;expect(f).to_have_value('');g['d']=got.value.json();return g['d']
    cases=[('member','a'),('member','b'),('independent','a'),('independent','b')]
    if upgrade:cases=[('member','a'),('independent','b'),('completed','a'),('completed','b')]
    sessions=[(start('Amber Gate '+path+' '+end,path=='completed',end),path,end) for path,end in cases]
    if upgrade:
        print('BEFORE_READY',flush=True)
        for _ in range(160):
            try:
                if sessions[0][0]['ctx'].request.get(base+'/api/health',timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,path,end in sessions:
        before=g['d']['state'];resume(g)
        p=g['p'];btn=g['btn']
        if path=='completed':
            d=send(g,'Am I a guild member?')
            assert 'chapter has ended' in d['narration'] and 'not chosen' in d['narration']
            for k in ['turn','stats','clues','quests','memory','inventory','ending']:assert d['state'][k]==before[k]
            assert 'guildAffiliation' not in d['state']
            d=send(g,'Did we break the seal?');assert ('does not record breaking' if end=='a' else 'broke the seal') in d['narration']
            d=send(g,'Did the heroes return home?');assert ('does not establish' if end=='a' else 'not evidence that the people themselves arrived safely') in d['narration']
            d=send(g,'Can I go home?');assert ('does not record you going home' if end=='a' else 'No safe route') in d['narration']
            for k in ['turn','stats','clues','quests','memory','inventory','ending']:assert d['state'][k]==before[k]
            g['ctx'].close();print('Completed .31 save '+end+' unchanged; gate record passed',flush=True);continue
        expect(btn('Join the guild')).to_be_visible();expect(btn('Stay independent')).to_be_visible()
        d=send(g,'Should I join the guild?');assert 'guildAffiliation' not in d['state']
        for k in ['turn','stats','clues','quests','memory','inventory']:assert d['state'][k]==before[k]
        d=send(g,choice='Ask your companion about joining the guild');assert 'Tess says' in d['narration'] and d['state']['turn']==before['turn']
        resume(g);d=send(g,'Why?');assert 'Tess says' in d['narration'] and d['state']['turn']==before['turn']
        d=send(g,choice='Join the guild');assert d['state']['guildAffiliation']=='member'
        assert d['state']['inventory'].count({'name':'Guild member badge','qty':1})==1
        assert d['state']['turn']==before['turn']+1 and d['state']['stats']==before['stats']
        if path=='independent':
            d=send(g,choice='Leave the guild');assert d['state']['guildAffiliation']=='independent'
            assert not any(i['name']=='Guild member badge' for i in d['state']['inventory'])
        expected_turn=d['state']['turn'];resume(g)
        d=send(g,'Am I a guild member?');assert d['state']['guildAffiliation']==path and d['state']['turn']==expected_turn
        btn('Game menu').click();panel=p.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text('Guild affiliation')
        expect(panel).to_contain_text('Registered guild member' if path=='member' else 'Independent adventurer')
        with p.expect_download() as got:btn('Download story journal').click()
        journal=Path(got.value.path()).read_text();assert 'Guild affiliation:' in journal
        btn('Close').click()
        for _ in range(8):
            if len(d['state']['clues'])==4:break
            d=send(g,choice=d['director']['options'][0])
        assert len(d['state']['clues'])==4;before_ending=d['state']
        d=send(g,'Did we break the seal?');assert d['state']==before_ending and 'has not been broken' in d['narration']
        d=send(g,'Can I go home?');assert d['state']==before_ending and 'Nobody has established a safe way back' in d['narration']
        d=send(g,choice=d['director']['options'][0 if end=='a' else 1])
        assert d['state']['ending']['id']==end and d['state']['turn']==before_ending['turn']+1
        assert d['state']['guildAffiliation']==path
        assert ('member badge' if end=='a' else 'future summons') in d['narration'] if path=='member' else ('independent traveler' if end=='a' else 'right to refuse') in d['narration']
        resume(g);d=send(g,'Join the guild');assert 'chapter has ended' in d['narration'] and d['state']['guildAffiliation']==path
        done=d['state']
        d=send(g,choice='Review the gate record');assert d['state']==done
        d=send(g,'Did we break the seal?');assert d['state']==done and ('does not record breaking' if end=='a' else 'broke the seal') in d['narration']
        resume(g);send(g,'Show my stats');d=send(g,'Did we break it?');assert d['state']==done and ('does not record breaking' if end=='a' else 'broke the seal') in d['narration']
        d=send(g,'Did the heroes return home?');assert d['state']==done and ('does not establish' if end=='a' else 'not evidence that the people themselves arrived safely') in d['narration']
        d=send(g,'Can I go home?');assert d['state']==done and ('does not record you going home' if end=='a' else 'No safe route') in d['narration']
        btn('Game menu').click();panel=p.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text('Summoning gate')
        with p.expect_download() as got:btn('Download story journal').click()
        journal=Path(got.value.path()).read_text();assert 'Summoning gate:' in journal and 'Missing heroes:' in journal and 'Return home:' in journal
        g['ctx'].close();print(path+' '+end+': affiliation, badge, journal, reload and distinct gate outcomes passed',flush=True)
