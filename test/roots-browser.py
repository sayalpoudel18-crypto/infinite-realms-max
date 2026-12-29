"""A fresh synthetic guest tries roots and memory, then confirms deletion and starts fresh."""
import os
from urllib.parse import urlsplit, unquote
from playwright.sync_api import expect, sync_playwright

BASE=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
ENGINE=os.getenv('BROWSER','chromium')
expect.set_options(timeout=20_000)
def options():
    u=urlsplit(os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or '') if BASE.startswith('https:') else urlsplit('')
    if not u.hostname: return {}
    p={'server':f'{u.scheme}://{u.hostname}:{u.port}'}
    if u.username: p.update(username=unquote(u.username),password=unquote(u.password or ''))
    return {'proxy':p}

def run(browser,device):
    guest=browser.new_context(ignore_https_errors=BASE.startswith('https:'),**device)
    page=guest.new_page()
    errors=[]; page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(BASE)
    page.get_by_role('button',name='Choose a spirit root',exact=True).click()
    page.get_by_role('button',name='Start: Fire and Water · Normal Grade',exact=True).click()
    expect(page.locator('.gm').last).to_contain_text('Fire and Water, Normal Grade')
    def say(text,result,turn):
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        field.fill(text)
        page.get_by_role('button',name='Send',exact=True).click()
        expect(page.locator('.gm').last).to_contain_text(result)
        expect(page.locator('.sub')).to_contain_text(f'Turn {turn}')
    say("What's my sprit root",'Fire and Water · Normal Grade',0)
    say('Tell Lin my name is Arin','Arin. I’ll remember',0)
    say('Ask Lin what my name is','your name is Arin',0)
    say('What’s my power level?','Level 1 · Power 10',0)
    mobile=device.get('is_mobile',False)
    if mobile: page.get_by_role('button',name='Game menu',exact=True).click()
    page.locator('[data-panel="cultivation"] summary').click()
    expect(page.locator('[data-panel="cultivation"]')).to_contain_text('Steam Spiral')
    page.get_by_role('button',name='Use Ember Thread',exact=True).click()
    expect(page.locator('.gm').last).to_contain_text('You gain 2 XP')
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    page.reload()
    expect(page.locator('#story-heading')).to_have_text('Path of the Twin Current')
    say('Greet Examiner Lin','Good to see you again, Arin',1)
    if mobile: page.get_by_role('button',name='Game menu',exact=True).click()
    page.locator('[data-panel="memory"] summary').click()
    expect(page.locator('[data-panel="memory"]')).to_contain_text('name: Arin')
    page.locator('[data-panel="delete"] summary').click()
    page.get_by_label('Type DELETE to confirm').fill('no')
    page.get_by_role('button',name='Delete playthrough',exact=True).click()
    expect(page.locator('#delete-status')).to_contain_text('Nothing was deleted')
    page.get_by_label('Type DELETE to confirm').fill('DELETE')
    page.get_by_role('button',name='Delete playthrough',exact=True).click()
    expect(page.locator('#storage-status')).to_contain_text('Playthrough deleted')
    if not page.get_by_role('button',name='Start: Fire and Water · Normal Grade',exact=True).is_visible():
        page.get_by_role('button',name='Choose a spirit root',exact=True).click()
    page.get_by_role('button',name='Start: Fire and Water · Normal Grade',exact=True).click()
    say('Ask Lin what my name is','haven’t told me your name',0)
    assert not errors,errors
    guest.close()

with sync_playwright() as p:
    b=p.webkit.launch(**options()) if ENGINE=='webkit' else p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None,**options())
    try:
        run(b,p.devices['iPhone 13'] if ENGINE=='webkit' else {'viewport':{'width':1440,'height':900}})
        print(f'{ENGINE}: root typo, action cost, memory after reload, protected deletion, and fresh start passed')
    finally:
        b.close()
