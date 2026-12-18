"""Mobile WebKit: create, play, and keep custom stories as an anonymous guest."""
import os

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('BASE_URL', 'http://127.0.0.1:3000')
expect.set_options(timeout=10000)


def create(page):
    page.goto(BASE)
    page.locator('#show-creator').click()
    page.locator('#create-adventure select[name=genre]').select_option('Fantasy')
    page.get_by_label('Setting', exact=True).fill('Paper Moon')
    page.get_by_label('Hero', exact=True).fill('Kai')
    page.get_by_label('Companion (optional)').fill('Tess')
    page.get_by_role('button', name='Create adventure', exact=True).click()
    expect(page.locator('.gm').last).to_contain_text('Paper Moon')
    expect(page.locator('.sub')).to_contain_text('Turn 0')


def send(page, message, response, turn):
    box = page.get_by_role('textbox', name='Your message')
    box.fill(message)
    page.get_by_role('button', name='Send', exact=True).click()
    expect(page.locator('.gm').last).to_contain_text(response)
    expect(page.locator('.sub')).to_contain_text(f'Turn {turn}')
    expect(box).to_have_value('')


with sync_playwright() as play, play.webkit.launch() as browser:
    first = browser.new_context(**play.devices['iPhone 13'])
    second = browser.new_context(**play.devices['iPhone 13'])
    page = first.new_page()
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    create(page)
    send(page, 'Tess, what should we do next?', 'Tess says', 0)
    send(page, 'Tell Tess my name is Arin', 'Arin. I’ll remember', 0)
    send(page, 'Search my bag in the Market Square', 'hasn’t uncovered a clue', 0)
    send(page, 'Search the stalls after I rest', 'haven’t followed that lead', 0)
    send(page, 'Look for coins among the market stalls', 'Strange coins in the market', 1)
    send(page, 'Ask Tess what should we do next', 'Let’s go to Old Library', 1)
    send(page, 'Go to Old Library', 'You arrive at', 2)

    draft = page.get_by_role('textbox', name='Your message')
    draft.fill('Ask Tess about the next clue')
    with page.expect_response(lambda r: r.url.endswith('/api/campaign') and r.request.method=='POST', timeout=9000) as resumed:
        page.reload()
    assert resumed.value.request.post_data_json['resumeOnly'] is True
    assert '?' not in page.url, page.url
    expect(page.locator('.sub')).to_contain_text('Turn 2')
    expect(draft).to_have_value('Ask Tess about the next clue')
    play_button = page.get_by_role('button', name='Continue Paper Moon', exact=True)
    send(page, 'Ask her what my name is', 'You told me your name is Arin', 2)
    send(page, 'What is next?', 'Tess says, “We’re in the right place. Try this: Study the scrolls in the Old Library', 2)

    for turn in range(3, 7):
        page.locator('.pick').first.click()
        expect(page.locator('.sub')).to_contain_text(f'Turn {turn}')
        expect(page.get_by_role('textbox', name='Your message')).to_be_enabled()
    expect(page.get_by_role('button', name='Take the proof to the authorities', exact=True)).to_be_visible()
    send(page, 'Tess, what do you think?', 'take the proof to the authorities', 6)
    send(page, 'Give Tess the evidence', 'Choose how to end the story', 6)
    send(page, 'Hand the ledger to the magistrate?', 'Choose how to end the story', 6)
    send(page, 'Hand the ledger to the magistrate', 'Justice by the Book', 7)
    page.reload()
    if not page.get_by_role('textbox', name='Your message').is_visible():
        if not play_button.is_visible(): page.locator('#saved-view').click()
        play_button.click()
    expect(page.locator('.gm').last).to_contain_text('Justice by the Book')

    # The 25th custom world must not hide the oldest real campaign.
    page.evaluate("""() => {
        const key='irm-v1-customs', [old]=JSON.parse(localStorage.getItem(key));
        const fillers=Array.from({length:23},(_,i)=>({...old,id:'c-'+(i+1).toString(16).padStart(32,'0'),title:'Filler '+i}));
        localStorage.setItem(key,JSON.stringify([...fillers,old]));
    }""")
    page.get_by_role('button',name='Worlds',exact=True).click()
    page.reload()
    page.locator('#show-creator').click()
    page.locator('#create-adventure select[name=genre]').select_option('Fantasy')
    page.get_by_label('Setting',exact=True).fill('The Next Moon')
    page.get_by_label('Hero',exact=True).fill('Nia')
    page.get_by_role('button',name='Create adventure',exact=True).click()
    expect(page.locator('.gm').last).to_contain_text('The Next Moon')
    page.get_by_role('button',name='Worlds',exact=True).click()
    page.reload()
    expect(draft).to_have_count(0)
    page.locator('#saved-view').click()
    expect(play_button).to_be_visible()
    play_button.click()
    expect(page.locator('.sub')).to_contain_text('Turn 7')
    expect(page.locator('.gm').last).to_contain_text('Justice by the Book')

    guest = second.new_page()
    create(guest)
    send(guest, 'Ask Tess what my name is', 'You haven’t told me your name yet', 0)
    assert not errors, errors
    print('iPhone WebKit: custom creation, companion advice, travel, reload, 25th-card retention, and guest isolation passed')
