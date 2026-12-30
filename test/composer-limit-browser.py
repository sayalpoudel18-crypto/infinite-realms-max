"""Actual text insertion, no silent truncation, drafts, counts and exact sends."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','chromium')
with sync_playwright() as pw:
 opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
 if base.startswith('https://') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
 with getattr(pw,engine).launch(**opts) as b:
  for cfg in [{'viewport':{'width':1440,'height':900}},{**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}}]:
   if 'proxy' in opts:cfg['ignore_https_errors']=True
   c=b.new_context(**cfg);p=c.new_page();errors=[];network=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:network.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=h-fire',wait_until='commit',timeout=180000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub');send=p.locator('#send');count=p.locator('#composer-length');warn=p.locator('#composer-limit-warning');expect(f).to_be_enabled(timeout=120000)
   expect(count).to_have_text('0 / 2,500 characters')
   long='I want to consider my next move. '+('Keep this detail in my draft. '*90)+'DO NOT CHOOSE THE ENDING.'
   f.focus();p.keyboard.insert_text(long);expect(f).to_have_value(long);expect(count).to_have_text(f'{len(long):,} / 2,500 characters');expect(warn).to_contain_text('Too long');expect(send).to_be_disabled();expect(f).to_have_attribute('aria-invalid','true')
   old=gm.text_content();n=p.locator('.gm').count();f.press('Enter');expect(f).to_have_value(long);assert p.locator('.gm').count()==n and gm.text_content()==old;expect(sub).to_contain_text('Turn 0')
   p.reload(wait_until='commit',timeout=180000);expect(f).to_be_enabled(timeout=120000);expect(f).to_have_value(long);expect(warn).to_be_visible();expect(send).to_be_disabled()
   p.locator('#theme-toggle').click();expect(p.locator('html')).to_have_attribute('data-theme','light');expect(f).to_have_value(long);expect(warn).to_be_visible()
   p.get_by_role('button',name='Stats',exact=True).click();expect(gm).to_contain_text('HP:');expect(f).to_have_value(long);expect(send).to_be_disabled();expect(sub).to_contain_text('Turn 0')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   # Count uses the actual trimmed JS length, including surrogate pair emoji.
   f.fill('😀'*1250+'x');expect(count).to_have_text('2,501 / 2,500 characters');expect(send).to_be_disabled()
   f.fill('x'*2500);expect(count).to_have_text('2,500 / 2,500 characters');expect(send).to_be_enabled();expect(warn).to_have_text('');expect(f).to_have_attribute('aria-invalid','false')
   send.click();expect(f).to_have_value('');expect(p.locator('.you').last).to_contain_text('x'*2500);expect(count).to_have_text('0 / 2,500 characters');expect(sub).to_contain_text('Turn 0')
   f.fill('What is my sprit toot?');f.press('Enter');expect(gm).to_contain_text('Spirit root: Fire');expect(f).to_have_value('');expect(count).to_have_text('0 / 2,500 characters')
   f.fill(long);p.get_by_role('button',name='Clear message').click();expect(f).to_have_value('');expect(count).to_have_text('0 / 2,500 characters');expect(warn).to_have_text('')
   assert not errors and not network,(errors,network)
   print(engine,cfg['viewport'],'full inserted draft, reload, theme, quick action, no overflow send, exact boundary and clear passed',flush=True);c.close()
