"""Verify the real v0.9.31 Tower save format across a staged update."""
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
    with page.expect_response(lambda response: response.url.endswith('/api/story')) as reply:
        button.click()
    assert reply.value.ok
    expect(field).to_have_value('')
    return reply.value.json()


def notes(page):
    page.get_by_role('button', name='Game menu', exact=True).click()
    panel = page.locator('[data-panel="notes"]')
    if panel.get_attribute('open') is None:
        panel.locator('summary').click()
    return panel.locator('#my-notes')


def close(page):
    page.get_by_role('button', name='Close', exact=True).click()


with sync_playwright() as pw, pw.webkit.launch() as browser:
    ongoing = []
    for label, choice, finale in [
        ('gate', 'Open the door marked 0', 'door'),
        ('lobby', 'Confront Warden Iri', 'confront'),
        ('finished', 'Open the door marked 0', 'door'),
    ]:
        guest = browser.new_context(**pw.devices['iPhone 13'])
        assert guest.request.get(base + '/api/health').json()['version'] == old
        page = guest.new_page()
        page.goto(base + '/?play=t')
        for message in ['Read the interface log', 'Show Kade the attempt log',
                        'Go to Stairwell Landing', 'Inspect the stairwell wall',
                        'Go to Tower Lobby', 'Question Warden Iri',
                        'Go to Floor 2 Gate', 'Examine the seam in the Floor 2 gate']:
            before = send(page, message)['state']
        assert before['discovered'] == ['t1', 't2', 't3', 't4']
        assert before['towerLog'] == 'shared'
        assert 'cull' in before['sceneEvents']
        if label == 'lobby':
            before = send(page, 'Go to Tower Lobby')['state']
        if label == 'finished':
            before = send(page, choice)['state']
            assert before['ending']['id'] == finale
        memo = 'My independent Tower note: ' + label
        notes(page).fill(memo)
        close(page)
        ongoing.append((guest, page, before, memo, label, choice, finale))

    print('BEFORE_READY: original Tower saves at both finale locations and a completed run', flush=True)
    for _ in range(90):
        try:
            health = ongoing[0][0].request.get(base + '/api/health', timeout=2000)
            if health.ok and health.json()['version'] == target:
                break
        except Exception:
            pass
        time.sleep(1)
    else:
        raise AssertionError('staged build did not become available')

    for guest, page, prior, memo, label, choice, finale in ongoing:
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn ' + str(prior['turn']))
        expect(notes(page)).to_have_value(memo)
        close(page)
        resumed = send(page, 'Show my stats')['state']
        for field in ('clues', 'discovered', 'stats', 'turn', 'towerLog', 'sceneEvents',
                      'npcKnowledge', 'location', 'ending'):
            assert resumed.get(field) == prior.get(field), (label, field)
        if label == 'finished':
            expect(page.locator('.gm').get_by_text('The Door Marked Zero', exact=False).first).to_be_visible()
            guest.close()
            continue
        unrelated = 'Open the door to the stairwell' if label == 'gate' else 'Confront Kade about Warden Iri'
        assert send(page, unrelated)['state'] == resumed
        info = send(page, 'What happens if I open Door Zero?')
        assert 'go through alone' in info['narration']
        assert info['state'] == resumed
        after = send(page, choice)
        assert after['state']['ending']['id'] == finale
        assert after['state']['turn'] == resumed['turn'] + 1
        payoff = 'knock twice' if label == 'gate' else 'Show me where she stopped'
        expect(page.locator('.gm').last).to_contain_text(payoff)
        page.reload()
        expect(page.locator('.gm').last).to_contain_text(payoff)
        guest.close()
    print('iPhone WebKit: both old Tower saves kept their notes and clues; original endings and Kade payoffs survived.')
