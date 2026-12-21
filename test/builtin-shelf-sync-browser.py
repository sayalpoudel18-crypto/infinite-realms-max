"""Built-in playthroughs appear and disappear across same-device library tabs."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
title = 'Path of the Hollow Star'
with sync_playwright() as pw, pw.webkit.launch() as browser:
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    separate = browser.new_context(**pw.devices['iPhone 13'])
    watcher, player, other = ctx.new_page(), ctx.new_page(), separate.new_page()
    button = lambda page, label: page.get_by_role('button', name=label, exact=True)
    watcher.goto(base)
    button(watcher, 'Your games').click()
    search = watcher.get_by_role('searchbox', name='Search')
    search.fill('hollow star')
    other.goto(base)
    button(other, 'Your games').click()

    player.goto(base + '/?play=h')
    expect(player.locator('.sub')).to_contain_text('Turn 0')
    expect(button(watcher, 'Continue ' + title)).to_be_visible(timeout=2500)
    expect(search).to_have_value('hollow star')
    expect(search).to_be_focused()
    expect(button(other, 'Continue ' + title)).to_have_count(0)

    button(watcher, 'Continue ' + title).click()
    expect(watcher.locator('.sub')).to_contain_text('Turn 0')
    button(watcher, 'Worlds').click()
    cached = button(watcher, 'Continue ' + title)
    expect(cached).to_be_visible()
    cached.focus()
    button(player, 'Game menu').click()
    player.locator('[data-panel="delete"] summary').click()
    player.get_by_label('Type DELETE to confirm').fill('DELETE')
    button(player, 'Delete playthrough').click()
    expect(player.locator('#storage-status')).to_contain_text('Playthrough deleted')
    expect(cached).to_have_count(0)
    expect(search).to_be_focused()
    expect(search).to_have_value('hollow star')

    button(player, 'Play ' + title).click()
    expect(player.locator('.sub')).to_contain_text('Turn 0')
    expect(cached).to_be_visible()
    expect(button(other, 'Continue ' + title)).to_have_count(0)
    print('iPhone WebKit: built-in cards sync on create, delete and recreate; search and guest isolation preserved.')
