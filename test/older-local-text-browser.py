"""A replaced device link must never delete or replay an earlier tab's text."""
import os,secrets
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
    stale=ctx.new_page()
    stale.add_init_script("addEventListener('storage',e=>e.stopImmediatePropagation(),true)")
    blocked=os.getenv('RECOVERY_STORAGE_BLOCKED')=='1'
    if blocked:stale.add_init_script("""(() => {
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(this===sessionStorage&&k.startsWith('irm-v1-recovered-text-'))throw new DOMException('Full','QuotaExceededError');
        return set.call(this,k,v)
      };
    })()""")
    stale.goto(base+'/?play=h')
    btn=lambda p,n:p.get_by_role('button',name=n,exact=True)
    field=stale.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
    old=stale.evaluate("localStorage.getItem('irm-v1-key-h')")
    # Advance the first campaign in another client, so a stale tapped action is
    # rejected, then create a failed pending request and a different next draft.
    r=ctx.request.post(base+'/api/story',data={'world':'h','key':old,'revision':0,'requestId':secrets.token_hex(16),'message':'Cultivate'})
    assert r.ok
    with stale.expect_response(lambda r:r.url.endswith('/api/story')) as conflict:btn(stale,'Investigate my spirit roots').click()
    assert conflict.value.status==409
    expect(btn(stale,'Restore unsent text (1)')).to_be_visible()
    stale.route('**/api/story',lambda r:r.abort())
    field.fill('Earlier pending action');btn(stale,'Send').click();expect(btn(stale,'Retry send')).to_be_enabled()
    field.fill('Earlier unsent draft')
    stale.evaluate("""() => {
      window.nativeSet=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(this===localStorage&&k.startsWith('irm-v1-notes-'))throw new DOMException('Full','QuotaExceededError');
        return window.nativeSet.call(this,k,v)
      };
    }""")
    btn(stale,'Game menu').click();notes=stale.locator('[data-panel="notes"]')
    notes.locator('summary').click();notes.locator('#my-notes').fill('\nEarlier private note <kept here>')
    expect(notes.locator('#notes-status')).to_contain_text('could not be saved')
    btn(stale,'Close').click();stale.unroute('**/api/story')
    fresh=ctx.new_page();fresh.goto(base)
    fresh.evaluate("localStorage.removeItem('irm-v1-key-h')");fresh.goto(base+'/?play=h')
    expect(fresh.locator('.sub')).to_contain_text('Turn 0')
    new=fresh.evaluate("localStorage.getItem('irm-v1-key-h')");assert new!=old
    calls=[]
    stale.on('request',lambda r:calls.append(r.post_data_json) if r.url.endswith('/api/story') else None)
    stale.reload();expect(field).to_be_enabled();expect(field).to_have_value('')
    expect(stale.locator('.sub')).to_contain_text('Turn 0')
    assert not calls
    expect(stale.locator('#older-text-notice')).to_contain_text('Recovered text')
    def recovery():
        btn(stale,'Game menu').click();panel=stale.locator('[data-panel="recovered"]')
        if panel.get_attribute('open') is None:panel.locator('summary').click()
        return panel
    recovery_panel=recovery()
    expected={'Older unsent draft':'Earlier unsent draft','Older rejected message':'Investigate my spirit roots','Earlier message awaiting confirmation':'Earlier pending action','Older private note draft':'\nEarlier private note <kept here>'}
    for label,value in expected.items():expect(recovery_panel.get_by_role('textbox',name=label,exact=True)).to_have_value(value)
    expect(recovery_panel).to_contain_text('may already be saved')
    with stale.expect_download() as got:btn(stale,'Download recovered text').click()
    text=Path(got.value.path()).read_text()
    for value in expected.values():assert value in text
    assert old not in text and new not in text
    if blocked:expect(recovery_panel).to_contain_text('could not keep the recovered text after reload')
    btn(stale,'Close').click();field.fill('Current draft')
    if blocked:
        recovery_panel=recovery()
        for label,value in expected.items():expect(recovery_panel.get_by_role('textbox',name=label,exact=True)).to_have_value(value)
        assert not calls
        print('iPhone WebKit: archive storage refusal keeps all old text in the live tab and warns before reload',flush=True)
        ctx.close();raise SystemExit(0)
    stale.reload();expect(field).to_have_value('Current draft')
    recovery_panel=recovery()
    for label,value in expected.items():expect(recovery_panel.get_by_role('textbox',name=label,exact=True)).to_have_value(value)
    btn(stale,'Discard recovered text').click();expect(btn(stale,'Confirm discard recovered text')).to_be_visible()
    btn(stale,'Confirm discard recovered text').click()
    expect(recovery_panel).to_have_count(0)
    btn(stale,'Close').click()
    expect(field).to_have_value('Current draft')
    stale.reload();expect(field).to_have_value('Current draft')
    expect(stale.locator('#older-text-notice')).to_have_count(0)
    assert not calls
    for k,turn in [(old,1),(new,0)]:
        r=ctx.request.post(base+'/api/campaign',data={'world':'h','key':k,'resumeOnly':True})
        assert r.ok and r.json()['state']['turn']==turn
    ctx.close()
    print('iPhone WebKit: four earlier text types preserved locally, no replay, current draft isolated and explicit discard persists',flush=True)
