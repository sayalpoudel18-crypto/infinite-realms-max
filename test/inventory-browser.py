"""Read-only item questions, live inventory panel and real v0.9.31 upgrades."""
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
    def panel(g,expected,missing=None,export=False):
        p=g['page'];btn(g,'Game menu').click()
        box=p.locator('[data-panel="inventory"]')
        if box.get_attribute('open') is None:box.locator('summary').click()
        expect(box).to_contain_text(expected)
        if missing:expect(box).not_to_contain_text(missing)
        assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
        if export:
            journal=p.locator('[data-panel="journal"]')
            if journal.get_attribute('open') is None:journal.locator('summary').click()
            with p.expect_download() as got:btn(g,'Download story journal').click()
            content=Path(got.value.path()).read_text()
            assert 'Carried inventory:' in content
            inv=content.split('Carried inventory:',1)[1].split('\n\n',1)[0]
            assert expected in inv
            if missing:assert missing not in inv
        btn(g,'Close').click()
    titles={'h':'Path of the Hollow Star','a':'Afterfall'}
    def start(kind,idx):
        device=dict(pw.devices['iPhone 13'])
        if kind=='h' and not upgrade:device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
        ctx=browser.new_context(**device,accept_downloads=True);p=ctx.new_page()
        g={'ctx':ctx,'page':p,'field':p.get_by_role('textbox',name='Your message')}
        p.goto(base)
        if kind in titles:
            g['title']=titles[kind];g['id']=kind
            # The card title contains its full chapter name, which differs from the short genre.
            card=p.locator('.card').filter(has_text='Afterfall' if kind=='a' else titles[kind])
            expect(card).to_have_count(1)
            play=card.get_by_role('button',name=__import__('re').compile('^Play '))
            if not play.count():play=card.get_by_role('button',name=__import__('re').compile('^Continue '))
            label=play.get_attribute('aria-label') or play.inner_text()
            if label.startswith('Play '):g['title']=label[5:]
            play.click()
        else:
            g['title']='Jade Bag '+str(idx)
            btn(g,'New game').click()
            p.locator('#create-adventure select[name=genre]').select_option(kind)
            p.get_by_label('Setting',exact=True).fill(g['title']);p.get_by_label('Hero',exact=True).fill('Ari')
            p.get_by_label('Companion (optional)').fill('Tess');btn(g,'Create adventure').click()
            expect(g['field']).to_be_enabled()
            g['id']=p.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        expect(g['field']).to_be_enabled()
        g['key']=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",g['id'])
        if upgrade and kind=='h':
            for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Ask Examiner Lin about the evidence','Enter the Sealed Chamber','Inspect the chamber seal']:
                d=send(g,line)
            assert any(i['name']=='Ren’s signed order' for i in d['state']['inventory'])
        else:d=send(g,'Show my stats')
        return g
    kinds=['h','a','Supernatural','Isekai'] if not upgrade else ['h','a','Isekai']
    games=[(start(kind,i),kind) for i,kind in enumerate(kinds)]
    if upgrade:
        print('BEFORE_READY',flush=True)
        for i in range(160):
            try:
                if games[0][0]['ctx'].request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
    for g,kind in games:
        old=g['d']['state'];resume(g)
        d=send(g,'What is in my bag?')
        for k in ['turn','stats','clues','quests','inventory','progression','memory']:assert d['state'].get(k)==old.get(k),k
        assert 'Your inventory' in d['narration']
        if kind=='a':
            assert 'Ration Pack ×2' in d['narration']
            d=send(g,'How many ration packs do I have?');assert 'Ration Pack ×2' in d['narration']
            panel(g,'Ration Pack ×2',export=True)
        elif kind=='h':
            if upgrade:
                d=send(g,'Do I have the signed order?');assert 'Ren’s signed order ×1' in d['narration']
                panel(g,'Ren’s signed order ×1',export=True)
            else:
                panel(g,'Your inventory is empty.')
                d=send(g,'Ask Jae to check the watch roster')
                panel(g,'Copy of Jae’s duty sheet ×1',export=True)
                resume(g);d=send(g,'Do I have Jae’s duty sheet?');assert 'Copy of Jae’s duty sheet ×1' in d['narration']
        elif kind=='Supernatural':
            panel(g,'Traveller’s Kit ×1',missing='Prepared shrine charm')
            for _ in range(4):d=send(g,control=btn(g,d['director']['options'][0]))
            d=send(g,control=btn(g,'Prepare a spare shrine charm'));panel(g,'Prepared shrine charm ×1')
            for _ in range(6):
                if len(d['state']['clues'])==4:break
                d=send(g,control=btn(g,d['director']['options'][0]))
            d=send(g,'Calm the monster with the charm')
            panel(g,'Traveller’s Kit ×1',missing='Prepared shrine charm',export=True)
            d=send(g,'How many prepared shrine charms do I have?');assert 'not carrying' in d['narration']
        else:
            panel(g,'Traveller’s Kit ×1',export=True)
            for _ in range(6):
                if len(d['state']['clues'])>=2:break
                d=send(g,control=btn(g,d['director']['options'][0]))
            d=send(g,control=btn(g,'Join the guild'));panel(g,'Guild member badge ×1')
            d=send(g,control=btn(g,'Leave the guild'));panel(g,'Traveller’s Kit ×1',missing='Guild member badge',export=True)
            resume(g);d=send(g,'How many guild member badges do I have?');assert 'not carrying' in d['narration']
        g['ctx'].close()
        print(kind+': actual inventory, quantities, menu, export and reload passed',flush=True)
