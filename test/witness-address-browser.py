"""Guest on iPhone: mentioning the witness is not the same as speaking to them."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    ctx = browser.new_context(**pw.devices['iPhone 13'])
    page = ctx.new_page()
    page.goto(base + '/?play=p2')
    field = page.get_by_role('textbox', name='Your message')
    gm = page.locator('.gm').last

    def send(line=None):
        button = page.locator('.sug .pick').first
        if line:
            field.fill(line)
            button = page.get_by_role('button', name='Send', exact=True)
        with page.expect_response(lambda r: r.url.endswith('/api/story')) as result:
            button.click()
        assert result.value.ok
        expect(field).to_have_value('')
        return result.value.json()['state']

    for _ in range(3):
        state = send()
    assert len(state['clues']) == 2 and state['turn'] == 3
    assert send('Ask Theo whether Librarian Noor knows about the letters')['clues'] == state['clues']
    expect(gm).to_contain_text('Theo')
    assert send('Ask Noor or Theo about the letters')['clues'] == state['clues']
    assert send('Tell Noor I lost the letters')['clues'] == state['clues']
    expect(gm).to_contain_text('Noor')
    page.reload()
    state = send('Ask them who wrote the letters')
    assert len(state['clues']) == 3 and state['turn'] == 4
    expect(gm).to_contain_text('Noor holds the letter')
    print('iPhone WebKit: only the addressed witness answers the lead, including a pronoun after reload')
