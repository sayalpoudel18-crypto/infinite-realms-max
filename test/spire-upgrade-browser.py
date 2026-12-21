"""Switch an older server to a staged build while two iPhone guests keep playing."""
import os
import time
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3137').rstrip('/')
old = os.getenv('OLD_VERSION', '0.9.31')
target = os.environ['TARGET_VERSION']
assert old != target


def send(page, line=None):
    field = page.get_by_role('textbox', name='Your message')
    expect(field).to_be_enabled()
    button = page.locator('.sug .pick').first
    if line:
        field.fill(line)
        button = page.get_by_role('button', name='Send', exact=True)
    with page.expect_response(lambda r: r.url.endswith('/api/story')) as got:
        button.click()
    assert got.value.ok
    expect(field).to_have_value('')
    return got.value.json()


def notes(page):
    page.get_by_role('button', name='Game menu', exact=True).click()
    panel = page.locator('[data-panel="notes"]')
    if panel.get_attribute('open') is None:
        panel.locator('summary').click()
    return panel.locator('#my-notes')


def close_menu(page):
    page.get_by_role('button', name='Close', exact=True).click()


with sync_playwright() as pw, pw.webkit.launch() as browser:
    runs = []
    for branch, choice, payoff in [
        ('a', 'Challenge Rank-One Hunter Kael on the Training Floor', 'other names are still missing'),
        ('b', 'File the results with the council', 'The first bell rings without you'),
    ]:
        guest = browser.new_context(**pw.devices['iPhone 13'])
        assert guest.request.get(base + '/api/health').json()['version'] == old
        page = guest.new_page()
        page.goto(base + '/?play=p5')
        for _ in range(4):
            before = send(page)['state']
        assert before['turn'] == 4 and len(before['clues']) == 3, before
        assert 'only Rank-One Hunter Kael has the key' in before['clues'][2]
        private = 'My Spire note, run ' + branch
        notes(page).fill(private)
        close_menu(page)
        runs.append((guest, page, before, private, branch, choice, payoff))
    finished=browser.new_context(**pw.devices['iPhone 13'])
    old_page=finished.new_page()
    old_page.goto(base+'/?play=p5')
    for _ in range(6):
        complete=send(old_page)['state']
    assert len(complete['clues'])==4
    old_ending=send(old_page,'Challenge Rank-One Hunter Kael on the Training Floor')['state']['ending']
    assert old_ending['title']=='Rank Restored'
    print('BEFORE_READY: two older Spire guests have the original witness statement and different notes', flush=True)

    for _ in range(90):
        try:
            health = runs[0][0].request.get(base + '/api/health', timeout=2000)
            if health.ok and health.json()['version'] == target:
                break
        except Exception:
            pass
        time.sleep(1)
    else:
        raise AssertionError('new build did not become available')

    old_page.reload()
    expect(old_page.locator('.gm').last).to_contain_text(old_ending['title'])
    still_done=send(old_page,'Show my stats')['state']['ending']
    assert still_done==old_ending
    finished.close()

    for guest, page, before, private, branch, choice, payoff in runs:
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Training Floor · Turn 4')
        expect(notes(page)).to_have_value(private)
        close_menu(page)
        recalled = send(page, 'Ask Porter Ash what they saw')
        assert before['clues'][2] in recalled['narration']
        # v0.9.31 returns the room ID for presets; newer builds display its name.
        assert before['location'] in ('l2', 'Training Floor')
        assert recalled['state']['location'] == 'Training Floor'
        for key in ('clues', 'stats', 'turn'):
            assert recalled['state'][key] == before[key], key
        assert send(page)['state']['location'] == 'Vault'
        ready = send(page)['state']
        assert ready['clues'][:3] == before['clues'] and len(ready['clues']) == 4
        assert send(page, choice + '?')['state'] == ready
        ending = send(page, choice)
        assert ending['state']['ending']['id'] == branch
        assert payoff in ending['narration']
        page.reload()
        expect(page.locator('.gm').last).to_contain_text(payoff)
        guest.close()

print('iPhone WebKit: two active saves kept clues and notes, and the prior ending stayed unchanged')
