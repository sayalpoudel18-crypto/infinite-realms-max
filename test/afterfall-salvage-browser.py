"""Actual risk preview and outcome in the phone UI, case-independent."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3140').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True);p=ctx.new_page();p.goto(base+'/?play=a')
    f=p.get_by_role('textbox',name='Your message');expect(f).to_be_enabled()
    def send(line,tap=False):
        expect(f).to_be_enabled()
        if not tap:f.fill(line)
        with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:p.get_by_role('button',name=line if tap else 'Send',exact=True).click()
        assert response.value.ok;expect(f).to_have_value('');expect(f).to_be_enabled()
        return response.value.json()
    for line in ['Listen to the recording of the voice','Go to Sealed Gate','Examine the mud at the gate']:d=send(line)
    before=d['state']
    d=send('Review gate salvage',True);assert '55%' in d['narration'] and d['state']==before
    d=send('Could I retrieve the gate-side ration?');assert d['state']==before and not d['resolved']
    d=send('Retrieve the gate-side ration',True);record=d['state']['afterfallSalvage']
    assert record['outcome'] in ('success','failure')
    assert d['state']['stats']['energy']==before['stats']['energy']-5
    assert d['state']['turn']==before['turn']+1 and d['state']['clues']==before['clues']
    assert not d['state'].get('ending')
    p.reload();expect(f).to_be_enabled();d=send('Review gate salvage',True);assert d['state']['afterfallSalvage']==record
    p.get_by_role('button',name='Game menu',exact=True).click()
    panel=p.locator('[data-panel="journal"]')
    if panel.get_attribute('open') is None:panel.locator('summary').click()
    expect(panel).to_contain_text(record['summary'])
    with p.expect_download() as info:p.get_by_role('button',name='Download story journal',exact=True).click()
    assert 'Gate salvage: '+record['summary'] in Path(info.value.path()).read_text()
    ctx.close();print('Afterfall risk, exact resources, reload, journal and untouched finale passed:',record['outcome'])
