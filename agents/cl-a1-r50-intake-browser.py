"""Private exact R50 intake. The original document is sent to the input, never executed."""
import functools
import http.server
import importlib.util
import json
import os
from pathlib import Path
import re
from threading import Thread
from playwright.sync_api import expect, sync_playwright

spec=importlib.util.spec_from_file_location('clamp_host',Path(__file__).resolve().parent/'cl-a1-integrated-repair-browser.py')
host=importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)


def exercise(page,url,source,cases):
    page.goto(url,wait_until='domcontentloaded')
    assert page.locator('iframe').count()==0
    launch=page.get_by_role('link',name='Open CL-A1 workspace',exact=True)
    page.goto(launch.get_attribute('href'))
    assert len(page.frames)==1
    frame=page
    frame.get_by_role('button',name='Reference & Data',exact=True).click()
    common=frame.locator('#common-case-authority')
    picker=common.get_by_label('Import engineering evidence files')
    options=common.get_by_label('Active engineering benchmark')
    expect(options.locator('option')).to_have_count(1)
    # Incomplete bundle is rejected before any existing source state can change.
    picker.set_input_files({'name':'partial.html','mimeType':'text/html','buffer':
        b'<script type="application/json" id="embedded-source-library">{"schema":"CL-A1.source.v1"}</script>'})
    expect(common.get_by_text('missing part of the CL-A1 catalogue',exact=False)).to_be_visible()
    expect(options.locator('option')).to_have_count(1)
    picker.set_input_files(source)
    expect(options.locator('option')).to_have_count(415,timeout=30000)
    expect(common.get_by_text('catalogue loaded',exact=False)).to_be_visible()
    expect(common.get_by_text('catalogue, workbook and FEA evidence imported; no HTML executed',exact=False)).to_be_visible()
    for module,case_id in cases.items():
        if not common.is_visible():frame.get_by_role('button',name='Reference & Data',exact=True).click()
        options.select_option(json.dumps(['fea',case_id],separators=(',',':')))
        common.get_by_role('button',name='Replay selected reference').click()
        view=frame.locator(f'[data-benchmark-template="{module}"]:visible')
        expect(view.locator('[role=status]').first).to_have_text(re.compile(r'^MATCH'),timeout=60000)
        expect(view.locator('[data-actual-result-fields]')).to_be_visible()
    print(f"{page.viewport_size['width']}px: single-file R50 import, 414 selectable cases, {len(cases)} production template replays",flush=True)


def main():
    source=Path(os.environ['CL_A1_PRIVATE_R50_HTML'])
    evidence=json.loads(Path(os.environ['CL_A1_PRIVATE_R50_REPORT']).read_text())
    cases={}
    for row in evidence['cases']:
        if not row.get('validation'):cases.setdefault(row['module'],row['id'])
    assert len(cases)==11
    handler=functools.partial(host.Handler,directory=host.ROOT)
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server,sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        exe=os.environ.get('FEA_CHROME_EXECUTABLE')
        b=pw.chromium.launch(**({'executable_path':exe,'args':['--no-sandbox']} if exe else {}))
        for prefix,width in [('',1120),('docs/',390)]:
            p=b.new_page(viewport={'width':width,'height':900})
            errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
            run=cases if width==1120 else {k:cases[k] for k in ('normal','joint')}
            exercise(p,f'http://127.0.0.1:{server.server_port}/{prefix}__clamp_check__.html',source,run)
            assert not errors,errors
            p.close()
        b.close()


if __name__=='__main__':main()
