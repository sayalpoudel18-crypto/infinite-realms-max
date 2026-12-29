"""Bookmarked public variants survive deleting their campaign, not other guest data."""
import os
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    owner=browser.new_context(**pw.devices['iPhone 13'])
    separate=browser.new_context(**pw.devices['iPhone 13'])
    watch,player,guest=owner.new_page(),owner.new_page(),separate.new_page()
    def button(page,name): return page.get_by_role('button',name=name,exact=True)
    watch.goto(base)
    button(watch,'Search & discover').click()
    watch.locator('#adventure-sort').select_option('bookmarks')
    guest.goto(base)
    button(guest,'Search & discover').click()
    guest.locator('#adventure-sort').select_option('bookmarks')

    for id,title in [('h-fire','Path of the Sunheart'),('t-full','The Hundredth Floor (expanded)')]:
        player.goto(base+'/?play='+id)
        expect(player.locator('.sub')).to_contain_text('Turn 0')
        player.locator('.sug .pick').first.click()
        expect(player.locator('.sub')).to_contain_text('Turn 1')
        button(player,'Worlds').click()
        button(player,'Bookmark '+title).click()
        expect(button(watch,'Continue '+title)).to_be_visible()
        expect(button(guest,'Continue '+title)).to_have_count(0)
        button(player,'Continue '+title).click()
        expect(player.locator('.sub')).to_contain_text('Turn 1')
        button(watch,'Continue '+title).focus()

        button(player,'Game menu').click()
        player.locator('[data-panel="delete"] summary').click()
        player.get_by_label('Type DELETE to confirm').fill('DELETE')
        button(player,'Delete playthrough').click()
        expect(player.locator('#storage-status')).to_contain_text('Playthrough deleted')
        fresh=button(watch,'Play '+title)
        expect(fresh).to_be_visible()
        expect(fresh).to_be_focused()
        expect(button(watch,'Remove bookmark for '+title)).to_have_attribute('aria-pressed','true')
        expect(button(guest,'Play '+title)).to_have_count(0)
        button(watch,'Your games').click()
        expect(button(watch,'Continue '+title)).to_have_count(0)
        expect(fresh).to_have_count(0)
        button(watch,'All adventures').click()
        expect(fresh).to_be_visible()
        with watch.expect_response(lambda r:r.url.endswith('/api/campaign') and r.request.method=='POST') as reopened:
            fresh.click()
        assert reopened.value.ok and reopened.value.request.post_data_json['resumeOnly'] is False
        expect(watch.locator('.sub')).to_contain_text('Turn 0')
        button(watch,'Worlds').click()
        expect(button(watch,'Continue '+title)).to_be_visible()
        print(title+': bookmark survived deletion, new story is isolated',flush=True)
    print('iPhone WebKit: bookmarks persist across save deletion, shelf and guest isolation passed')
