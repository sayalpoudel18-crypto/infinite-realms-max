"""Actual iPhone guest with two overlapping character aliases, optionally across v0.9.31 upgrade."""
import os,time
from playwright.sync_api import expect,sync_playwright
base=os.environ.get('BASE_URL','http://127.0.0.1:3134').rstrip('/')
upgrade=os.environ.get('VERIFY_UPGRADE')=='1'
with sync_playwright() as pw,pw.webkit.launch() as browser:
    guest=browser.new_context(**pw.devices['iPhone 13']);page=guest.new_page()
    page.goto(base)
    btn=lambda name:page.get_by_role('button',name=name,exact=True)
    btn('New game').click()
    page.locator('#create-adventure select[name=genre]').select_option('Isekai')
    page.get_by_label('Setting',exact=True).fill('Silver Gate 3')
    page.get_by_label('Hero',exact=True).fill('Aster')
    page.get_by_label('Companion (optional)').fill('Pera')
    btn('Create adventure').click()
    field=page.get_by_role('textbox',name='Your message');expect(field).to_be_enabled()
    def send(line):
        expect(field).to_be_enabled();field.fill(line)
        with page.expect_response(lambda r:r.url.endswith('/api/story') and r.request.method=='POST') as got:btn('Send').click()
        assert got.value.ok,(line,got.value.status)
        expect(field).to_have_value('')
        return got.value.json()
    if upgrade:
        d=send('Tell Pera my name is Arin')
        assert 'Arin' in d['narration']
        d=send('Go to Guild Hall');assert d['state']['location'] in ('Guild Hall','l2')
        d=send('Tell Guildmaster Pera my name is Briar')
        assert 'Briar' in d['narration']
        old=d['state'];assert old['characterMemory']['facts']['actor:Pera']['name']=='Arin'
        assert old['characterMemory']['facts']['actor:Guildmaster Pera']['name']=='Briar'
        world=page.evaluate("JSON.parse(localStorage.getItem('irm-v1-customs'))[0].id")
        save_key=page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)
        assert save_key
        print('BEFORE_READY',flush=True)
        for i in range(120):
            try:
                if guest.request.get(base+'/api/health',timeout=2000).json()['version']==os.environ['TARGET_VERSION']:break
            except Exception:pass
            time.sleep(1)
        else:raise AssertionError('No upgrade')
        page.goto(base);btn('Your games').click();btn('Continue Silver Gate 3').click()
        expect(field).to_be_enabled()
        assert page.evaluate("id=>localStorage.getItem('irm-v1-key-'+id)",world)==save_key
        d=send('Ask Pera what my name is')
        assert 'Who do you mean' in d['narration']
        for key in ['stats','clues','turn','progression','quests','memory','characterMemory']:
            assert d['state'].get(key)==old.get(key),key
    else:
        d=send('Go to Guild Hall');before=d['state']
        for line in ['Tell Pera my name is Arin','Ask Pera what my name is','Talk to Pera']:
            d=send(line);assert 'Who do you mean' in d['narration'] and d['state']==before
        d=send('Tell my companion my name is Arin');assert 'Arin' in d['narration']
        d=send('Tell Guildmaster Pera my name is Briar');assert 'Briar' in d['narration']
    d=send('Tell my companion my goal is to help Guildmaster Pera')
    assert d['state']['characterMemory']['facts']['actor:Pera']['goal']=='help Guildmaster Pera'
    d=send('Ask my companion what my name is');assert 'name is Arin' in d['narration']
    d=send('Ask the guild contact what my name is');assert 'name is Briar' in d['narration']
    before=d['state'];page.reload();expect(field).to_be_enabled()
    d=send('Ask Pera what my name is');assert d['state']==before
    assert 'Who do you mean' in d['narration']
    d=send('Ask them what my name is');assert 'name is Briar' in d['narration']
    d=send('Tell Pera to forget my name');assert 'Who do you mean' in d['narration']
    d=send('Tell my companion to forget my name')
    assert d['state']['characterMemory']['facts']['actor:Pera']=={'goal':'help Guildmaster Pera'}
    assert d['state']['characterMemory']['facts']['actor:Guildmaster Pera']=={'name':'Briar'}
    page.reload();expect(field).to_be_enabled()
    d=send('Ask my companion what my name is');assert 'haven’t told me your name' in d['narration']
    d=send('Ask Guildmaster Pera what my name is');assert 'name is Briar' in d['narration']
    assert d['state']['turn']==1 and not d['state']['clues']
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    guest.close()
print('Actual guest memory ambiguity, explicit role and full name, reload and individual deletion passed'+(' after .31 upgrade' if upgrade else ''),flush=True)
