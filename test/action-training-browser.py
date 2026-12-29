"""Generated hunter rank, practice choices and saved records on iPhone WebKit."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,n):return g['page'].get_by_role('button',name=n,exact=True)
    def send(g,line=None,control=None):
        p=g['page'];f=g['field'];expect(f).to_be_enabled()
        if control is None:f.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as reply:control.click()
        assert reply.value.ok,line
        expect(f).to_have_value('')
        d=reply.value.json();g['d']=d;return d
    def resume(g):
        p=g['page'];f=g['field'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
    def start(i,complete=False,end="a"):
        title='Ash Tower Guild '+str(i)
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True);p=ctx.new_page()
        g={'ctx':ctx,'page':p,'title':title,'field':p.get_by_role('textbox',name='Your message')}
        p.goto(base);btn(g,'New game').click();p.locator('#create-adventure select[name=genre]').select_option('Action')
        p.get_by_label('Setting',exact=True).fill(title);p.get_by_label('Hero',exact=True).fill('Arin')
        p.get_by_label('Companion (optional)').fill('Rex');btn(g,'Create adventure').click();expect(g['field']).to_be_enabled()
        g['id']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])
        if not upgrade:
            d=send(g,'What is my true rank?')
            assert d['state']['hunterRank']['registered']=='Rank 1' and d['state']['hunterRank']['verified']=='Not yet verified'
            assert d['state']['turn']==0
        for _ in range(3):d=send(g,control=p.locator('.sug .pick').first)
        assert len(d['state']['clues'])==2
        if complete:
            for _ in range(12):
                if d['state'].get('ending'):break
                index=1 if end=='b' and len(d['state']['clues'])==4 else 0
                d=send(g,control=p.locator('.sug .pick').nth(index))
            assert d['state'].get('ending') and d['state']['ending']['id']==end
        return g
    cases=[('control','a'),('endurance','b'),('both','a')]
    if upgrade:cases=[('control','b'),('both','a'),('completed','a'),('completed','b')]
    games=[(start(i,path=='completed',end),path,end) for i,(path,end) in enumerate(cases)]
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,path,end in games:
        before=g['d']['state'];p=g['page'];resume(g)
        d=send(g,'What is my true rank?')
        for k in ['turn','stats','clues','quests','inventory','progression','memory']:assert d['state'].get(k)==before.get(k),k
        if path=='completed':
            assert d['state']['ending']==before['ending'] and d['state']['hunterRank']['registered']=='Rank 3'
            assert 'actionTraining' not in d['state'] and 'actionScoreCopy' not in d['state']
            assert 'No duplicate' in d['director']['hunterCase']['copy']
            finished=d['state']
            q=send(g,'Did I win the duel?');assert q['state']==finished and ('fought the short public duel' if end=='a' else 'No duel took place') in q['narration']
            q=send(g,'Did the council take the key?');assert q['state']==finished and ('no recorded council ruling' if end=='a' else 'stripped the person responsible') in q['narration']
            q=send(g,'Can I climb the tower?');assert q['state']==finished and 'no tower floor was entered or cleared' in q['narration']
            g['ctx'].close();print('Completed old '+end+' save preserved; case record passed',flush=True);continue
        assert d['state']['hunterRank']['verified']=='Above Rank 1; exact rank unverified'
        expect(btn(g,'Practice control')).to_be_visible();expect(btn(g,'Practice endurance')).to_be_visible()
        d=send(g,'Ask Rex about training');assert 'Rex says' in d['narration']
        resume(g);d=send(g,'Why?');assert 'does not make the guild’s altered record true' in d['narration']
        for kind in (['control','endurance'] if path=='both' else [path]):
            old=d['state'];d=send(g,control=btn(g,'Practice '+kind))
            assert d['state']['actionTraining'][kind] is True and d['state']['stats']['xp']==old['stats']['xp']+1
            assert d['state']['stats']['energy']==old['stats']['energy']-3 and d['state']['stats']['hp']==old['stats']['hp']
            assert d['state']['turn']==old['turn']+1 and d['state']['hunterRank']==old['hunterRank']
            resume(g);d=send(g,'Practice '+kind);assert 'already completed' in d['narration']
            assert d['state']['turn']==old['turn']+1
        btn(g,'Game menu').click();character=p.locator('[data-panel="character"]')
        if character.get_attribute('open') is None:character.locator('summary').click()
        expect(character).to_contain_text('Rank 1');expect(character).to_contain_text('exact rank unverified')
        expect(character).to_contain_text('Control drill completed' if path!='endurance' else 'Endurance drill completed')
        journal=p.locator('[data-panel="journal"]')
        if journal.get_attribute('open') is None:journal.locator('summary').click()
        expect(journal).to_contain_text('Training record')
        with p.expect_download() as got:btn(g,'Download story journal').click()
        content=Path(got.value.path()).read_text()
        assert 'Public rank: Rank 1 · Verified rank: Above Rank 1; exact rank unverified' in content
        if path!='endurance':assert 'Control drill completed' in content
        if path!='control':assert 'Endurance drill completed' in content
        btn(g,'Close').click()
        for _ in range(8):
            if len(d['state']['clues'])==4:break
            d=send(g,control=btn(g,d['director']['options'][0]))
        assert d['state']['hunterRank']['registered']=='Rank 1' and d['state']['hunterRank']['verified']=='Rank 3'
        saved=d['state'];d=send(g,'Can I climb the tower?')
        assert d['state']==saved and 'public board still shows Rank 1' in d['narration']
        d=send(g,'Did I win the duel?');assert d['state']==saved and 'No final duel has taken place' in d['narration']
        assert d['state']['location']=='Vault'
        copy='public' if path!='endurance' else 'private'
        command='Prepare a public score copy' if copy=='public' else 'Seal a private score copy'
        d=send(g,'Should I '+command.lower()+'?');assert d['state']==saved
        d=send(g,control=btn(g,command));assert d['state']['actionScoreCopy']==copy
        assert d['state']['turn']==saved['turn']+1 and d['state']['stats']==saved['stats']
        assert d['state']['clues']==saved['clues'] and d['state']['hunterRank']==saved['hunterRank']
        resume(g);copied=d['state'];d=send(g,command)
        assert d['state']==copied and 'already prepared' in d['narration']
        if end=='a':d=send(g,'Go to Training Floor')
        d=send(g,control=btn(g,d['director']['options'][0 if end=='a' else 1]))
        assert d['state']['ending']['id']==end and d['state']['hunterRank']['registered']=='Rank 3'
        if path!='endurance':assert 'control drill' in d['narration']
        if path!='control':assert 'endurance drill' in d['narration']
        resume(g);d=send(g,'Practice control');assert 'chapter has ended' in d['narration']
        done=d['state']
        d=send(g,control=btn(g,'Review the hunter case'));assert d['state']==done
        d=send(g,'Did I win the duel?');assert d['state']==done and ('fought the short public duel' if end=='a' else 'No duel took place') in d['narration']
        d=send(g,'Did the council take the key?');assert d['state']==done and ('no recorded council ruling' if end=='a' else 'stripped the person responsible') in d['narration']
        resume(g);send(g,'Show my stats');d=send(g,'Did they take it?');assert d['state']==done and ('no recorded council ruling' if end=='a' else 'stripped the person responsible') in d['narration']
        d=send(g,'Can I climb the tower?');assert d['state']==done and 'no tower floor was entered or cleared' in d['narration']
        btn(g,'Game menu').click();journal=p.locator('[data-panel="journal"]')
        if journal.get_attribute('open') is None:journal.locator('summary').click()
        expect(journal).to_contain_text('Hunter case record')
        with p.expect_download() as got:btn(g,'Download story journal').click()
        content=Path(got.value.path()).read_text();assert 'Duel:' in content and 'Council:' in content and 'Tower progress:' in content and 'Score copy:' in content
        assert ('sealed score copy stays' if copy=='private' else 'public score copy was') in content
        g['ctx'].close();print(path+' '+end+': rank, practice, reload, journal and case ending passed',flush=True)
