"""Real conventional HTTP failure: pending retry remains available when the next draft is overlength."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
engine=os.getenv('BROWSER','chromium')
with sync_playwright() as pw:
 opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
 with getattr(pw,engine).launch(**opts) as b:
  c=b.new_context(**(pw.devices['iPhone 13'] if engine=='webkit' else {'viewport':{'width':1440,'height':900}}));p=c.new_page();p.goto(base+'/?play=h-fire')
  f=p.locator('#msg');send=p.locator('#send');gm=p.locator('.gm').last;expect(f).to_be_enabled();calls=[]
  p.on('request',lambda r:calls.append(r.post_data_json) if r.url.endswith('/api/story') else None)
  p.route('**/api/story',lambda r:r.abort(),times=1)
  f.fill('Cultivate');send.click();expect(send).to_have_text('Retry send');expect(f).to_have_value('')
  long='x'*2600+'END';f.fill(long);expect(p.locator('#composer-limit-warning')).to_contain_text('Too long')
  expect(send).to_be_enabled();f.press('Enter');expect(p.locator('#choice-notice')).to_contain_text('Retry send');assert len(calls)==1;expect(f).to_have_value(long)
  with p.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as response:send.click()
  assert response.value.ok;expect(send).to_have_text('Send');expect(send).to_be_disabled();expect(f).to_have_value(long);expect(p.locator('.sub')).to_contain_text('Turn 1');assert calls[0]['requestId']==calls[1]['requestId']
  f.fill('What is my spirit root?');expect(send).to_be_enabled();send.click();expect(gm).to_contain_text('Spirit root: Fire');expect(f).to_have_value('')
  print(engine,'pending consent/retry preserved with overlength next draft and exactly one charge',flush=True);c.close()
