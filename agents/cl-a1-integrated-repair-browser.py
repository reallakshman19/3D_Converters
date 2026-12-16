"""Exercise real CL-A1 inside its real host renderer. Private evidence remains local."""
import functools
import http.server
import json
import os
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
HOST=b'''<!doctype html><meta name="viewport" content="width=device-width"><main></main>
<script type="module">import {renderClA1Workspace} from './tabs/engineering-cla1-workspace.js';
document.querySelector('main').innerHTML=renderClA1Workspace();</script>'''


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        if urlsplit(self.path).path.endswith('/__clamp_check__.html'):
            self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8')
            self.end_headers();self.wfile.write(HOST);return
        super().do_GET()


def exercise(page,base,prefix,files,cases,workbook_id):
    page.goto(f'{base}/{prefix}__clamp_check__.html')
    assert page.locator('iframe').count()==0
    launch=page.get_by_role('link',name='Open CL-A1 workspace',exact=True)
    page.goto(launch.get_attribute('href'))
    assert len(page.frames)==1
    frame=page
    frame.get_by_role('button',name='Reference & Data',exact=True).click()
    common=frame.locator('#common-case-authority')
    picker=common.get_by_label('Import engineering evidence files')
    picker.set_input_files(files)
    options=common.get_by_label('Active engineering benchmark')
    expect(options.locator('option')).to_have_count(415,timeout=20000)
    for key,case_id in cases.items():
        if not common.is_visible():frame.get_by_role('button',name='Reference & Data',exact=True).click()
        options.select_option(json.dumps(['fea',case_id],separators=(',',':')))
        common.get_by_role('button',name='Replay selected reference').click()
        view=frame.locator(f'[data-benchmark-template="{key}"]:visible')
        expect(view.locator('[role=status]').first).to_have_text(r_match,timeout=50000)
        expect(view.locator('[data-actual-result-fields]')).to_be_visible()
        if key in ('annulus','joint'):
            expect(view.get_by_label('Actual solver mesh and result contours')).to_be_visible()
        if key=='annulus':
            frame.get_by_role('button',name='Reference & Data',exact=True).click()
            picker.set_input_files(files[2])
            expect(common.get_by_text('catalogue loaded',exact=False)).to_be_visible()
            frame.get_by_role('button',name='FEA Checks',exact=True).click()
            expect(view.locator('[role=status]').first).to_contain_text('evidence was replaced')
            expect(view.locator('[data-actual-result-fields]')).to_have_count(0)
            expect(view.get_by_role('button',name='Restore previous FEA inputs')).to_be_visible()
            view.get_by_role('button',name='Restore previous FEA inputs').click()
            expect(view).to_have_count(0)
    if not common.is_visible():frame.get_by_role('button',name='Reference & Data',exact=True).click()
    options.select_option(json.dumps(['workbook',workbook_id],separators=(',',':')))
    common.get_by_role('button',name='Replay selected reference').click()
    frame.get_by_role('button',name='Load selected benchmark into design',exact=True).click()
    check=frame.locator('#analytical-benchmark-check')
    expect(check).to_be_visible(timeout=30000)
    picker.set_input_files(files[1])
    expect(check).to_have_count(0)
    frame.get_by_role('button',name='Reference & Data',exact=True).click()
    frame.locator('[data-workspace-tab=benchmark]').click()
    expect(frame.get_by_role('button',name='Restore previous design',exact=True)).to_be_enabled()


def main():
    import re
    global r_match
    r_match=re.compile(r'^MATCH')
    folder=Path(os.environ['CL_A1_PRIVATE_EVIDENCE'])
    files=[folder/('embedded-'+n+'.json') for n in ('source-library','xlsx-benchmarks','empirical-fea-report')]
    workbook=json.loads(files[1].read_text())
    data=json.loads(files[2].read_text())
    assert len(data['cases'])==380 and len(workbook['records'])==34
    first={}
    for x in data['cases']:
        if not x.get('validation'):first.setdefault(x['module'],x['id'])
    workbook_id=next(x['id'] for x in workbook['records'] if x['kind']=='torque')
    handler=functools.partial(Handler,directory=ROOT)
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        exe=os.environ.get('FEA_CHROME_EXECUTABLE')
        b=pw.chromium.launch(**({'executable_path':exe,'args':['--no-sandbox']} if exe else {}))
        for prefix,width in [('',1120),('docs/',390)]:
            page=b.new_page(viewport={'width':width,'height':900})
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            subset=first if width==1120 else {k:first[k] for k in ('annulus','joint')}
            exercise(page,f'http://127.0.0.1:{server.server_port}',prefix,files,subset,workbook_id)
            assert not errors,errors
            print(f'{prefix or "root"} {width}px: {len(subset)} solver receipt replays; FEA/workbook revision invalidation passed.',flush=True)
            page.close()
        b.close()


if __name__=='__main__':main()
