"""Fresh player typed goals, actual dice outcome, two narrative endings, saved rehearsal."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')
engine=os.getenv('BROWSER','chromium')
with sync_playwright() as pw:
 opts={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
 if base.startswith('https://') and os.getenv('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
 with getattr(pw,engine).launch(**opts) as b:
  cfg={**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}} if engine=='webkit' else {'viewport':{'width':1440,'height':900}}
  if 'proxy' in opts:cfg['ignore_https_errors']=True
  outcomes=[]
  for route in ['Keep our slot and dance with Theo','Ask for a fair redraw']:
   c=b.new_context(**cfg);p=c.new_page();errors=[];api=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:api.append(r.url) if r.url.startswith(base+'/api/') else None)
   p.goto(base+'/?play=p2',wait_until='domcontentloaded',timeout=60000)
   f=p.locator('#msg');gm=p.locator('.gm').last;sub=p.locator('.sub')
   expect(f).to_be_enabled(timeout=30000)
   def ask(line,answer):
    before=sub.text_content()
    f.fill(line);p.locator('#send').click();expect(gm).to_contain_text(answer,timeout=30000)
    expect(f).to_be_enabled(timeout=30000);expect(f).to_have_value('');expect(sub).to_have_text(before)
   ask('Why is Theo upset?','impress the judges')
   ask('What is on the letter?','No author has been established')
   ask('Can I apologize to Theo?','one turn, no energy')
   ask('Did I apologize to Theo?','No apology to Theo is recorded')
   ask('Can I practice dancing with Theo?','check the letter first')
   ask('Practice dancing with Theo','check the letter first')
   ask('What happens if we lose?','month in the rehearsal hall')
   ask('Tell Theo my name is Hana','Hana')
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Ask Theo what my name is','You told me your name is Hana')
   # Use a real first suggested clue only after attempting plain language.
   p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn 1',timeout=30000)
   f.fill('Apologize to Theo');p.locator('#send').click();expect(sub).to_contain_text('Turn 2',timeout=30000)
   expect(gm).to_contain_text('Apology shared');expect(f).to_have_value('')
   ask('Apologize to Theo','already apologized')
   ask('Did Theo forgive me?','not a promise to forgive everything')
   ask('Recap the story','You apologized to Theo')
   ask('Can I practice dancing with Theo?','60%')
   f.fill('Practice dancing with Theo');p.locator('#send').click();expect(sub).to_contain_text('Turn 3',timeout=30000)
   expect(gm).to_contain_text('−3 energy');success='Clean rehearsal' in gm.inner_text();outcomes.append('clean' if success else 'miss')
   ask('Show my stats','Energy: 97/100')
   if not success:
    f.fill('Try the dance again');p.locator('#send').click();expect(sub).to_contain_text('Turn 4',timeout=30000);expect(gm).to_contain_text('−3 energy')
    success='Clean rehearsal' in gm.inner_text();outcomes.append('clean' if success else 'miss')
    start=5
   else:
    ask('Try the dance again','already completed');start=4
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('Review my rehearsal record','clean rehearsal achieved' if success else 'no clean rehearsal yet')
   for i in range(start,12):
    if p.locator('#action-choices .pick').first.inner_text()=='Keep our slot and dance with Theo':break
    p.locator('#action-choices .pick').first.click();expect(sub).to_contain_text('Turn '+str(i),timeout=30000)
   ask('Can I refuse to compete?','No choice has been made')
   p.locator('#action-choices .pick').filter(has_text=route).click()
   expect(gm).to_contain_text('key to the rehearsal hall' if route.startswith('Keep') else 'Nobody keeps score',timeout=30000)
   p.reload(wait_until='domcontentloaded',timeout=90000);expect(f).to_be_enabled(timeout=30000)
   ask('What happens if we lose?','won the rehearsal hall key' if route.startswith('Keep') else 'no one won the hall key')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not errors and not api,(errors,api);c.close()
  print(engine,'actual typed goals and retry, outcomes',outcomes,'both endings, recall; no API network traffic',flush=True)
