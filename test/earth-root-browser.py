"""Earth root picker, separate guest and linked save transfer, four real legacy roots."""
import os,time,json
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
expect.set_options(timeout=20000)
with sync_playwright() as pw,pw.webkit.launch() as browser:
    device=dict(pw.devices['iPhone 13'])
    device.update(viewport={'width':320,'height':568},screen={'width':320,'height':568})
    ctx=browser.new_context(**device,accept_downloads=True);page=ctx.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def btn(p,label):return p.get_by_role('button',name=label,exact=True)
    def field(p):return p.get_by_role('textbox',name='Your message')
    def send(p,line=None,control=None):
        f=field(p);expect(f).to_be_enabled()
        if control is None:f.fill(line);control=btn(p,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
        assert got.value.ok,line;expect(f).to_have_value('');expect(f).to_be_enabled()
        return got.value.json()
    def roots(p):
        if p.locator('#root-options').count()==0:btn(p,'Choose a spirit root').click()
    def pick(p,world):
        roots(p);p.locator('[data-root="'+world+'"]').click();expect(field(p)).to_be_enabled()
    def key(p,world):return p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
    def menu(p):
        if p.locator('#game-menu').get_attribute('aria-expanded')=='false':btn(p,'Game menu').click()
    def panel(p,name):
        menu(p);d=p.locator('[data-panel="'+name+'"]')
        if d.get_attribute('open') is None:d.locator('summary').click()
        return d
    page.goto(base)
    old={}
    for world,name in [('h','Ari'),('h-fire','Ash'),('h-dual','Brook'),('h-wood','Cedar')]:
        pick(page,world)
        send(page,'Inspect the pillar')
        d=send(page,'Tell Lin my name is '+name)
        old[world]=(key(page,world),d['state'],name)
        btn(page,'Worlds').click()
    if upgrade:
        print('BEFORE_READY: four independent pre-Earth root saves',flush=True)
        for i in range(160):
            try:
                if ctx.request.get(base+'/api/health?migration='+str(i),timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('upgrade not started')
        page.reload()
    roots(page)
    earth=page.locator('[data-root="h-earth"]')
    expect(earth).to_have_text('Start: Earth · Normal Grade')
    expect(page.locator('#root-tip-h-earth')).to_contain_text('Stonepress Form')
    expect(page.locator('#root-tip-h-earth')).to_contain_text('8 Qi and 3 energy')
    expect(page.locator('#root-tip-h')).not_to_contain_text('Void')
    for world,(oldkey,oldstate,name) in old.items():
        expect(page.locator('[data-root="'+world+'"]')).to_contain_text('Continue:')
        pick(page,world)
        d=send(page,'Ask Lin what my name is')
        assert name in d['narration'] and key(page,world)==oldkey
        for k in ['turn','stats','clues','progression','rootPath','characterMemory']:assert d['state'].get(k)==oldstate.get(k),(world,k)
        btn(page,'Worlds').click();roots(page)
    pick(page,'h-earth');earthkey=key(page,'h-earth')
    assert earthkey not in [x[0] for x in old.values()]
    expect(page.locator('.story-title')).to_contain_text('Path of the Deepstone')
    d=send(page,'What is my spirit toot?');assert d['state']['spiritRoot']['elements']==['Earth'] and 'Normal Grade' in d['narration']
    a=d['state']['stats']
    d=send(page,'Best technique for defense');assert 'Stonepress Form' in d['narration'] and d['state']['stats']==a
    cultiv=panel(page,'cultivation')
    expect(cultiv.get_by_text('Stonepress Form',exact=True)).to_be_visible()
    expect(cultiv.get_by_text('Faultline Lattice',exact=True)).to_be_visible()
    use=btn(page,'Use Stonepress Form')
    d=send(page,control=use);assert d['state']['stats']['qi']==a['qi']-8 and d['state']['stats']['energy']==a['energy']-3 and d['state']['trainingShield']
    menu(page);btn(page,'Close').click()
    for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Tell Lin my name is Terra']:
        d=send(page,line)
    saved=d['state'];page.reload();expect(field(page)).to_be_enabled()
    d=send(page,'Ask Lin what my name is');assert 'Terra' in d['narration'] and d['state']==saved
    panel(page,'share');link=page.locator('#guest-link').input_value()
    assert link.endswith('?play=h-earth') and earthkey not in link
    panel(page,'backup')
    phrase='Deepstone local transfer passphrase'
    page.get_by_label('New transfer passphrase').fill(phrase)
    with page.expect_download(timeout=30000) as got:btn(page,'Download encrypted transfer file').click()
    backup=Path(got.value.path()).read_bytes();assert earthkey.encode() not in backup and phrase.encode() not in backup
    guest=browser.new_context(**pw.devices['iPhone 13']);other=guest.new_page()
    other.goto(link);expect(field(other)).to_be_enabled()
    d=send(other,'Show my stats');assert d['state']['turn']==0 and d['state']['rootPath']=='earth' and key(other,'h-earth')!=earthkey
    guest.close()
    linked=browser.new_context(**pw.devices['iPhone 13']);receiver=linked.new_page();receiver.goto(base)
    btn(receiver,'Open transferred save').click()
    receiver.get_by_label('Encrypted save file').set_input_files({'name':'deepstone.json','mimeType':'application/json','buffer':backup})
    receiver.get_by_label('File passphrase',exact=True).fill(phrase);btn(receiver,'Open playthrough').click()
    expect(field(receiver)).to_be_enabled()
    d=send(receiver,'Ask Lin what my name is');assert 'Terra' in d['narration'] and d['state']==saved
    linked.close()
    btn(page,'Close').click()
    btn(page,'Worlds').click();roots(page);pick(page,'h-fire')
    oldfire=send(page,'Show my stats')['state']
    d=send(page,'Reset the game and give me an Earth spirit root')
    assert d['launch']=='earth' and d['state']==oldfire
    btn(page,'Start a separate Earth-root run').click();expect(page.locator('.sub')).to_contain_text('Turn 0')
    d=send(page,'What grade is my spirit root?');assert d['state']['rootPath']=='earth' and d['state']['turn']==0
    btn(page,'Worlds').click();roots(page);pick(page,'h-earth')
    assert key(page,'h-earth')==earthkey
    d=send(page,'Ask Lin what my name is');assert d['state']==saved and 'Terra' in d['narration']
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
    assert not errors,errors
    print('Deepstone iPhone WebKit: four preserved roots, Earth picker, real shield, isolated guest, encrypted transfer and separate reset passed.',flush=True)
