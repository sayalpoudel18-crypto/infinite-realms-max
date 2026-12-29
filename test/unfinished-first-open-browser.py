"""A never-confirmed new guest can finish opening; existing saves are never seeded."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
expect.set_options(timeout=10000)
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for ident in ('h','p14'):
        ctx=browser.new_context(**pw.devices['iPhone 13']);page=ctx.new_page()
        calls=[]
        def intercept(route):
            calls.append(route.request.post_data_json)
            if len(calls)==1:route.abort() # nothing reached server
            else:route.continue_()
        page.route('**/api/campaign',intercept)
        page.goto(base+'/?play='+ident)
        retry=page.get_by_role('button',name='Retry loading',exact=True)
        expect(retry).to_be_enabled()
        retry.click()
        finish=page.get_by_role('button',name='Finish starting this game',exact=True)
        expect(finish).to_be_visible()
        assert len(calls)==2 and calls[0]['key']==calls[1]['key']
        assert calls[0]['resumeOnly'] is False and calls[1]['resumeOnly'] is True
        page.reload() # marker should survive Safari reload without creating
        expect(finish).to_be_visible()
        assert calls[-1]['resumeOnly'] is True
        finish.click()
        expect(page.locator('.sub')).to_contain_text('Turn 0')
        assert calls[-1]['key']==calls[0]['key'] and calls[-1]['resumeOnly'] is False
        page.locator('.sug .pick').first.click()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        page.reload()
        expect(page.locator('.sub')).to_contain_text('Turn 1')
        # Simulate a previously opened playthrough missing from preview storage.
        page.unroute('**/api/campaign',intercept)
        missing=[]
        def missing_save(route):
            missing.append(route.request.post_data_json)
            route.fulfill(status=404,json={'error':'missing','missingCampaign':True})
        page.route('**/api/campaign',missing_save)
        page.reload()
        expect(page.get_by_role('alert')).to_contain_text('Nothing was restarted')
        expect(finish).to_have_count(0)
        expect(page.get_by_role('button',name='Start a separate playthrough')).to_be_visible()
        assert len(missing)==1 and missing[0]['resumeOnly'] is True
        ctx.close()
        print(ident+': interrupted new launch recovers; confirmed save never reopens as new',flush=True)
    ctx=browser.new_context(**pw.devices['iPhone 13']);first=ctx.new_page();calls=[]
    def block_first(route):
        calls.append(route.request.post_data_json)
        if len(calls)==1:route.abort()
        else:route.continue_()
    first.route('**/api/campaign',block_first)
    first.goto(base+'/?play=h')
    first.get_by_role('button',name='Retry loading',exact=True).click()
    finish=first.get_by_role('button',name='Finish starting this game',exact=True)
    expect(finish).to_be_visible()
    second=ctx.new_page();second.goto(base+'/?play=h')
    second.get_by_role('button',name='Finish starting this game',exact=True).click()
    expect(second.locator('.sub')).to_contain_text('Turn 0')
    second.locator('.sug .pick').first.click()
    expect(second.locator('.sub')).to_contain_text('Turn 1')
    finish.click() # stale button may only resume, not seed
    expect(first.locator('.sub')).to_contain_text('Turn 1')
    assert calls[-1]['resumeOnly'] is True
    ctx.close()
    print('iPhone WebKit: stale unfinished-start button resumes other tab’s confirmed progress.')
