"""Anonymous iPhone WebKit: look, map, travel, and clue inspection stay distinct."""
import os
from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=12000)

with sync_playwright() as pw, pw.webkit.launch() as browser:
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE + '/?play=t')
    box = page.get_by_role('textbox', name='Your message')
    story = page.locator('.gm').last

    def send(line, fragment, turn):
        expect(box).to_be_enabled()
        box.fill(line)
        page.get_by_role('button', name='Send', exact=True).click()
        expect(story).to_contain_text(fragment)
        expect(box).to_have_value('')
        expect(page.locator('.sub')).to_contain_text(f'Turn {turn}')

    send('Catch me up', 'No clues found yet', 0)
    send('What do I see?', 'Here: Warden Iri, Recruit Kade', 0)
    send('Show me the map', 'Places you can visit', 0)
    send('How do I get to the stairs?', 'Go to Stairwell Landing', 0)
    send('Search my bag near the interface', 'hasn’t uncovered a clue', 0)
    send('Read the interface log after I rest', 'Give the action on its own', 0)
    send('Observe the interface log', 'Ninety-nine earlier attempts', 1)
    send('Journey to the stairwell after I rest', 'No action taken', 1)
    send('Where am I?', 'You’re at Tower Lobby', 1)
    send('Journey to the stairwell', 'You arrive at Stairwell Landing', 2)
    page.reload()
    expect(page.locator('.sub')).to_contain_text('Turn 2')
    send('What can I see here?', 'A concrete landing', 2)
    expect(story).not_to_contain_text('Recruit Kade')
    send('Observe the tally marks', 'Tally marks in your handwriting', 3)
    send('Before we open the gate, go back', 'Nothing is queued', 3)
    send('Go back?', 'Your previous stop was Tower Lobby', 3)
    send('Go back', 'You arrive at Tower Lobby', 4)
    page.reload()
    send('Return to the last place', 'You arrive at Stairwell Landing', 5)
    send('What did I just find?', 'Tally marks in your handwriting', 5)
    expect(story).not_to_contain_text('Ninety-nine earlier attempts')
    send('Remind me what happened', '2 clues recorded', 5)
    expect(story).to_contain_text('Next:')
    # Named returns work outside the Tower too, including cultivation's short place names.
    for world,go,previous,back,next_stop in [
        ('p8','Go to the market','Farm Orchard','Head back to the farm','Morning Market'),
        ('h','Go to the archive','Testing Plaza','Head back to the plaza','Sect Archive'),
    ]:
        page.goto(BASE + '/?play='+world)
        send(go,'You arrive at '+next_stop,1)
        page.reload()
        send('Go back?', 'still at '+next_stop,1)
        expect(story).to_contain_text(previous)
        send(back+' after I rest','No action taken',1)
        send(back,previous,2)
        send('Go back','You arrive at '+next_stop,3)
    assert not errors, errors
    print('iPhone WebKit: guest map, surroundings, travel, saved location and targeted investigation passed')
