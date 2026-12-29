"""A saved private note must follow its campaign, never a reused card."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
blocked=os.getenv('RECOVERY_STORAGE_BLOCKED')=='1'
legacy=os.getenv('LEGACY_ORPHAN')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13'],accept_downloads=True)
    original=ctx.new_page()
    original.goto(base+'/?play=h')
    btn=lambda p,n:p.get_by_role('button',name=n,exact=True)
    def panel(p,n):
        if btn(p,'Game menu').get_attribute('aria-expanded')=='false':btn(p,'Game menu').click()
        section=p.locator('[data-panel="'+n+'"]')
        if section.get_attribute('open') is None:section.locator('summary').click()
        return section
    original_text='\nOriginal private note: 火 <never share>\n'
    field=panel(original,'notes').locator('#my-notes')
    field.fill(original_text)
    original.wait_for_function("(v)=>localStorage.getItem('irm-v1-notes-h')===v",arg=original_text)
    old=original.evaluate("localStorage.getItem('irm-v1-key-h')")
    if legacy:original.evaluate("localStorage.removeItem('irm-v1-note-owner-h')")
    fresh=ctx.new_page()
    if blocked:fresh.add_init_script("""(() => {
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if((this===sessionStorage&&k.startsWith('irm-v1-recovered-text-'))||(this===localStorage&&k.startsWith('irm-v1-saved-note-recovery-')))throw new DOMException('Full','QuotaExceededError');
        return set.call(this,k,v)
      };
    })()""")
    fresh.goto(base)
    fresh.evaluate("localStorage.removeItem('irm-v1-key-h')")
    fresh.goto(base+'/?play=h')
    expect(fresh.locator('.sub')).to_contain_text('Turn 0')
    new=fresh.evaluate("localStorage.getItem('irm-v1-key-h')")
    assert new!=old
    newfield=panel(fresh,'notes').locator('#my-notes')
    expect(newfield).to_have_value('')
    recover=panel(fresh,'recovered')
    expect(recover.get_by_role('textbox',name='Older saved private note',exact=True)).to_have_value(original_text)
    with fresh.expect_download() as got:btn(fresh,'Download recovered text').click()
    content=Path(got.value.path()).read_text()
    assert original_text in content and old not in content and new not in content
    if blocked:
        expect(recover).to_contain_text('could not keep the recovered text after reload')
        newfield.fill('New private note')
        expect(fresh.locator('#notes-status')).to_contain_text('could not be saved')
        assert fresh.evaluate("localStorage.getItem('irm-v1-notes-h')")==original_text
        ctx.close()
        print('Blocked recovery keeps old note and refuses overwrite')
        raise SystemExit(0)
    newfield.fill('New private note')
    fresh.wait_for_function("localStorage.getItem('irm-v1-notes-h')==='New private note'")
    assert fresh.evaluate("localStorage.getItem('irm-v1-note-owner-h')")==new
    field.fill('Late old-tab edit')
    expect(original.locator('#notes-status')).to_contain_text('no longer has the current playthrough')
    fresh.close();fresh=ctx.new_page();fresh.goto(base+'/?play=h')
    expect(panel(fresh,'notes').locator('#my-notes')).to_have_value('New private note')
    recover=panel(fresh,'recovered')
    expect(recover.get_by_role('textbox',name='Older saved private note',exact=True)).to_have_value(original_text)
    btn(fresh,'Discard recovered text').click();btn(fresh,'Confirm discard recovered text').click()
    expect(recover).to_have_count(0)
    fresh.reload();expect(panel(fresh,'notes').locator('#my-notes')).to_have_value('New private note')
    for key in (old,new):
        r=ctx.request.post(base+'/api/campaign',data={'world':'h','key':key,'resumeOnly':True})
        assert r.ok and r.json()['state']['turn']==0
    ctx.close()
    print('Saved note isolated, preserved exactly in recovery, no old-tab overwrite or server mutation')
