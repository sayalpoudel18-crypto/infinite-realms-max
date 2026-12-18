"""Download exact private note text on iPhone WebKit, including after browser storage fails."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw, pw.webkit.launch() as browser:
    guest = browser.new_context(accept_downloads=True, **pw.devices['iPhone 13'])
    page = guest.new_page()
    page.goto(base + '/?play=h')
    page.get_by_role('button', name='Game menu', exact=True).click()
    notes = page.locator('[data-panel="notes"]')
    notes.locator('summary').click()
    field = notes.locator('textarea')
    button = notes.get_by_role('button', name='Download private notes', exact=True)
    expect(button).to_be_disabled(timeout=3000)
    page.evaluate("""() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key.startsWith('irm-v1-notes-')) throw new DOMException('Full', 'QuotaExceededError');
        return set.call(this, key, value);
      };
    }""")
    private = '\nLin’s secret: 火 and water. <Keep this private>\n  My next move…\n'
    requests = []
    page.on('request', lambda r: requests.append(r.url) if r.url.startswith(base + '/api/') else None)
    field.fill(private)
    expect(notes.locator('#notes-status')).to_contain_text('could not be saved')
    with page.expect_download() as obtained:
        button.click()
    download = obtained.value
    assert download.suggested_filename == 'infinite-realms-private-notes.txt'
    assert Path(download.path()).read_bytes() == private.encode('utf-8')
    expect(field).to_have_value(private)
    expect(notes.locator('#notes-status')).to_contain_text('could not be saved')
    assert not requests, requests
    page.locator('[data-panel="journal"] summary').click()
    with page.expect_download() as ordinary:
        page.get_by_role('button', name='Download story journal', exact=True).click()
    assert 'Lin’s secret' not in Path(ordinary.value.path()).read_text(encoding='utf-8')
    field.fill('')
    expect(button).to_be_disabled()
    guest.close()
    print('iPhone WebKit: exact unsaved note downloads locally; ordinary journal excludes it')
