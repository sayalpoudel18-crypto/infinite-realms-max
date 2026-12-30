"""Verify mobile layout, blocked tab storage, exact download and save retry."""
from playwright.sync_api import sync_playwright,expect
import os
with sync_playwright() as pw:
 for engine in [os.getenv('BROWSER','chromium')]:
  kw={'executable_path':os.environ['CHROMIUM_PATH']} if engine=='chromium' else {}
  with getattr(pw,engine).launch(**kw) as b:
   c=b.new_context(**{**pw.devices['iPhone 13'],'viewport':{'width':320,'height':568},'screen':{'width':320,'height':568}},accept_downloads=True);p=c.new_page();p.goto(os.getenv('BASE_URL','http://127.0.0.1:3139').rstrip('/')+'/?play=h-fire');f=p.locator('#msg');expect(f).to_be_enabled()
   for theme in ['dark','light']:
    if theme=='light':p.locator('#theme-toggle').click()
    for text in ['', 'x'*2758]:
     f.fill(text)
     print(engine,theme,len(text),'field',f.bounding_box(),'count',p.locator('#composer-length').bounding_box(),'send',p.locator('#send').bounding_box(),'viewport scroll',p.evaluate('({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight})'),flush=True)
     assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   # Actual storage write failure retains full oversized input and downloads exact text.
   p.evaluate("""()=>{const real=Storage.prototype.setItem;window.oldSet=real;Storage.prototype.setItem=function(k,v){if(k.startsWith('irm-v1-draft-'))throw new DOMException('Blocked','QuotaExceededError');return real.call(this,k,v)}}""")
   long='x'*2758+'TAIL';f.fill(long);expect(p.locator('#composer-storage-status')).to_contain_text('could not be saved');expect(f).to_have_value(long)
   with p.expect_download() as dl:p.locator('#download-composer-text').click()
   assert dl.value.path().read_text()=='Unsent draft:\n'+long
   p.evaluate('()=>Storage.prototype.setItem=window.oldSet');p.locator('#retry-composer-storage').click();expect(p.locator('#composer-storage-status')).to_have_text('')
   p.reload();expect(f).to_be_enabled();expect(f).to_have_value(long);expect(p.locator('#send')).to_be_disabled()
   print(engine,'full overlength draft downloaded during blocked storage and recovered on retry',flush=True)
