"""Identical custom setups may resume or start separately without replacing a saved story."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page()
    page.goto(base)
    btn=lambda name:page.get_by_role('button',name=name,exact=True)
    def create():
        btn('New game').click()
        page.locator('#create-adventure select[name=genre]').select_option('Fantasy')
        page.get_by_label('Setting',exact=True).fill('The Copper Orchard')
        page.get_by_label('Hero',exact=True).fill('Ren')
        page.get_by_label('Companion (optional)').fill('Iris')
        btn('Create adventure').click()
    create();expect(page.locator('#story-heading')).to_have_text('The Copper Orchard')
    page.locator('.sug .pick').first.click();expect(page.locator('.sub')).to_contain_text('Turn 1')
    original=page.evaluate("()=>history.state.localResumeId")
    original_key=page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",original)
    assert original.startswith('c-') and original_key
    btn('Game menu').click()
    panel=page.locator('[data-panel="notes"]')
    if panel.get_attribute('open') is None:panel.locator('summary').click()
    page.locator('#my-notes').fill('Original private note')
    btn('Close').click()
    btn('Worlds').click()
    create()
    expect(page.locator('#create-status')).to_contain_text('already has a saved playthrough')
    expect(page.locator('#story-heading')).to_have_count(0)
    btn('Continue existing playthrough').click()
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    assert page.evaluate("()=>history.state.localResumeId")==original
    btn('Worlds').click()
    create()
    expect(btn('Start separate playthrough')).to_be_visible()
    # Editing the setup dismisses the old choice; it must not launch stale settings.
    page.get_by_label('Hero',exact=True).fill('Renna')
    expect(btn('Start separate playthrough')).to_have_count(0)
    page.get_by_label('Hero',exact=True).fill('Ren')
    btn('Create adventure').click()
    expect(btn('Start separate playthrough')).to_be_visible()
    btn('Start separate playthrough').click()
    expect(page.locator('#story-heading')).to_have_text('The Copper Orchard (new run)')
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    other=page.evaluate("()=>history.state.localResumeId")
    assert other.startswith('run-') and other!=original
    assert page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",other)!=original_key
    page.reload();expect(page.locator('#story-heading')).to_have_text('The Copper Orchard (new run)')
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    btn('Game menu').click()
    panel=page.locator('[data-panel="notes"]')
    if panel.get_attribute('open') is None:panel.locator('summary').click()
    expect(page.locator('#my-notes')).to_have_value('')
    btn('Close').click();btn('Worlds').click();btn('Your games').click()
    btn('Continue The Copper Orchard').click()
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    btn('Game menu').click()
    panel=page.locator('[data-panel="notes"]')
    if panel.get_attribute('open') is None:panel.locator('summary').click()
    expect(page.locator('#my-notes')).to_have_value('Original private note')
    ctx.close()
print('iPhone WebKit: identical custom creation offers resume/new, stale choices cancel, original and new saves remain independent')
# Two simultaneous Create requests for the same scenario: one begins the
# original, and the second must ask before joining it.
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(**pw.devices['iPhone 13'])
    pages=[ctx.new_page(),ctx.new_page()]
    held=[]
    for page in pages:
        page.goto(base)
        page.get_by_role('button',name='New game',exact=True).click()
        page.locator('#create-adventure select[name=genre]').select_option('Fantasy')
        page.get_by_label('Setting',exact=True).fill('A Shared Gate')
        page.get_by_label('Hero',exact=True).fill('Ren')
        assert page.evaluate("Boolean(navigator.locks)")
        def hold(route):
            if route.request.method=='POST':held.append(route)
            else:route.continue_()
        page.route('**/api/adventures',hold)
        page.get_by_role('button',name='Create adventure',exact=True).click()
    assert len(held)==2
    for route in held:route.continue_()
    for _ in range(200):
        if sum(p.locator('#story-heading').count() for p in pages)==1 and sum(p.locator('#separate-created').count() for p in pages)==1:break
        pages[0].wait_for_timeout(25)
    else:raise AssertionError('Concurrent creators did not resolve to one saved story and one explicit choice')
    original=next(p for p in pages if p.locator('#story-heading').count())
    chooser=next(p for p in pages if p.locator('#separate-created').count())
    expect(original.locator('.sub')).to_contain_text('Turn 0')
    chooser.get_by_role('button',name='Start separate playthrough',exact=True).click()
    expect(chooser.locator('#story-heading')).to_have_text('A Shared Gate (new run)')
    expect(chooser.locator('.sub')).to_contain_text('Turn 0')
    first_id=original.evaluate('()=>history.state.localResumeId')
    second_id=chooser.evaluate('()=>history.state.localResumeId')
    assert first_id!=second_id
    original.locator('.sug .pick').first.click()
    expect(original.locator('.sub')).to_contain_text('Turn 1')
    chooser.reload()
    expect(chooser.locator('.sub')).to_contain_text('Turn 0')
    ctx.close()
print('iPhone WebKit: simultaneous identical creators do not silently share one run')
