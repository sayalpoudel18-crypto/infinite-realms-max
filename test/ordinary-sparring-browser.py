"""Local mobile test save with 2 HP; both training choices expose real risks."""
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
Object.assign(s.stats,{hp:2,energy:4});
if(world==='h-dual')s.trainingShield=true;
db.prepare('UPDATE campaigns SET record = ? WHERE id = ?').run(enc.seal(id,session),id);
db.close();
"""
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for world in ['h','h-fire','h-dual','h-wood']:
        ctx=browser.new_context(**pw.devices['iPhone 13']);p=ctx.new_page();p.goto(base+'/?play='+world)
        field=p.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
        btn=lambda name:p.get_by_role('button',name=name,exact=True)
        key=p.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        subprocess.run(['node','--input-type=module','-e',seed,fixture_dir,world,key],check=True)
        p.reload();expect(field).to_be_enabled()
        identity={'world':world,'key':key,'resumeOnly':True}
        before=ctx.request.post(base+'/api/campaign',data=identity).json()['state']
        def send(line=None,control=None):
            if control is None:field.fill(line);control=btn('Send')
            with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:control.click()
            assert got.value.ok;expect(field).to_have_value('');return got.value.json()
        def menu():
            btn('Game menu').click();panel=p.locator('[data-panel="cultivation"]')
            if panel.get_attribute('open') is None:panel.locator('summary').click()
            return panel
        assert before['stats']['hp']==2
        d=send('Can I spar?');assert d['state']==before and '45% chance' in d['narration']
        panel=menu()
        info=panel.locator('#ordinary-sparring-info')
        expect(info).to_contain_text('45% chance of 2 XP')
        expect(info).to_contain_text('Shield catches a miss' if world=='h-dual' else 'A miss can cost 2 HP')
        expect(panel.locator('#qi-sparring-info')).to_contain_text('65% chance of 3 XP')
        action=panel.get_by_role('button',name='Spar with the training effigy',exact=True)
        expect(action).to_be_enabled();r=send(control=action);s=r['state'];hit=r['check']['total']>=12
        assert s['turn']==before['turn']+1 and s['stats']['energy']==0 and s['stats']['qi']==before['stats']['qi']
        assert s['stats']['xp']==before['stats']['xp']+(2 if hit else 0)
        assert s['stats']['hp']==(2 if hit or world=='h-dual' else 0)
        if not hit and world!='h-dual':assert 'lose 2 HP' in r['narration'] and 'lose 6 HP' not in r['narration']
        p.reload();expect(field).to_be_enabled();panel=menu();expect(panel.get_by_role('button',name='Spar with the training effigy')).to_be_disabled()
        expect(panel.locator('#ordinary-sparring-info')).to_contain_text('4 energy' if s['stats']['hp'] else 'HP is 0')
        btn('Close').click();r=send('Spar normally');assert r['state']==s
        ctx.close();print(world+': exact risk, actual roll, shield, disabled action and reload passed',flush=True)
