"""A delayed transfer must not download or erase a changed passphrase after cancel."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    ctx=browser.new_context(accept_downloads=True,**pw.devices['iPhone 13'])
    page=ctx.new_page()
    page.goto(base+'/?play=h')
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    page.get_by_role('button',name='Investigate my spirit roots',exact=True).click()
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    page.evaluate("""() => {
      const real=SubtleCrypto.prototype.encrypt;
      window.irTransfers=[];
      SubtleCrypto.prototype.encrypt=function(...args){
        return new Promise((resolve,reject)=>{
          window.irTransfers.push(()=>real.apply(this,args).then(resolve,reject));
        });
      };
    }""")
    downloads=[]
    page.on('download',lambda d:downloads.append(d))
    menu=page.get_by_role('button',name='Game menu',exact=True)
    panel=page.locator('[data-panel="backup"]')
    phrase=page.get_by_label('New transfer passphrase',exact=True)
    button=page.get_by_role('button',name='Download encrypted transfer file',exact=True)
    def show():
        if menu.get_attribute('aria-expanded')!='true': menu.click()
        if panel.get_attribute('open') is None: panel.locator('summary').click()
    def start(value,count):
        show(); phrase.fill(value); button.click()
        for _ in range(100):
            if page.evaluate('() => window.irTransfers.length')==count: break
            page.wait_for_timeout(50)
        else: raise AssertionError('Encryption not started')
    def release(i):
        page.evaluate(f'window.irTransfers[{i}]()')
        page.wait_for_timeout(500)
    first='first obsolete transfer phrase'
    second='second current transfer phrase'
    start(first,1)
    phrase.fill(second)
    expect(button).to_be_enabled()
    expect(page.locator('#backup-status')).to_contain_text('Passphrase changed')
    start(second,2)
    release(0)
    assert not downloads,'Changed passphrase caused an obsolete download'
    expect(phrase).to_have_value(second)
    expect(button).to_be_disabled()
    expect(page.locator('#backup-status')).to_contain_text('Encrypting')
    page.get_by_role('button',name='Close',exact=True).click()
    show()
    release(1)
    assert not downloads,'Closing and reopening the menu completed a cancelled transfer'
    expect(button).to_be_enabled()
    start(second,3)
    panel.locator('summary').click()
    panel.locator('summary').click()
    release(2)
    assert not downloads,'Collapsing the transfer panel completed a cancelled transfer'
    expect(button).to_be_enabled()
    start(second,4)
    page.get_by_role('button',name='Close',exact=True).click()
    page.get_by_role('button',name='Worlds',exact=True).click()
    page.get_by_role('button',name='Play The Hundredth Floor',exact=True).click()
    expect(page.locator('.sub')).to_contain_text('Turn 0')
    release(3)
    assert not downloads,'A departed story unexpectedly downloaded a transfer'
    page.get_by_role('button',name='Worlds',exact=True).click()
    page.get_by_role('button',name='Continue Path of the Hollow Star',exact=True).click()
    expect(page.locator('.sub')).to_contain_text('Turn 1')
    start(second,5)
    with page.expect_download() as got:
        page.evaluate('window.irTransfers[4]()')
    data=Path(got.value.path()).read_bytes()
    expect(phrase).to_have_value('')
    expect(page.locator('#backup-status')).to_contain_text('Download requested')
    assert len(downloads)==1
    target=browser.new_context(**pw.devices['iPhone 13'])
    new=target.new_page(); new.goto(base)
    new.get_by_role('button',name='Open transferred save',exact=True).click()
    new.get_by_label('Encrypted save file').set_input_files({'name':'infinite-realms-save.json','mimeType':'application/json','buffer':data})
    new.get_by_label('File passphrase',exact=True).fill(second)
    new.get_by_role('button',name='Open playthrough',exact=True).click()
    expect(new.locator('.sub')).to_contain_text('Turn 1')
    expect(new.locator('.gm').last).to_contain_text('star-shaped fracture')
    target.close(); ctx.close()
print('iPhone WebKit: changed passphrase, menu/panel cancellation and switched story never download stale transfers; explicit retry restores')
