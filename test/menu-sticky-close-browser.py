"""Touch players can always close a deeply scrolled game menu."""
import os
from playwright.sync_api import expect,sync_playwright
base=os.getenv('BASE_URL','http://127.0.0.1:3134').rstrip('/')
with sync_playwright() as pw,pw.webkit.launch() as browser:
    for viewport in [{'width':320,'height':568},{'width':390,'height':844}]:
        context=browser.new_context(**{**pw.devices['iPhone 13'],'viewport':viewport})
        page=context.new_page();page.goto(base+'/?play=h-fire')
        field=page.get_by_role('textbox',name='Your message')
        expect(field).to_be_enabled()
        field.fill('Inspect the prism later')
        menu=page.get_by_role('button',name='Game menu',exact=True)
        menu.click()
        tools=page.get_by_role('dialog',name='Game menu')
        close=tools.get_by_role('button',name='Close',exact=True)
        tools.locator('[data-panel="cultivation"] summary').click()
        tools.locator('[data-panel="reading"] summary').click()
        tools.locator('[data-panel="notes"] summary').click()
        notes=tools.get_by_role('textbox',name='Saved on this device. Never sent to the game.')
        notes.fill('A private clue')
        tools.evaluate('(e)=>e.scrollTop=e.scrollHeight')
        assert tools.evaluate('(e)=>e.scrollTop')>100
        close.focus()
        page.keyboard.press('Tab')
        assert page.evaluate('''() => {
          const a=document.activeElement, h=document.querySelector('.tools-heading');
          return a.matches('summary') && a.getBoundingClientRect().top >= h.getBoundingClientRect().bottom;
        }'''), 'keyboard focus must not sit underneath the header'
        tools.evaluate('(e)=>e.scrollTop=e.scrollHeight')
        box=close.bounding_box()
        print(viewport,'close box',box, 'scroll',tools.evaluate('(e)=>e.scrollTop'),flush=True)
        assert box and box['y']>=0 and box['y']+box['height']<=viewport['height']
        # It must be hit-testable without Playwright auto-scrolling the menu.
        assert close.evaluate('(e)=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}')
        page.touchscreen.tap(box['x']+box['width']/2,box['y']+box['height']/2)
        expect(tools).to_have_count(0)
        expect(field).to_have_value('Inspect the prism later')
        menu.click()
        expect(close).to_be_focused()
        page.keyboard.press('Escape')
        expect(menu).to_be_focused()
        page.reload()
        expect(field).to_have_value('Inspect the prism later')
        menu.click()
        if tools.locator('[data-panel="notes"]').get_attribute('open') is None:tools.locator('[data-panel="notes"] summary').click()
        expect(notes).to_have_value('A private clue')
        context.close()
print('iPhone WebKit: sticky close at deep scroll, touch dismissal, keyboard and separate notes/draft survive reload')
