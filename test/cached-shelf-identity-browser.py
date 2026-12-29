"""A suspended iPhone tab with a stale cached campaign cannot reopen or replay it."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
title='Path of the Hollow Star'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13'])
    # Only this watcher misses storage events, as if its event delivery was suspended.
    watcher=ctx.new_page()
    watcher.add_init_script("""(() => {
      window.skipShelfEvents=true;window.blockKeyRead=false;
      addEventListener('storage',e=>{if(window.skipShelfEvents)e.stopImmediatePropagation()},true);
      const get=Storage.prototype.getItem;
      Storage.prototype.getItem=function(k){
        if(window.blockKeyRead&&k.startsWith('irm-v1-key-'))throw new DOMException('Blocked','SecurityError');
        return get.call(this,k);
      };
    })()""")
    btn=lambda p,name:p.get_by_role('button',name=name,exact=True)
    watcher.goto(base+'/?play=h')
    btn(watcher,'Investigate my spirit roots').click()
    expect(watcher.locator('.sub')).to_contain_text('Turn 1')
    field=watcher.get_by_role('textbox',name='Your message')
    field.fill('This old draft belongs to the first run')
    original=watcher.evaluate("localStorage.getItem('irm-v1-key-h')")
    btn(watcher,'Worlds').click()
    calls=[]
    watcher.on('request',lambda r:calls.append((r.url,r.post_data_json)) if r.url.endswith(('/api/campaign','/api/story')) else None)
    # A cached Continue must not bypass a storage-read failure.
    watcher.evaluate('window.blockKeyRead=true')
    btn(watcher,'Continue '+title).click()
    expect(watcher.get_by_role('alert')).to_contain_text('couldn’t read your playthrough')
    expect(watcher.get_by_role('textbox',name='Unsent text')).to_contain_text('This old draft')
    assert calls==[]
    watcher.evaluate('window.blockKeyRead=false')
    btn(watcher,'Retry loading').click()
    expect(watcher.locator('.sub')).to_contain_text('Turn 1')
    expect(field).to_have_value('This old draft belongs to the first run')
    assert len(calls)==1 and calls[0][1]['key']==original and calls[0][1]['resumeOnly']
    btn(watcher,'Worlds').click()
    # Another actual tab deletes the old run, and deliberately starts a replacement.
    player=ctx.new_page();player.goto(base+'/?play=h')
    expect(player.locator('.sub')).to_contain_text('Turn 1')
    btn(player,'Game menu').click()
    player.locator('[data-panel="delete"] summary').click()
    player.get_by_label('Type DELETE to confirm').fill('DELETE')
    btn(player,'Delete playthrough').click()
    expect(player.locator('#storage-status')).to_contain_text('Playthrough deleted')
    btn(player,'Play '+title).click()
    btn(player,'Investigate my spirit roots').click()
    btn(player,'Investigate my spirit roots').click()
    expect(player.locator('.sub')).to_contain_text('Turn 2')
    replacement=player.evaluate("localStorage.getItem('irm-v1-key-h')")
    assert replacement!=original
    before=len(calls)
    btn(watcher,'Continue '+title).click()
    expect(watcher.get_by_role('alert')).to_contain_text('save link changed. Nothing was restarted')
    expect(watcher.get_by_role('textbox',name='Unsent text')).to_contain_text('This old draft')
    assert len(calls)==before
    btn(watcher,'Worlds').click()
    btn(watcher,'Continue '+title).click()
    expect(watcher.locator('.sub')).to_contain_text('Turn 2')
    expect(field).to_have_value('')
    assert calls[-1][1]['key']==replacement and calls[-1][1]['resumeOnly'] is True
    assert not any(url.endswith('/api/story') for url,body in calls)
    # A late campaign response also cannot mark a replacement's link confirmed.
    btn(watcher,'Worlds').click()
    hold=[]
    def intercept(route):hold.append(route)
    watcher.route('**/api/campaign',intercept)
    btn(watcher,'Continue '+title).click()
    for _ in range(30):
        if hold:break
        watcher.wait_for_timeout(50)
    assert len(hold)==1
    old_response=hold[0].fetch();assert old_response.ok
    watcher.evaluate("localStorage.removeItem('irm-v1-key-h')")
    hold[0].fulfill(response=old_response)
    expect(watcher.get_by_role('alert')).to_contain_text('save link changed')
    assert watcher.evaluate("localStorage.getItem('irm-v1-key-h')") is None
    watcher.unroute('**/api/campaign')
    btn(watcher,'Worlds').click()
    expect(btn(watcher,'Play '+title)).to_be_visible()
    assert not any(url.endswith('/api/story') for url,body in calls)
    ctx.close()
print('iPhone WebKit: cached storage read blocked; stale/replaced key and late response cannot open, replay or restart; current link resume works')
