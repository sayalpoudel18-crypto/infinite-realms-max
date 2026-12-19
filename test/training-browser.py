"""iPhone guest verifies a multi-turn training session and the trial boundary."""
import os
import time
from urllib.parse import unquote, urlsplit
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.getenv('VERIFY_UPGRADE')=='1'
proxy=urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if base.startswith('https:') else None
options={}
if proxy and proxy.hostname:
    options['proxy']={'server':f'{proxy.scheme}://{proxy.hostname}:{proxy.port}'}
    if proxy.username:
        options['proxy'].update(username=unquote(proxy.username),password=unquote(proxy.password or ''))
expect.set_options(timeout=30000)

with sync_playwright() as pw:
    browser=pw.webkit.launch(**options)
    ctx=browser.new_context(ignore_https_errors=base.startswith('https:'),**pw.devices['iPhone 13'])
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(base+'/?play=h-fire')
    field=page.get_by_role('textbox',name='Your message')
    gm=page.locator('.gm').last
    panel=page.locator('[data-panel="cultivation"]')
    actions=page.locator('.sug')

    def send(text=None,button=None):
        expect(field).to_be_enabled()
        if button is None:
            field.fill(text)
            button=page.get_by_role('button',name='Send',exact=True)
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST',timeout=35000) as got:
            button.click()
        assert got.value.ok, (text,got.value.status)
        expect(field).to_be_enabled()
        expect(field).to_have_value('')
        return got.value.json()

    if upgrade:
        current=send('Cultivate')
        assert current['state']['turn']==1
        print('BEFORE_READY: saved one training turn in v0.9.29',flush=True)
        for _ in range(100):
            try:
                health=ctx.request.get(base+'/api/health',timeout=8000)
                if health.ok and health.json()['version']=='0.9.30': break
            except Exception: pass
            time.sleep(3)
        else: raise AssertionError('New version not served')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 1')

    if not upgrade:
        fresh=send('Should I rest?')
        assert 'already full' in fresh['narration'] and fresh['state']['turn']==0
        single=send('Do I have enough energy to train?')
        assert 'one cultivation turn costs 4 energy' in single['narration']
        assert single['state']==fresh['state']
        budget=send('Can I reach the next stage without resting?')
        assert '12 energy' in budget['narration'] and '3 cultivation turns' in budget['narration']
        assert budget['state']==fresh['state']
        estimate=send('How many times do I have to cultivate?')
        assert '3 cultivation turns left' in estimate['narration'] and estimate['state']['turn']==0
        realm=send('Ask Lin how much energy do I need to reach the next realm?')
        assert all(part in realm['narration'] for part in ('23 cultivation turns', 'Qi Condensation', '96 energy', 'Prism Trial'))
        assert realm['state']==estimate['state']
        skill=send('What does Ember Thread do?')
        assert '12 Qi, 2 energy' in skill['narration'] and 'Ready now' in skill['narration']
        assert skill['state']==estimate['state']
        blocked=send('Can I use Steam Spiral?')
        assert 'requires Fire and Water' in blocked['narration'] and blocked['state']==estimate['state']
        comparison=send('What’s the difference between Ember Thread and Steam Spiral?')
        assert '12 Qi, 2 energy' in comparison['narration'] and 'Steam Spiral requires Fire and Water' in comparison['narration']
        assert 'Still Breath' not in comparison['narration'] and comparison['state']==estimate['state']
        plan=send('Use Ember Thread after I rest')
        assert 'No action taken' in plan['narration'] and plan['state']['turn']==0
        assert not plan['state'].get('techniqueMastery')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 0')

    page.get_by_role('button',name='Game menu',exact=True).click()
    panel.locator('summary').click()
    data=send(button=panel.get_by_role('button',name='Train to the next stage',exact=True))
    assert data['state']['turn']==3 and data['state']['progression']['level']==2
    expect(gm).to_contain_text('Body Tempering')
    expect(gm).to_contain_text('spend 8 energy' if upgrade else 'spend 12 energy')
    send('Train to the next stage')
    send('Inspect the pillar')
    send('Inspect the prism')
    ready=send('Train to the next stage')
    assert ready['state']['progression']['level']==3 and ready['state']['stats']['qi']==100
    assert ready['state']['stats']['energy']==8 and ready['state']['turn']==25
    if not upgrade:
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 25')
        rest=send('Will resting restore my Qi?')
        assert 'recover 24 energy and 0 HP' in rest['narration'] and 'does not restore Qi' in rest['narration']
        assert rest['state']==ready['state']
        report=send('How much more training do I need?')
        assert 'No more cultivation needed' in report['narration'] and report['state']==ready['state']
        trial_budget=send('Can I reach the next stage without resting?')
        assert '4 for the Prism Trial' in trial_budget['narration'] and '8 energy now' in trial_budget['narration']
        assert trial_budget['state']==ready['state']
    expect(actions.get_by_role('button',name='Break through',exact=True)).to_be_visible()
    send(button=actions.get_by_role('button',name='Break through',exact=True))
    expect(actions.get_by_role('button',name='Take the Prism Trial with Lin',exact=True)).to_be_visible()
    if not upgrade:
        result=send(button=actions.get_by_role('button',name='Take the Prism Trial with Lin',exact=True))
        assert result['state']['progression']['level']==4 and result['state']['stats']['energy']==4
    assert not errors,errors
    print('iPhone WebKit: training session preserves costs and stops at the explicit trial',flush=True)
    ctx.close()
    browser.close()
