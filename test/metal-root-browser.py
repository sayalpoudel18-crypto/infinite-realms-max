"""Metal root picker, separate guest and linked save transfer, legacy roots."""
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
    for world,name in [('h','Ari'),('h-fire','Ash'),('h-dual','Brook'),('h-wood','Cedar')]+([] if upgrade else [('h-earth','Terra')]):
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
    metal=page.locator('[data-root="h-metal"]')
    expect(metal).to_have_text('Start: Metal · Normal Grade')
    expect(page.locator('#root-tip-h-metal')).to_contain_text('Silver Thread')
    expect(page.locator('#root-tip-h-metal')).to_contain_text('10 Qi and 3 energy')
    expect(page.locator('#root-tip-h')).not_to_contain_text('Void')
    for world,(oldkey,oldstate,name) in old.items():
        expect(page.locator('[data-root="'+world+'"]')).to_contain_text('Continue:')
        pick(page,world)
        d=send(page,'Ask Lin what my name is')
        assert name in d['narration'] and key(page,world)==oldkey
        for k in ['turn','stats','clues','progression','rootPath','characterMemory']:assert d['state'].get(k)==oldstate.get(k),(world,k)
        btn(page,'Worlds').click();roots(page)
    pick(page,'h-metal');metalkey=key(page,'h-metal')
    assert metalkey not in [x[0] for x in old.values()]
    expect(page.locator('.story-title')).to_contain_text('Path of the Silver Chime')
    d=send(page,'What is my spirit toot?');assert d['state']['spiritRoot']['elements']==['Metal'] and 'Normal Grade' in d['narration']
    a=d['state']['stats']
    d=send(page,'Best technique for XP');assert 'Silver Thread' in d['narration'] and d['state']['stats']==a
    cultiv=panel(page,'cultivation')
    expect(cultiv.get_by_text('Silver Thread',exact=True)).to_be_visible()
    expect(cultiv.get_by_text('True Tone Lattice',exact=True)).to_be_visible()
    use=btn(page,'Use Silver Thread')
    d=send(page,control=use);assert d['state']['stats']['qi']==a['qi']-10 and d['state']['stats']['energy']==a['energy']-3 and d['state']['trainingFocus']
    menu(page);btn(page,'Close').click()
    expect(field(page)).to_be_enabled()
    d=send(page,'Spar');assert d['check']['dc']==9 and not d['state'].get('trainingFocus')
    d=send(page,'Use Silver Thread');assert d['state']['trainingFocus']

    for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Tell Lin my name is Argent']:
        d=send(page,line)
    saved=d['state'];page.reload();expect(field(page)).to_be_enabled()
    d=send(page,'Ask Lin what my name is');assert 'Argent' in d['narration'] and d['state']==saved
    panel(page,'share');link=page.locator('#guest-link').input_value()
    assert link.endswith('?play=h-metal') and metalkey not in link
    panel(page,'backup')
    phrase='Silver Chime local transfer passphrase'
    page.get_by_label('New transfer passphrase').fill(phrase)
    with page.expect_download(timeout=30000) as got:btn(page,'Download encrypted transfer file').click()
    backup=Path(got.value.path()).read_bytes();assert metalkey.encode() not in backup and phrase.encode() not in backup
    guest=browser.new_context(**pw.devices['iPhone 13']);other=guest.new_page()
    other.goto(link);expect(field(other)).to_be_enabled()
    d=send(other,'Show my stats');assert d['state']['turn']==0 and d['state']['rootPath']=='metal' and key(other,'h-metal')!=metalkey
    guest.close()
    linked=browser.new_context(**pw.devices['iPhone 13']);receiver=linked.new_page();receiver.goto(base)
    btn(receiver,'Open transferred save').click()
    receiver.get_by_label('Encrypted save file').set_input_files({'name':'silver-chime.json','mimeType':'application/json','buffer':backup})
    receiver.get_by_label('File passphrase',exact=True).fill(phrase);btn(receiver,'Open playthrough').click()
    expect(field(receiver)).to_be_enabled()
    d=send(receiver,'Ask Lin what my name is');assert 'Argent' in d['narration'] and d['state']==saved
    linked.close()
    btn(page,'Close').click()
    btn(page,'Worlds').click();roots(page);pick(page,'h-fire')
    oldfire=send(page,'Show my stats')['state']
    d=send(page,'Reset the game and give me a Metal spirit root')
    assert d['launch']=='metal' and d['state']==oldfire
    btn(page,'Start a separate Metal-root run').click();expect(page.locator('.sub')).to_contain_text('Turn 0')
    d=send(page,'What grade is my spirit root?');assert d['state']['rootPath']=='metal' and d['state']['turn']==0
    btn(page,'Worlds').click();roots(page);pick(page,'h-metal')
    assert key(page,'h-metal')==metalkey
    d=send(page,'Ask Lin what my name is');assert d['state']==saved and 'Argent' in d['narration']
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
    assert not errors,errors
    print('Silver Chime iPhone WebKit: preserved older roots, Metal picker, actual focus, isolated guest, encrypted transfer and separate reset passed.',flush=True)
