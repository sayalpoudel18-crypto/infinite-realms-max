"""Play both endings of every public preset as independent mobile guests."""
import os

from playwright.sync_api import expect, sync_playwright

base = os.getenv('BASE_URL', 'http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=12000)

with sync_playwright() as pw, pw.webkit.launch() as browser:
    guests = [browser.new_context(**pw.devices['iPhone 13']) for _ in range(2)]
    pages = [guest.new_page() for guest in guests]
    catalog=guests[0].request.get(base+'/api/adventures').json()['worlds']
    assert len(catalog)==14
    for entry in catalog:
        world=entry['id']
        chosen = []
        for option, page in enumerate(pages):
            page.goto(f'{base}/?play={world}')
            expect(page.locator('.sub')).to_contain_text('Turn 0')
            buttons = page.locator('.sug .pick')
            current = {'clues': [], 'turn': 0}

            def tap(index):
                with page.expect_response(lambda r: r.url.endswith('/api/story')) as saved:
                    buttons.nth(index).click()
                assert saved.value.ok
                expect(page.get_by_role('button', name='Send', exact=True)).to_be_enabled()
                return saved.value.json()['state']

            if world=='p1':
                expect(page.locator('.gm').last).to_contain_text('second piano stool')
                page.get_by_role('button',name='Ask Mina about the letters',exact=True).click()
                expect(page.locator('.gm').last).to_contain_text('my duet partner stopped coming',ignore_case=True)
                page.reload()
                expect(page.locator('.sub')).to_contain_text('Turn 0')
                page.get_by_role('textbox',name='Your message').fill('Ask her why')
                with page.expect_response(lambda r: r.url.endswith('/api/story')) as followup:
                    page.get_by_role('button',name='Send',exact=True).click()
                assert followup.value.ok and followup.value.json()['state']['turn'] == 0
                expect(page.get_by_role('button', name='Send', exact=True)).to_be_enabled()
                expect(page.locator('.gm').last).to_contain_text('I don’t want a grand confession')
                expect(page.locator('.sub')).to_contain_text('Turn 0')
            if world=='p8':
                expect(page.locator('.gm').last).to_contain_text('fox named Nuri')
                page.get_by_role('button',name='Ask Nuri about the frost',exact=True).click()
                expect(page.locator('.gm').last).to_contain_text('leave the smallest one')
                page.reload()
                page.get_by_role('textbox',name='Your message').fill('Ask him why')
                with page.expect_response(lambda r: r.url.endswith('/api/story')) as followup:
                    page.get_by_role('button',name='Send',exact=True).click()
                assert followup.value.ok and followup.value.json()['state']['turn'] == 0
                expect(page.locator('.gm').last).to_contain_text('look after her tree')
                expect(page.get_by_role('textbox',name='Your message')).to_have_value('')
            if world=='p14':
                expect(page.locator('.gm').last).to_contain_text('misses the third')
                page.get_by_role('button',name='Ask Wynn about the whistle',exact=True).click()
                expect(page.locator('.gm').last).to_contain_text('Don’t whistle it back')
                page.reload()
                page.get_by_role('textbox',name='Your message').fill('Ask them why')
                with page.expect_response(lambda r: r.url.endswith('/api/story')) as followup:
                    page.get_by_role('button',name='Send',exact=True).click()
                assert followup.value.ok and followup.value.json()['state']['turn'] == 0
                expect(page.get_by_role('button', name='Send', exact=True)).to_be_enabled()
                expect(page.locator('.gm').last).to_contain_text('finish the tune')
                expect(page.locator('.sub')).to_contain_text('Turn 0')
            for _ in range(8):
                if len(current['clues']) == 4:
                    break
                last_turn = current['turn']
                current = tap(0)
                assert current['turn'] == last_turn + 1 and 'ending' not in current, (world, option, last_turn, current['turn'])
            assert len(current['clues']) == 4, world
            if world=='p6' and option==0:
                expect(buttons.first).to_have_text('Go to Training Floor')
                current=tap(0)
                assert 'ending' not in current
            choice=buttons.nth(option).inner_text()
            before=current
            for probe in (choice+'?',choice+' after I rest',choice+' and then Rest'):
                field=page.get_by_role('textbox',name='Your message')
                field.fill(probe)
                with page.expect_response(lambda r:r.url.endswith('/api/story')) as sent:
                    page.get_by_role('button',name='Send',exact=True).click()
                assert sent.value.ok
                assert sent.value.json()['state']==before,(world,option,probe)
                expect(field).to_have_value('')
            ending = tap(option)['ending']
            assert ending['id'] == ('a', 'b')[option], world
            if world=='p8':
                expect(page.locator('.gm').last).to_contain_text(
                    'seed in the wool has frozen' if option==0 else 'three farmers carry a sack each')
            if world=='p14':
                expect(page.locator('.gm').last).to_contain_text(
                    'wish we still had the journal' if option==0 else 'outside as proof')
            chosen.append(ending['title'])
            page.reload()
            expect(page.locator('.gm').last).to_contain_text(ending['title'])
        assert chosen[0] != chosen[1], world
        expect(pages[0].locator('.gm').last).to_contain_text(chosen[0])
        for page in pages:
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), world
        print(entry['title']+': both endings, non-committing questions, reload, and independent guests passed',flush=True)
    for guest in guests:
        guest.close()
    print('iPhone WebKit: all 28 public preset endings passed; guest progress stayed separate')
