"""Real adventure recovery, typed questions, deliberate tap, older mobile saves."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,label):return g['p'].get_by_role('button',name=label,exact=True)
    def send(g,line=None,control=None):
        p,f=g['p'],g['f'];expect(f).to_be_enabled()
        if control is None:f.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as reply:control.click()
        assert reply.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        g['d']=reply.value.json();return g['d']
    def resume(g):
        p,f=g['p'],g['f'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():
            btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
    def start(custom):
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        g={'ctx':ctx,'p':p,'f':p.get_by_role('textbox',name='Your message'),'errors':errors}
        if custom:
            p.goto(base);btn(g,'New game').click();p.locator('#create-adventure select[name=genre]').select_option('Action')
            g['title']='Ash Tower Recovery';p.get_by_label('Setting',exact=True).fill(g['title'])
            p.get_by_label('Hero',exact=True).fill('Arin');p.get_by_label('Companion (optional)').fill('Tess')
            btn(g,'Create adventure').click();expect(g['f']).to_be_enabled()
            g['id']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        else:
            g['title']='Rank Zero Hunter';g['id']='p6';p.goto(base+'/?play=p6');expect(g['f']).to_be_enabled()
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])
        for _ in range(3):d=send(g,control=p.locator('.sug .pick').first)
        assert len(d['state']['clues'])==2 and d['state']['stats']['energy']==100
        return g
    games=[(start(custom),custom) for custom in [False,True]]
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,custom in games:
        previous=g['d']['state'];resume(g)
        d=send(g,'Rest');assert 'already full' in d['narration'] and not d['resolved']
        for k in ['turn','stats','clues','inventory','quests','memory']:assert d['state'][k]==previous[k],k
        assert 'Rest' not in d['director']['options']
        d=send(g,control=btn(g,'Practice control' if custom else 'Record a witnessed retest'))
        if custom:d=send(g,control=btn(g,'Practice endurance'))
        state=d['state'];missing=100-state['stats']['energy'];assert missing==(6 if custom else 3)
        expect(btn(g,'Rest')).to_be_visible()
        for line in ['How much energy does rest restore?','Rest?','Can I rest?']:
            d=send(g,line);assert f'recover {missing} energy and 0 HP' in d['narration']
            assert d['state']==state and not d['resolved']
        for line in ['Rest for 2 turns','Rest; Practice endurance','Rest until full energy']:
            d=send(g,line);assert d['state']==state and not d['resolved']
        resume(g);d=send(g,control=btn(g,'Rest'));assert d['resolved']
        assert d['state']['turn']==state['turn']+1 and d['state']['stats']['energy']==100
        for k in ['clues','inventory','quests','hunterRank','actionTraining','dexRetest','relationships']:
            assert d['state'].get(k)==state.get(k),k
        resume(g);after=d['state'];d=send(g,'Rest');assert d['state']==after and not d['resolved']
        assert 'Rest' not in d['director']['options']
        while len(d['state']['clues'])<4:d=send(g,control=btn(g,d['director']['options'][0]))
        d=send(g,control=btn(g,d['director']['options'][1]));assert d['state']['ending']['id']=='b'
        ended=d['state'];d=send(g,'Rest');assert d['state']==ended and not d['resolved']
        assert not g['errors'],g['errors'];g['ctx'].close()
        print(('generated hunter' if custom else 'Iron Gate preset')+': recovery, rank, reload and ending passed',flush=True)
