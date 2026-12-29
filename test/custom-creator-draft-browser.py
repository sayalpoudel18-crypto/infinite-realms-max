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

    # Explicitly discarding does not erase an existing saved game or allow a
    # stale create reply to open a game. The safe default is to keep editing.
    discard=button('Discard unfinished setup')
    discard.click();expect(button('Keep editing')).to_be_focused()
    button('Keep editing').click()
    expect(field('Setting')).to_have_value('The Hidden Stair')
    expect(discard).to_be_focused()
    button('Create adventure').click()
    expect(page.locator('#create-status')).to_contain_text('Creating your adventure')
    assert len(held)==2
    discard.click()
    # The response arrives before the player answers the discard confirmation.
    response=held[1].fetch();assert response.ok
    held[1].fulfill(response=response)
    expect(button('Create adventure')).to_be_enabled()
    expect(button('Discard setup')).to_be_visible()
    expect(page.locator('#story-heading')).to_have_count(0)
    button('Discard setup').click()
    expect(field('Setting')).to_have_value('')
    expect(field('Hero')).to_have_value('')
    expect(field('Goal (optional)')).to_have_value('')
    expect(field('Setting')).to_be_focused()
    assert page.evaluate("sessionStorage.getItem('irm-v1-creator-draft')") is None
    assert page.evaluate("localStorage.getItem('irm-v1-customs')") is None
    expect(button('Create adventure')).to_be_enabled()
    expect(page.locator('#create-status')).to_contain_text('Setup discarded')
    expect(page.locator('#story-heading')).to_have_count(0)
    expect(discard).to_be_disabled()
    page.reload();creator();expect(field('Setting')).to_have_value('')
    expect(discard).to_be_disabled()

    # A failed reply after discarding must not replace the confirmation.
    field('Setting').fill('The Failed Stair');field('Hero').fill('Lina')
    page.route('**/api/adventures',hold_create)
    button('Create adventure').click()
    expect(page.locator('#create-status')).to_contain_text('Creating your adventure')
    assert len(held)==3
    discard.click();button('Discard setup').click()
    held[2].abort()
    expect(button('Create adventure')).to_be_enabled()
    expect(page.locator('#create-status')).to_contain_text('Setup discarded')
    page.unroute('**/api/adventures',hold_create)
    field('Setting').fill('The Hidden Stair');field('Hero').fill('Lina')
    field('Companion (optional)').fill('Edda');field('Goal (optional)').fill('Find the vanished floor')
    button('Create adventure').click()
    expect(page.locator('#story-heading')).to_have_text('The Hidden Stair')
    button('Worlds').click()
    button('Your games').click()
    expect(button('Continue The Hidden Stair')).to_be_visible()
    expect(button('Continue The Missing Stair')).to_have_count(0)
    key=page.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
    saved=page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",key)
    creator()
    expect(field('Setting')).to_have_value('')
    field('Setting').fill('The Hidden Stair');field('Hero').fill('Lina')
    field('Companion (optional)').fill('Edda');field('Goal (optional)').fill('Find the vanished floor')
    button('Create adventure').click()
    expect(button('Continue existing playthrough')).to_be_visible()
    discard.click();button('Discard setup').click()
    expect(button('Continue existing playthrough')).to_have_count(0)
    assert page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",key)==saved
    expect(button('Continue The Hidden Stair')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    guest.close()
    print('iPhone WebKit: creator drafts survive reopening and reload; only the current draft became a saved game.')
