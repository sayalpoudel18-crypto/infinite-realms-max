"""Root selection describes progression, resumes the correct save, and updates tabs."""
import os
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    owner=browser.new_context(**pw.devices['iPhone 13'])
    anon=browser.new_context(**pw.devices['iPhone 13'])
    watcher,player,guest=owner.new_page(),owner.new_page(),anon.new_page()

    def button(page,name):
        return page.get_by_role('button',name=name,exact=True)

    def root(page,id):
        return page.locator(f'[data-root="{id}"]')

    def open_roots(page):
        page.goto(base)
        button(page,'Choose a spirit root').click()

    for page in (watcher,player,guest):
        open_roots(page)
    expect(root(watcher,'h-fire')).to_have_text('Start: Fire · High Grade')
    expect(watcher.locator('#root-tip-h-fire')).to_contain_text('92/100 Qi')
    expect(watcher.locator('#root-tip-h-dual')).to_contain_text('Steam Spiral')
    expect(watcher.locator('#root-tip-h-wood')).to_contain_text('Vital Bloom')
    expect(watcher.locator('#root-tip-h')).not_to_contain_text('Void')
    expect(root(watcher,'h')).to_have_attribute('aria-describedby','root-tip-h')
    assert watcher.evaluate('document.documentElement.scrollWidth <= window.innerWidth')

    # The same root in another tab must be marked as Continue and resume the
    # saved playthrough, but the separate guest should still see Start.
    root(watcher,'h-fire').focus()
    root(player,'h-fire').click()
    expect(player.locator('.sub')).to_contain_text('Turn 0')
    player.locator('.sug .pick').first.click()
    expect(player.locator('.sub')).to_contain_text('Turn 1')
    expect(root(watcher,'h-fire')).to_have_text('Continue: Fire · High Grade')
    expect(root(watcher,'h-fire')).to_be_focused()
    expect(root(guest,'h-fire')).to_have_text('Start: Fire · High Grade')
    expect(root(watcher,'h-dual')).to_have_text('Start: Fire and Water · Normal Grade')
    root(watcher,'h-fire').click()
    expect(watcher.locator('.sub')).to_contain_text('Turn 1')
    button(watcher,'Worlds').click()

    button(player,'Game menu').click()
    player.locator('[data-panel="delete"] summary').click()
    player.get_by_label('Type DELETE to confirm').fill('DELETE')
    button(player,'Delete playthrough').click()
    expect(player.locator('#storage-status')).to_contain_text('Playthrough deleted')
    expect(root(watcher,'h-fire')).to_have_text('Start: Fire · High Grade')
    root(watcher,'h-fire').click()
    expect(watcher.locator('.sub')).to_contain_text('Turn 0')
    print('iPhone WebKit: root comparison, focus, same-tab resume, guest isolation and delete/start passed.')
