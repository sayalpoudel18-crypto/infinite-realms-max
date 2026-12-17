"""A blocked browser store must not start or replace a guest campaign."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL','http://127.0.0.1:3134')
expect.set_options(timeout=7000)
with sync_playwright() as p:
    browser = p.webkit.launch()
    ctx = browser.new_context(**p.devices['iPhone 13'])
    ctx.add_init_script("""(() => {
        window.refuseSaveRead = false;
        window.refuseSaveWrite = true;
        const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
        Storage.prototype.getItem = function(k) {
            if (window.refuseSaveRead && k.startsWith('irm-v1-key-')) throw new DOMException('Blocked','SecurityError');
            return get.call(this,k);
        };
        Storage.prototype.setItem = function(k,v) {
            if (window.refuseSaveWrite && k.startsWith('irm-v1-key-')) throw new DOMException('Full','QuotaExceededError');
            return set.call(this,k,v);
        };
    })()""")
    page = ctx.new_page()
    requests = []
    page.on('request', lambda r: requests.append(r.post_data_json) if r.url.endswith('/api/campaign') else None)
    page.goto(base+'/?play=h')
    expect(page.get_by_role('alert')).to_contain_text('This browser couldn’t store a new playthrough')
    assert requests == []
    retry = page.get_by_role('button',name='Retry loading',exact=True)
    page.evaluate('window.refuseSaveWrite = false')
    retry.click()
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    page.get_by_role('button',name='Investigate my spirit roots',exact=True).click()
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    assert len(requests)==1
    key = requests[0]['key']

    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    assert requests[-1]['key']==key

    # A failed read is not equivalent to a missing key. Reopening after
    # storage access returns should resume the same scene, not start over.
    second = ctx.new_page()
    second.on("request", lambda r: requests.append(r.post_data_json) if r.url.endswith("/api/campaign") else None)
    second.goto(base)
    card = second.get_by_role('button',name='Continue Path of the Hollow Star',exact=True)
    expect(card).to_be_visible()
    second.evaluate('window.refuseSaveRead = true')
    card.click()
    expect(second.get_by_role('alert')).to_contain_text('This browser couldn’t read your playthrough')
    assert len(requests)==2
    second.evaluate('window.refuseSaveRead = false')
    second.get_by_role('button',name='Retry loading',exact=True).click()
    expect(second.locator('.sub')).to_contain_text('Turn 1')
    assert len(requests)==3 and requests[-1]['key']==key
    ctx.close()
    browser.close()
    print('iPhone WebKit: blocked guest storage never starts an orphan save; retry resumes the original scene')
