"""Local-only WebKit test of depleted health; seed an isolated test save, never hosted data."""
import os,subprocess
from urllib.parse import urlparse
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
fixture_dir=os.environ['IR_FIXTURE_DIR']
assert urlparse(base).hostname in ('127.0.0.1','localhost') and fixture_dir.startswith('/tmp/')
seed="""
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {vault} from './lib/store.js';
const [dir,world,key]=process.argv.slice(1);
const id=createHash('sha256').update(world+':'+key).digest('hex');
const enc=vault(readFileSync(join(dir,'vault.key'),'utf8'));
const db=new DatabaseSync(join(dir,'campaigns.sqlite'));
const row=db.prepare('SELECT record FROM campaigns WHERE id = ?').get(id);
const session=enc.open(id,row.record),s=session.state;
Object.assign(s.stats,{hp:0,qi:100,energy:40,xp:9});
s.progression={level:3,stage:3,realm:'Body Tempering — Stage 3'};
s.prismOffer=true;
db.prepare('UPDATE campaigns SET record = ? WHERE id = ?').run(enc.seal(id,session),id);
db.close();
"""
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world,skill in [('h-fire','Ember Thread'),('h-dual','Stillwater Veil'),('h-wood','Vital Bloom'),('h','Hollow Draw')]:
        ctx=browser.new_context(**pw.devices['iPhone 13'])
        p=ctx.new_page();p.goto(base+'/?play='+world)
        field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        def send(line=None,control=None):
            expect(field).to_be_enabled()
            if control is None:field.fill(line);control=btn('Send')
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
            assert got.value.ok;expect(field).to_have_value('')
            return got.value.json()
        for line in ['Inspect the pillar','Inspect the prism','Go to Sect Archive','Read folio seven','Go to Testing Plaza']:send(line)
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        subprocess.run(['node','--input-type=module','-e',seed,fixture_dir,world,key],check=True)
        p.reload();expect(field).to_be_enabled()
        api=lambda:ctx.request.post(base+'/api/campaign',data={'world':world,'key':key,'resumeOnly':True}).json()
        before=api()['state'];assert before['stats']['hp']==0
        expect(btn('Rest')).to_be_visible()
        expect(btn('Take the Prism Trial independently')).to_have_count(0)
        r=send('Can I train now?');assert 'HP is 0' in r['narration'] and r['state']==before
        assert send('Cultivate')['state']==before
        assert send('Take the Prism Trial independently')['state']==before
        btn('Game menu').click();panel=p.locator('[data-panel="cultivation"]')
        panel.locator('summary').click()
        expect(panel).to_contain_text('Your HP is 0. Rest to recover HP first.')
        expect(panel.get_by_role('button',name='Rest',exact=True)).to_be_enabled()
        expect(panel.get_by_role('button',name='Spar with the training effigy')).to_be_disabled()
        expect(panel.get_by_role('button',name='Practice footwork')).to_be_disabled()
        expect(panel.get_by_role('button',name='Train to the next stage')).to_have_count(0)
        if world in ('h-fire','h-dual'):expect(panel.get_by_role('button',name='Use '+skill)).to_be_disabled()
        if world=='h-wood':expect(panel.get_by_role('button',name='Use Vital Bloom')).to_be_enabled()
        r=send(control=panel.get_by_role('button',name='Rest',exact=True))
        assert r['state']['stats']['hp']==8 and r['state']['progression']==before['progression']
        assert r['state']['stats']['qi']==before['stats']['qi'] and r['state']['turn']==before['turn']+1
        expect(btn('Take the Prism Trial independently')).to_be_visible()
        p.reload();expect(field).to_be_enabled()
        r=send(control=btn('Take the Prism Trial independently'))
        assert r['state']['progression']['level']==4 and r['state']['stats']['hp']==13
        print(world+': zero HP advice, blocked controls, Rest and original trial passed',flush=True)
        ctx.close()
