"""Mobile read-only resource queries agree with the character sheet after reload/upgrade."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    games=[]
    def btn(g,label):return g['p'].get_by_role('button',name=label,exact=True)
    def send(g,line=None,control=None):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if control is None:f.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        return got.value.json()
    def resume(g):
        p,f=g['p'],g['f'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():
            btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
    for mode in ['cultivation','preset','generated']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'errors':errors,'mode':mode}
        if mode=='generated':
            p.goto(base);btn(g,'New game').click();p.locator('#create-adventure select[name=genre]').select_option('Action')
            g['title']='Silver Hunter';p.get_by_label('Setting',exact=True).fill(g['title'])
            p.get_by_label('Hero',exact=True).fill('Ren');p.get_by_label('Companion (optional)').fill('Tess')
            btn(g,'Create adventure').click();expect(g['f']).to_be_enabled()
            g['id']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        elif mode=='preset':
            g['id']='p6';g['title']='Rank Zero Hunter';p.goto(base+'/?play=p6');expect(g['f']).to_be_enabled()
        else:
            g['id']='h';g['title']='Path of the Hollow Star';p.goto(base);btn(g,'Play Path of the Hollow Star').click();expect(g['f']).to_be_enabled()
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])
        if mode=='cultivation':
            g['old']=send(g,'Cultivate')['state']
        else:
            for _ in range(3):d=send(g,control=p.locator('.sug .pick').first)
            g['old']=d['state'];assert len(d['state']['clues'])==2
        games.append(g)
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g in games:
        resume(g);d=send(g,'Show me my stats');s=d['state'];a=s['stats']
        for field in ['turn','clues','stats','inventory','quests','progression']:assert s[field]==g['old'][field],field
        values={'HP':f"{a['hp']}/{a['hpMax']}",'Energy':f"{a['energy']}/{a['energyMax']}",'Qi':f"{a['qi']}/{a['qiMax']}",'XP':str(a['xp']),'Gold':str(a['gold']),'Reputation':str(a['reputation']),'Level':str(s['progression']['level'])}
        for k,v in values.items():assert k+': '+v in d['narration'],(k,d['narration'])
        if 'hunterRank' in s:
            assert 'Public rank: '+s['hunterRank']['registered'] in d['narration']
            assert 'Verified rank: '+s['hunterRank']['verified'] in d['narration']
        for prompt,k in [('How much gold do I have?','Gold'),('What is my reputation?','Reputation'),('How much Qi do I have?','Qi'),('How many hit points do I have?','HP'),('How much energy is remaining?','Energy'),('What’s my current XP?','XP')]:
            d=send(g,prompt);assert k+': '+values[k] in d['narration'] and 'No action taken' in d['narration'] and d['state']==s
            if k=='Qi':assert ('Cultivation is not available' in d['narration'])==(g['mode']!='cultivation')
        d=send(g,'How much gold do I have?; Rest');assert 'Send the next action separately' in d['narration'] and d['state']==s
        resume(g);btn(g,'Game menu').click()
        panel=g['p'].locator('[data-panel="character"]');panel.locator('summary').click()
        for k,v in values.items():expect(panel.get_by_text(k,exact=True).locator('..').locator('b')).to_have_text(v)
        assert g['p'].evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(g['title']+': resource queries, complete sheet, preserved progress and read-only compound passed',flush=True)
