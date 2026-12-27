"""Run the same interaction tests on a staged project subpath and the published site."""
import argparse
import subprocess
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import sys
import tempfile
from threading import Thread
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path(__file__).resolve().parent))
from release import WEB, ROOT, get


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def check(browser,url,w,h,out):
    errors=[]
    seen=set()

    def open_page():
        page=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<=390)
        page.set_default_timeout(10000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type in ('warning','error') else None)
        page.on('requestfailed',lambda r:errors.append(r.url) if r.failure!='net::ERR_ABORTED' else None)
        page.on('response',lambda r:seen.add(r.url) if r.ok or r.status==304 else errors.append(str(r.status)))
        return page,page.locator

    page,L=open_page()

    def click(id):
        L('#'+id).click()

    def check_layout():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not page.evaluate("""[...document.querySelectorAll('button,select,input,textarea')].some(
        e=>e.offsetWidth>0 && !(e.textContent.trim() || e.labels?.length || e.getAttribute('aria-label')))""")
        assert not page.evaluate("""[...document.querySelectorAll('input,select,button')].some(
        e=>e.offsetWidth && !e.closest(".scroll") && e.getBoundingClientRect().right > innerWidth+0.5)""")

    def ready():
        expect(L('#studio')).to_be_visible(timeout=15000)
        expect(L('#export')).to_be_enabled()
        check_layout()

    def download(id):
        with page.expect_download() as d:
            click(id)
        return d.value.path().read_bytes()

    example=json.loads(get('evidence/annex.json'))
    page.goto(url,wait_until='networkidle')
    ready()
    assert '1,205' in L('#stats').inner_text()
    assert '30 mo' in L('#life').inner_text() and 'A3' in L('#life').inner_text()
    expect(L('.move')).to_have_count(5)
    page.screenshot(path=out/f'en-{w}.png',full_page=True)
    report=download('export')
    assert json.loads(report)==example
    assert download('sheet').decode().splitlines()[-1]=='5,A4,B1,prepend,QB 52,QB 64,400,150'
    assert 'QA 36,A2,A1,200,14,24,2736' in download('list').decode()
    page.emulate_media(media='print')
    expect(L('.edge').last).to_be_visible()
    page.emulate_media(media='screen')
    click('before')
    assert 'WITHDRAWN' not in L('#rows').inner_text()
    click('step')
    assert '205 mm' in L('#current').inner_text()
    for k in range(4):
        click('step')
    assert 'WITHDRAWN' in L('#rows').inner_text()
    click('back')
    assert '245 mm' in L('#current').inner_text()
    click('after')
    L('.move').nth(1).press('Enter')
    expect(L('.move').nth(1)).to_be_focused()
    assert '175 mm' in L('#current').inner_text()
    click('help')
    expect(L('#guide')).to_be_visible()
    page.keyboard.press('Escape')
    expect(L('#help')).to_be_focused()
    def months(n):
        L('#months').fill(str(n))
        L('#months').press('Tab')
    months(45)
    expect(L('#sheet')).to_be_disabled()
    expect(L('#list')).to_be_disabled()
    assert 'No fit' in L('#stats').inner_text()
    assert not json.loads(download('export'))['plan']['feasible']
    click('max')
    expect(L('#months')).to_have_value('44')
    expect(L('#sheet')).to_be_enabled()
    months(24)
    click('lang')
    assert '最长预留期' in L('#stats').inner_text()
    check_layout()
    page.screenshot(path=out/f'zh-{w}.png',full_page=True)
    click('edit')
    check_layout()
    assert download('csv').decode()==example['input']
    L('#text').fill('shelf,a,2,2\nrun,=bad,2,2')
    expect(L('#apply')).to_be_disabled()
    click('reset')
    L('#file').set_input_files(dict(name='large.csv',mimeType='text/csv',buffer=b'a'*1000001))
    expect(L('#apply')).to_be_disabled()
    changed=example['input'].replace('\n','\r\n').replace('QA 36','代数').replace('A4,900,0','A4,900,870')
    L('#file').set_input_files(dict(name='ok.csv',mimeType='text/csv',buffer=changed.encode()))
    expect(L('#apply')).to_be_enabled()
    click('apply')
    ready()
    edited=download('export')
    with tempfile.TemporaryDirectory() as folder:
        csv=Path(folder)/'test.csv'
        artifact=Path(folder)/'report.json'
        for data,blob in [(example['input'],report),(changed,edited)]:
            csv.write_text(data)
            artifact.write_bytes(blob)
            subprocess.check_output(['node',str(ROOT/'cli.mjs'),'verify',str(csv),str(artifact)])
    click('edit')
    L('#text').fill('shelf,a,5,0\nrun,xx,3,0')
    click('apply')
    expect(L('#max')).to_be_disabled()
    check_layout()
    click('edit')
    L('#text').fill(''.join(f'shelf,S{i},10,10\nrun,R{i},2,0\n' for i in range(13)))
    click('apply')
    click('next')
    assert 'S10' in L('#detail').inner_text()
    expect(L('#step')).not_to_be_visible()
    click('edit')
    click('large')
    click('apply')
    assert '34 mm' in L('#proposal').inner_text()
    click('proposal')
    expect(L('#warning')).to_be_visible()
    page.keyboard.press('Escape')
    expect(L('#sheet')).to_be_disabled()
    click('proposal')
    click('apply')
    expect(L('.move')).to_have_count(102)
    assert '25,856' in L('#stats').inner_text()
    check_layout()
    assert len(download('sheet').splitlines())==103
    click('lang')
    page.reload(wait_until='networkidle')
    ready()
    assert json.loads(download('export'))==example
    assert all(u.startswith(url) for u in seen),seen
    assert {url+x for x in ('app.mjs','solve.mjs','style.css','examples/annex.csv')}<=seen
    assert not errors,errors
    print('PASS',w,h,'EN ZH, keyboard, layout, replay, horizon, CSV, downloads, CLI, reload, console',flush=True)
    page.close()


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('output',type=Path)
    ap.add_argument('--live',action='store_true')
    args=ap.parse_args()
    args.output.mkdir(parents=True,exist_ok=False)
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        if args.live:
            url='https://loaff123.github.io/shelfflow/'
        else:
            stage=Path(temp)/'shelfflow'
            stage.mkdir()
            for f in WEB:
                (stage/f).parent.mkdir(exist_ok=True,parents=True)
                shutil.copyfile(ROOT/f,stage/f)
            srv=ThreadingHTTPServer(('127.0.0.1',0),lambda *a:Quiet(*a,directory=temp))
            Thread(target=srv.serve_forever,daemon=True).start()
            url=f'http://127.0.0.1:{srv.server_port}/shelfflow/'
        for f in WEB:
            if f!='.nojekyll':
                with urlopen(url+('' if f=='index.html' else f),timeout=25) as r:
                    assert r.read()==get(f),f
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        print(url,browser.version,flush=True)
        for w,h in [(1366,900),(390,844),(320,720),(768,1024)]:
            check(browser,url,w,h,args.output)
        browser.close()
        if not args.live:
            srv.shutdown()
            srv.server_close()


if __name__=='__main__':
    main()
