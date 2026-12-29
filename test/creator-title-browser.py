"""Guest creation, title/setting separation, draft, saved games and duplicate protection."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright

base=os.environ.get('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.environ.get('BROWSER','webkit')
hosted=base.startswith('https:')
with sync_playwright() as pw, TemporaryDirectory() as d:
    opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
    if hosted and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
    with getattr(pw,engine).launch(**opts) as browser:
        profile=dict(pw.devices['iPhone 13']) if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
        if hosted and os.getenv('HTTPS_PROXY'):profile['ignore_https_errors']=True
        context=browser.new_context(**profile,accept_downloads=True)
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base,wait_until='domcontentloaded',timeout=60000)
        expect(page.get_by_text('Browser-only playtest · v0.9.134-local.2',exact=True)).to_be_visible()
        button=lambda label:page.get_by_role('button',name=label,exact=True)
        field=lambda label:page.get_by_label(label,exact=True)
        title='The Bell Beneath the Waves'; setting='The drowned city of Vael'
        def setup(name):
            button('New game').click()
            page.locator('#create-adventure select[name=genre]').select_option('Fantasy')
            field('Title (optional)').fill(name);field('Setting').fill(setting);field('Hero').fill('Ren')
            field('Companion (optional)').fill('Iris');field('Goal (optional)').fill('Find my lost sister')
        setup(title)
        button('New game').click();button('New game').click()
        expect(field('Title (optional)')).to_have_value(title)
        page.reload(wait_until='domcontentloaded',timeout=90000);button('New game').click()
        expect(field('Title (optional)')).to_have_value(title)
        expect(field('Setting')).to_have_value(setting)
        button('Create adventure').click()
        expect(page.locator('#story-heading')).to_have_text(title,timeout=30000)
        expect(page.locator('.gm').last).to_contain_text(setting)
        expect(page.locator('.gm').last).to_contain_text('Find my lost sister')
        button('Search the stalls in the Market Square').click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        expect(field('Your message')).to_have_value('')
        if engine=='webkit':button('Game menu').click()
        backup=page.locator('[data-panel="backup"]');backup.locator('summary').click()
        backup.get_by_label('New transfer passphrase').fill('creator-title-passphrase')
        with page.expect_download(timeout=30000) as dl:backup.get_by_role('button',name='Download encrypted backup',exact=True).click()
        path=Path(d)/'titled-save.json';dl.value.save_as(path)
        assert title not in path.read_text()
        if engine=='webkit':button('Close').click()
        button('Worlds').click();button('Your games').click()
        card=page.locator('.card').filter(has=page.get_by_role('heading',name=title,exact=True))
        expect(card).to_have_count(1);expect(card).to_contain_text(setting)
        expect(card).not_to_contain_text('Your longer-term aim')
        button('Continue '+title).click();expect(page.locator('.sub')).to_contain_text('Turn 1')
        button('Worlds').click();setup(title);button('Create adventure').click()
        expect(button('Continue existing playthrough')).to_be_visible()
        button('Continue existing playthrough').click();expect(page.locator('.sub')).to_contain_text('Turn 1')
        button('Worlds').click();setup('A second tale');button('Create adventure').click()
        expect(page.locator('#story-heading')).to_have_text('A second tale')
        expect(page.locator('.sub')).to_contain_text('Turn 0')
        button('Worlds').click()
        if button('Your games').is_visible():button('Your games').click()
        expect(button('Continue '+title)).to_be_visible();expect(button('Continue A second tale')).to_be_visible()
        # The title is optional; older and unnamed creations keep the setting title.
        setup('');button('Create adventure').click();expect(page.locator('#story-heading')).to_have_text(setting)
        button('Worlds').click()
        # Fresh browser restores the same titled story and turn, not a different world.
        fresh=browser.new_context(**profile);q=fresh.new_page();q.goto(base,wait_until='domcontentloaded',timeout=60000)
        q.get_by_role('button',name='Restore local backup',exact=True).click()
        form=q.locator('#restore-campaign');form.locator('input[type=file]').set_input_files(path)
        form.get_by_label('File passphrase').fill('creator-title-passphrase');form.get_by_role('button',name='Open playthrough').click()
        expect(q.locator('#story-heading')).to_contain_text(title,timeout=30000)
        expect(q.locator('.sub')).to_contain_text('Turn 1');expect(q.get_by_label('Your message')).to_have_value('')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors,errors
        print(engine,'custom title draft, independent titles, duplicate resume, blank title, concise card, encrypted titled restore passed',flush=True)
        fresh.close();context.close()
