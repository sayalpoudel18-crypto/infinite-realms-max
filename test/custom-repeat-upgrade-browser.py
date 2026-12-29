"""Verify actual .31 custom creation and preset witness progress survive a .69 upgrade."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    custom=browser.new_context(**pw.devices['iPhone 13']);page=custom.new_page()
    preset=browser.new_context(**pw.devices['iPhone 13']);w=preset.new_page()
    assert custom.request.get(base+'/api/health').json()['version']=='0.9.31'
    def button(p,name):return p.get_by_role('button',name=name,exact=True)
    def send(p,line=None):
        field=p.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        if line is None:action=p.locator('.sug .pick').first
        else:field.fill(line);action=button(p,'Send')
        with p.expect_response(lambda r:r.url.endswith('/api/story')) as got:action.click()
        assert got.value.ok
        expect(field).to_have_value('')
        return got.value.json()
    def create():
        button(page,'New game').click()
        page.locator('#create-adventure select[name=genre]').select_option('Fantasy')
        page.get_by_label('Setting',exact=True).fill('The Copper Orchard')
        page.get_by_label('Hero',exact=True).fill('Ren')
        page.get_by_label('Companion (optional)').fill('Iris')
        button(page,'Create adventure').click()
    page.goto(base);create()
    expect(page.get_by_role('textbox',name='Your message')).to_be_enabled()
    oldcustom=send(page)['state']
    original=page.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
    original_key=page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",original)
    assert original.startswith('c-') and original_key
    button(page,'Game menu').click()
    panel=page.locator('[data-panel="notes"]')
    if panel.get_attribute('open') is None:panel.locator('summary').click()
    page.locator('#my-notes').fill('Original .31 journal')
    button(page,'Close').click()
    w.goto(base+'/?play=p7')
    for _ in range(8):
        g=send(w)
        if len(g['state']['clues'])==3:break
    oldpreset=g['state'];assert len(oldpreset['clues'])==3
    print('BEFORE_READY: actual .31 custom and preset witness saves',flush=True)
    for _ in range(90):
        try:
            if custom.request.get(base+'/api/health',timeout=10000).json()['version']==target:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('Target missing')
    page.goto(base)
    create()
    expect(button(page,'Continue existing playthrough')).to_be_visible()
    button(page,'Continue existing playthrough').click()
    expect(page.locator('.sub')).to_contain_text('Turn '+str(oldcustom['turn']))
    assert page.evaluate('()=>history.state.localResumeId')==original
    assert page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",original)==original_key
    g=custom.request.post(base+'/api/campaign',data={'world':original,'key':original_key,'resumeOnly':True,'custom':{'genre':'Fantasy','setting':'The Copper Orchard','hero':'Ren','companion':'Iris','goal':''}}).json()['state']
    for k in ['stats','turn','clues','progression','characterMemory']:assert g.get(k)==oldcustom.get(k),k
    button(page,'Worlds').click();create()
    button(page,'Start separate playthrough').click()
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    other=page.evaluate('()=>history.state.localResumeId')
    assert other!=original
    button(page,'Game menu').click()
    panel=page.locator('[data-panel="notes"]')
    if panel.get_attribute('open') is None:panel.locator('summary').click()
    expect(page.locator('#my-notes')).to_have_value('')
    button(page,'Close').click();button(page,'Worlds').click();button(page,'Your games').click()
    button(page,'Continue The Copper Orchard').click()
    button(page,'Game menu').click()
    panel=page.locator('[data-panel="notes"]')
    if panel.get_attribute('open') is None:panel.locator('summary').click()
    expect(page.locator('#my-notes')).to_have_value('Original .31 journal')
    w.reload()
    expect(w.locator('.sub')).to_contain_text('Turn '+str(oldpreset['turn']))
    r=send(w,'Ask Haru about the festival')
    for k in ['stats','turn','clues','progression','characterMemory']:assert r['state'].get(k)==oldpreset.get(k),k
    w.reload()
    r2=send(w,'What do you mean by that?')
    assert r2['state']==r['state']
    assert 'name isn’t a sack' in r2['narration'],r2['narration']
    print('iPhone WebKit: actual .31 custom continue/new preserves original key/state/journal; preset witness clue and new Haru dialogue survive upgrade/reload.')
