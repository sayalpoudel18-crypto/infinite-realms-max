"""Practical root advice must use the original save, not reset an older campaign."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ['BASE_URL'].rstrip('/')
target=os.environ['TARGET_VERSION']
with sync_playwright() as pw,pw.webkit.launch() as browser:
    def send(p,line):
        f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled();f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:
            p.get_by_role('button',name='Send',exact=True).click()
        assert got.value.ok;expect(f).to_have_value('')
        return got.value.json()
    old=[]
    for world,label,technique in [('h-fire','Fire · High Grade','Ember Thread'),('h-dual','Fire and Water · Normal Grade','Stillwater Veil'),
                                  ('h-wood','Wood · Normal Grade','Vital Bloom'),('h','Void · Ancient Grade','Hollow Draw')]:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page()
        assert ctx.request.get(base+'/api/health').json()['version']=='0.9.31'
        p.goto(base+'/?play='+world);expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza','Tell Lin my name is Aster']:
            d=send(p,line)
        before=d['state'];assert len(before['clues'])==3
        old.append((ctx,p,world,key,label,technique,before))
    print('BEFORE_READY: four actual .31 root saves with evidence and name memory',flush=True)
    for _ in range(120):
        try:
            if old[0][0].request.get(base+'/api/health',timeout=2000).json()['version']==target:break
        except Exception:pass
        time.sleep(1)
    else:raise AssertionError('Upgrade not available')
    for ctx,p,world,key,label,technique,before in old:
        p.reload();expect(p.get_by_role('textbox',name='Your message')).to_be_enabled()
        assert key==p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        d=send(p,'What can I do with my root?')
        assert label in d['narration'] and technique in d['narration'] and 'No action taken' in d['narration']
        for prop in ['turn','stats','progression','location','clues','memory','inventory','characterMemory']:
            assert d['state'].get(prop)==before.get(prop),(world,prop)
        d=send(p,'Ask Lin what my name is');assert 'Aster' in d['narration']
        expect(p.locator('#actions-label')).to_contain_text('Suggested actions')
        ctx.close();print(world+': same old save, correct root guide, memory and no additional turn',flush=True)
