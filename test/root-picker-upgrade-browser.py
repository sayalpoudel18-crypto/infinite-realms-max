"""Original playtest root saves still resume from the redesigned picker."""
import os
import time
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3137').rstrip('/')
old=os.getenv('OLD_VERSION','0.9.31')
target=os.environ['TARGET_VERSION']
assert old!=target

with sync_playwright() as pw,pw.webkit.launch() as browser:
    guest=browser.new_context(**pw.devices['iPhone 13'])
    page=guest.new_page()
    opens=[]
    page.on('request',lambda r: opens.append(r.post_data_json) if r.url.endswith('/api/campaign') else None)
    def button(label):
        return page.get_by_role('button',name=label,exact=True)
    def roots():
        if page.locator('#root-options').count()==0:
            button('Choose a spirit root').click()
    def root(id):
        return page.locator(f'[data-root="{id}"]')
    def send(line):
        box=page.get_by_role('textbox',name='Your message')
        expect(box).to_be_enabled()
        box.fill(line)
        with page.expect_response(lambda r:r.url.endswith('/api/story')) as reply:
            button('Send').click()
        assert reply.value.ok
        expect(box).to_have_value('')
        return reply.value.json()

    assert guest.request.get(base+'/api/health').json()['version']==old
    page.goto(base)
    roots()
    root('h-fire').click()
    fire=send('Inspect the pillar')['state']
    send('Tell Lin my name is Ash')
    button('Worlds').click()
    roots()
    root('h-dual').click()
    dual=send('Inspect the pillar')['state']
    dual=send('Inspect the prism')['state']
    send('Tell Lin my name is Brook')
    button('Worlds').click()
    roots()
    original_keys={call['world']:call['key'] for call in opens}
    assert set(original_keys)=={'h-fire','h-dual'}
    print('BEFORE_READY: old Fire and Dual saves with different turns and different remembered names',flush=True)
    for _ in range(90):
        try:
            h=guest.request.get(base+'/api/health',timeout=2000)
            if h.ok and h.json()['version']==target:
                break
        except Exception:
            pass
        time.sleep(1)
    else:
        raise AssertionError('new build did not become available')

    page.reload()
    roots()
    expect(root('h-fire')).to_have_text('Continue: Fire · High Grade')
    expect(root('h-dual')).to_have_text('Continue: Fire and Water · Normal Grade')
    expect(root('h-wood')).to_have_text('Start: Wood · Normal Grade')
    for id,prior,name in [('h-fire',fire,'Ash'),('h-dual',dual,'Brook')]:
        root(id).click()
        expect(page.locator('.sub')).to_contain_text('Turn '+str(prior['turn']))
        reply=send('Ask Lin what my name is')
        assert 'your name is '+name in reply['narration']
        for key in ('turn','stats','clues','location','rootPath'):
            assert prior[key]==reply['state'][key],key
        assert opens[-1]['key']==original_keys[id] and opens[-1]['resumeOnly'] is True
        button('Worlds').click()
        roots()
    assert len(opens)==4,opens
    print('iPhone WebKit: both original root saves kept exact keys, separate memories, stats and clues.')
