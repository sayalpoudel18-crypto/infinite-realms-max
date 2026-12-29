"""A storage denial cannot silently turn draft-only choices into paid actions."""
import os
from playwright.sync_api import expect,sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
engine=os.getenv('BROWSER','webkit')
with sync_playwright() as pw,(pw.webkit.launch() if engine=='webkit' else pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)) as browser:
    profile={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568}}
    ctx=browser.new_context(**profile);page=ctx.new_page()
    page.goto(base+'/?play=h-fire')
    field=page.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
    menu=page.get_by_role('button',name='Game menu',exact=True)
    reading=page.locator('[data-panel="reading"]')
    choice=reading.get_by_label('When I tap a choice')
    close=page.get_by_role('button',name='Close',exact=True)
    hint=page.locator('#action-mode-hint')
    requests=[];page.on('request',lambda r:requests.append(r.post_data_json) if r.url.endswith('/api/story') else None)
    def open_reading():
        menu.click()
        if reading.get_attribute('open') is None:reading.locator('summary').click()
    def open_skill():
        menu.click();skills=page.locator('[data-panel="cultivation"]')
        if skills.get_attribute('open') is None:skills.locator('summary').click()
        return skills.get_by_role('button',name='Use Ember Thread',exact=True)
    # Hold a read-only reply, then change the choice setting during the wait.
    held=[];page.route('**/api/story',lambda route:held.append(route),times=1)
    page.get_by_role('button',name='Stats',exact=True).click()
    for _ in range(100):
        if held:break
        page.wait_for_timeout(20)
    assert len(held)==1
    open_reading()
    page.evaluate("""() => {const real=Storage.prototype.setItem;window.restoreWrite=()=>{Storage.prototype.setItem=real;};
      Storage.prototype.setItem=function(k,v){if(k==='irm-choice-mode')throw new Error('test settings write denied');return real.call(this,k,v);}}""")
    choice.select_option('draft');choice.focus()
    with page.expect_response(lambda r:r.url.endswith('/api/story')):held[0].continue_()
    expect(page.locator('.gm').last).to_contain_text('HP:')
    expect(choice).to_have_value('draft')
    expect(choice).to_be_focused()
    expect(reading.locator('#reading-status')).to_contain_text('could not save all changes')
    close.click();expect(hint).to_have_text('Tap to fill message')
    # Both suggested and resource-spending menu actions only fill or preserve the draft.
    field.fill('Keep this unfinished message.')
    page.locator('#action-choices .pick').first.click()
    expect(field).to_have_value('Keep this unfinished message.')
    expect(page.locator('#choice-notice')).to_contain_text('Your draft is still here')
    assert len(requests)==1
    open_skill().click();expect(field).to_have_value('Keep this unfinished message.')
    assert len(requests)==1
    page.get_by_role('button',name='Clear message',exact=True).click()
    open_skill().click();expect(field).to_have_value('Use Ember Thread')
    assert len(requests)==1
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    # Recover the same chosen mode without toggling to the unsafe mode.
    open_reading()
    retry=reading.get_by_role('button',name='Try saving settings again')
    expect(retry).to_be_visible()
    retry.click();expect(reading.locator('#reading-status')).to_contain_text('could not save all changes')
    page.evaluate('window.restoreWrite()')
    retry.click();expect(retry).to_be_hidden()
    expect(reading.locator('#reading-status')).to_be_empty()
    close.click();page.reload();expect(field).to_have_value('Use Ember Thread')
    expect(hint).to_have_text('Tap to fill message')
    assert page.evaluate("localStorage.getItem('irm-choice-mode')")=='draft'
    with page.expect_response(lambda r:r.url.endswith('/api/story')) as got:
        page.get_by_role('button',name='Send',exact=True).click()
    assert got.value.ok and got.value.json()['state']['turn']==1
    expect(field).to_have_value('')
    assert len(requests)==2
    open_reading();choice.select_option('tap');close.click();expect(hint).to_have_text('Tap to act')
    assert page.evaluate("localStorage.getItem('irm-choice-mode')")=='tap'
    ctx.close();print(engine+': blocked preference, delayed reply, draft-safe choices, retry persistence and actual send passed',flush=True)
