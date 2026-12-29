"""Generated shop stock choice and real .31 save migration in iPhone WebKit."""
import os,time
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
recover='Recover the marked stock'
hold='Ask the market steward to hold the stock'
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
    def journal(g,expected):
        p=g['page'];btn(g,'Game menu').click()
        panel=p.locator('[data-panel="journal"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        expect(panel).to_contain_text(expected)
        with p.expect_download() as got:btn(g,'Download story journal').click()
        content=Path(got.value.path()).read_text()
        assert 'Shop stock: '+expected in content
        btn(g,'Close').click()
    def start(i,complete=False,end='a'):
        title='Willow Lantern '+str(i)
        ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True);p=ctx.new_page()
        g={'ctx':ctx,'page':p,'title':title,'field':p.get_by_role('textbox',name='Your message')}
        p.goto(base);btn(g,'New game').click();p.locator('#create-adventure select[name=genre]').select_option('Slice of Life')
        p.get_by_label('Setting',exact=True).fill(title);p.get_by_label('Hero',exact=True).fill('Ari')
        p.get_by_label('Companion (optional)').fill('Tess');btn(g,'Create adventure').click();expect(g['field']).to_be_enabled()
        g['id']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])
        if not upgrade:
            d=send(g,'Do I have the stolen stock?')
            assert 'No recovered shop stock' in d['narration'] and d['state']['turn']==0
            assert 'market steward' not in d['narration']
            d=send(g,'Check the ingredients');assert len(d['state']['clues'])==1
        for _ in range(10):
            if not upgrade and len(d['state']['clues'])==3 and d['state']['location']=='Storeroom':
                d=send(g,'Check the stock')
            else:d=send(g,control=p.locator('.sug .pick').first)
            if len(d['state']['clues'])==4:break
        assert len(d['state']['clues'])==4
        if complete:
            d=send(g,control=p.locator('.sug .pick').nth(0 if end=='a' else 1))
            assert d['state'].get('ending') and d['state']['ending']['id']==end
        return g
    cases=[('recovered','a'),('recovered','b'),('held','a'),('held','b'),('none','a'),('none','b')]
    if upgrade:cases=[('recovered','b'),('held','a'),('completed','a'),('completed','b')]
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
        d=send(g,'Show my shop stock')
        for k in ['turn','stats','clues','quests','inventory','progression','memory']:assert d['state'].get(k)==before.get(k),k
        if path=='completed':
            assert d['state']['ending']==before['ending'] and 'shopStockReturned' not in d['state'] and 'shopTasting' not in d['state']
            assert 'no separate stock record' in d['narration']
            g['ctx'].close();print('Completed .31 save retained without new stock record',flush=True);continue
        assert 'located, not recovered' in d['narration']
        expect(btn(g,recover)).to_be_visible();expect(btn(g,hold)).to_be_visible()
        d=send(g,'Ask your companion about the stock');assert 'Tess says' in d['narration']
        resume(g);d=send(g,'Why?');assert 'not a second batch' in d['narration']
        if path!='none':
            old=d['state'];d=send(g,control=btn(g,recover if path=='recovered' else hold))
            assert d['state']['shopStockPlan']==path and d['state']['turn']==old['turn']+1
            assert d['state']['stats']==old['stats'] and d['state']['clues']==old['clues']
            item='Recovered shop stock' if path=='recovered' else 'Market custody receipt'
            assert sum(i['qty'] for i in d['state']['inventory'] if i['name']==item)==1
            resume(g);d=send(g,hold if path=='recovered' else recover);assert 'already arranged' in d['narration']
            assert d['state']['turn']==old['turn']+1
            journal(g,'One marked batch recovered.' if path=='recovered' else 'Marked batch held by the market steward; custody receipt recorded.')
        if path!='none':
            kind='budget' if path=='held' else 'signature'
            command='Cook a budget tasting dish' if kind=='budget' else 'Practice the signature dish'
            d=send(g,control=btn(g,'Go to Shop Kitchen'))
            expect(btn(g,command)).to_contain_text('3 in-game gold, 2 energy' if kind=='budget' else '6 in-game gold, 4 energy')
            old=d['state'];d=send(g,'Should I '+command.lower()+'?');assert d['state']==old
            d=send(g,control=btn(g,command))
            assert d['state']['shopTasting']['id']==kind and d['state']['turn']==old['turn']+1
            assert d['state']['stats']['gold']==old['stats']['gold']-(3 if kind=='budget' else 6)
            assert d['state']['stats']['energy']==old['stats']['energy']-(2 if kind=='budget' else 4)
            assert d['state']['stats']['xp']==old['stats']['xp']+(1 if kind=='budget' else 2)
            assert d['state']['inventory']==old['inventory'] and d['state']['clues']==old['clues']
            resume(g);copied=d['state'];d=send(g,command)
            assert d['state']==copied and 'already completed' in d['narration']
        before=d['state']
        d=send(g,control=btn(g,d['director']['options'][0 if end=='a' else 1]))
        assert d['state']['ending']['id']==end and d['state']['turn']==before['turn']+1
        assert d['state']['location']=='Morning Market' and d['state']['shopStockReturned']
        assert d['state']['clues']==before['clues'] and not any(i['name']=='Recovered shop stock' for i in d['state']['inventory'])
        assert sum(i['qty'] for i in d['state']['inventory'] if i['name']=='Market custody receipt')==(1 if path=='held' else 0)
        resume(g);d=send(g,'Show my shop stock');assert 'chapter has ended' in d['narration']
        journal(g,'Marked stock returned to the shop kitchen.')
        if path!='none':
            btn(g,'Game menu').click();panel=p.locator('[data-panel="journal"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            expect(panel).to_contain_text('Tasting round')
            with p.expect_download() as got:btn(g,'Download story journal').click()
            assert 'Tasting round:' in Path(got.value.path()).read_text()
            btn(g,'Close').click()
        g['ctx'].close();print(path+' '+end+': custody, inventory, reload, journal and ending passed',flush=True)
