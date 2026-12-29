"""A guild contact and a traveling companion are distinct speakers on iPhone WebKit."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
ask='Ask the guild contact about membership'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def btn(g,n):return g['page'].get_by_role('button',name=n,exact=True)
    def send(g,line=None,control=None):
        p=g['page'];field=g['field'];expect(field).to_be_enabled()
        if control is None:field.fill(line);control=btn(g,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as reply:control.click()
        assert reply.value.ok,line
        expect(field).to_have_value('')
        d=reply.value.json()
        g['d']=d
        return d
    def resume(g):
        p=g['page'];f=g['field'];p.reload()
        expect(f.or_(btn(g,'Your games')).first).to_be_visible()
        if not f.is_visible():btn(g,'Your games').click();btn(g,'Continue '+g['title']).click()
        expect(f).to_be_enabled()
        assert p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])==g['key']
    def start(i):
        title='Contact Library '+str(i)
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page()
        g={'ctx':ctx,'page':p,'title':title,'field':p.get_by_role('textbox',name='Your message')}
        p.goto(base);btn(g,'New game').click();p.locator('#create-adventure select[name=genre]').select_option('Isekai')
        p.get_by_label('Setting',exact=True).fill(title);p.get_by_label('Hero',exact=True).fill('Arin')
        p.get_by_label('Companion (optional)').fill('Tess');btn(g,'Create adventure').click();expect(g['field']).to_be_enabled()
        g['id']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])
        if not upgrade:
            d=send(g,ask);assert 'at the Guild Hall' in d['narration'] and d['state']['turn']==0
        for _ in range(3):d=send(g,control=p.locator('.sug .pick').first)
        assert len(d['state']['clues'])==2
        return g
    games=[start(i) for i in [0,1,4]]
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for i,g in enumerate(games):
        before=g['d']['state']
        resume(g)
        expect(btn(g,ask)).to_be_visible()
        d=send(g,control=btn(g,ask))
        assert 'unanswered notices' in d['narration']
        contact=d['state']['conversation']['person'];assert contact!='Tess'
        assert d['state']['conversation']['topic']=='isekai-guild-contact'
        for key in ['turn','stats','clues','quests','inventory','memory','characterMemory']:assert d['state'].get(key)==before.get(key),key
        assert 'guildAffiliation' not in d['state']
        resume(g)
        d=send(g,'Why?');assert contact in d['narration'] and 'not a promise of safety' in d['narration']
        d=send(g,'Ask the guild clerk about the guild');assert contact in d['narration'] and d['state']['turn']==before['turn']
        d=send(g,'Ask your companion about joining the guild');assert 'Tess says' in d['narration']
        d=send(g,'Why?');assert 'Every missing hero' in d['narration']
        send(g,'Tell the guild contact my goal is to find my sister')
        send(g,'Tell Tess my goal is to master fire')
        resume(g)
        d=send(g,'Ask the guild contact what my goal is')
        assert 'find my sister' in d['narration'] and 'master fire' not in d['narration']
        d=send(g,'Ask Tess what my goal is')
        assert 'master fire' in d['narration'] and 'find my sister' not in d['narration']
        d=send(g,'Join the guild' if i%2==0 else 'Stay independent')
        path='member' if i%2==0 else 'independent'
        assert d['state']['guildAffiliation']==path
        d=send(g,control=btn(g,ask));assert ('one member badge' if i%2==0 else 'independent adventurer') in d['narration']
        d=send(g,control=btn(g,d['director']['options'][0]))
        assert len(d['state']['clues'])==3
        d=send(g,control=btn(g,d['director']['options'][0]));assert d['state']['location']=='Sealed Gate'
        d=send(g,ask);assert 'at the Guild Hall' in d['narration']
        d=send(g,control=btn(g,d['director']['options'][0]));assert len(d['state']['clues'])==4
        d=send(g,control=btn(g,d['director']['options'][i%2]))
        assert d['state']['ending']['id']==('a' if i%2==0 else 'b') and d['state']['guildAffiliation']==path
        d=send(g,ask);assert 'chapter has ended' in d['narration']
        g['ctx'].close();print(contact+': dialogue focus, memory, '+path+', ending and location verified',flush=True)
