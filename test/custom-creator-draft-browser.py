"""The creator keeps same-tab drafts and ignores an outdated creation response."""
import os
from playwright.sync_api import expect, sync_playwright

base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest=browser.new_context(**pw.devices['iPhone 13'])
    page=guest.new_page()
    page.goto(base)
    button=lambda label: page.get_by_role('button',name=label,exact=True)
    field=lambda label: page.get_by_label(label,exact=True)
    def creator(): button('New game').click()
    creator()
    page.locator('#create-adventure select[name=genre]').select_option('Fantasy')
    field('Setting').fill('The Missing Stair')
    field('Hero').fill('Lina')
    field('Companion (optional)').fill('Edda')
    field('Goal (optional)').fill('Find the vanished floor')
    button('New game').click()
    creator()
    expect(field('Setting')).to_have_value('The Missing Stair',timeout=2500)
    page.reload()
    creator()
    expect(field('Goal (optional)')).to_have_value('Find the vanished floor')
    expect(page.locator('#create-adventure select[name=genre]')).to_have_value('Fantasy')

    held=[]
    def hold_create(route):
        if route.request.method=='POST': held.append(route)
        else: route.continue_()
    page.route('**/api/adventures',hold_create)
    button('Create adventure').click()
    expect(page.locator('#create-status')).to_contain_text('Creating your adventure')
    field('Setting').fill('The Hidden Stair')
    assert len(held)==1
    response=held[0].fetch()
    assert response.ok
    held[0].fulfill(response=response)
    expect(page.locator('#create-status')).to_contain_text('Create adventure again')
    expect(field('Setting')).to_have_value('The Hidden Stair')
    expect(page.locator('#story-heading')).to_have_count(0)

    second=guest.new_page()
    second.goto(base)
    second.get_by_role('button',name='New game',exact=True).click()
    expect(second.get_by_label('Setting',exact=True)).to_have_value('')
    second.close()

    page.unroute('**/api/adventures',hold_create)
    button('Create adventure').click()
    expect(page.locator('#story-heading')).to_have_text('The Hidden Stair')
    button('Worlds').click()
    button('Your games').click()
    expect(button('Continue The Hidden Stair')).to_be_visible()
    expect(button('Continue The Missing Stair')).to_have_count(0)
    creator()
    expect(field('Setting')).to_have_value('')
    guest.close()
    print('iPhone WebKit: creator drafts survive reopening and reload; only the current draft became a saved game.')
