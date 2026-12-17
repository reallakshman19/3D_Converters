"""Three user journeys through the real CL-A1 host, using private R50 evidence locally."""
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


def save(page,frame):
    with page.expect_download() as downloaded:frame.get_by_role('button',name='Save input case',exact=True).click()
    return json.loads(Path(downloaded.value.path()).read_text())


def area(frame,name):frame.locator('.cl-a1-areas').get_by_role('button',name=name,exact=True).click()


def exercise(page,url,source,catalogue,benchmark_case,contact_case):
    page.goto(url,wait_until='domcontentloaded')
    assert page.locator('iframe').count()==0
    launch=page.get_by_role('link',name='Open CL-A1 workspace',exact=True)
    page.goto(launch.get_attribute('href'))
    assert len(page.frames)==1
    frame=page
    expect(frame.locator('.cl-a1-areas button')).to_have_text(['Design','Results','FEA Checks','Reference & Data'])
    expect(frame.get_by_text('Clamp design inputs')).to_be_visible()
    expect(frame.locator('#common-case-authority')).to_be_hidden()
    frame.get_by_role('button',name='Use catalogue',exact=True).click()
    expect(frame.locator('#database-panel')).to_be_visible()
    common=frame.locator('#common-case-authority')
    common.get_by_label('Import engineering evidence files').set_input_files(source)
    expect(common.get_by_text('catalogue loaded',exact=False)).to_be_visible(timeout=30000)
    area(frame,'Design')
    expect(frame.locator('.cl-a1-design-status')).to_contain_text('Catalogue loaded')
    frame.get_by_role('button',name='Use catalogue',exact=True).click()
    nps=frame.get_by_label('Catalogue nominal pipe size',exact=True).first
    expect(nps).to_be_focused()
    choices=nps.locator('option').evaluate_all('(opts)=>opts.map(x=>x.value).filter(Boolean)')
    assert choices
    nps.select_option(choices[0])
    od=frame.get_by_label('Catalogue actual OD record',exact=True).first
    od_choices=od.locator('option').evaluate_all('(opts)=>opts.map(x=>x.value).filter(Boolean)')
    assert od_choices
    selected=next(r for r in catalogue['schedule'] if r['id']==od_choices[0])
    od.select_option(od_choices[0])
    design=save(page,frame)
    assert abs(design['bands'][0]['geometry']['radius']-selected['od']/2)<1e-8
    expect(frame.locator('.cl-a1-design-status')).to_contain_text('marked calculation inputs')
    frame.get_by_role('button',name='2 · Installation').click()
    expect(frame.locator('[data-design-installation]').first).to_be_visible()
    # Use the actual file input opened by Open saved case, with an explicit editable value.
    design['source']['drawing']='NAVIGATION-REOPEN-CONTROL'
    with page.expect_file_chooser() as chosen:frame.get_by_role('button',name='Open saved case',exact=True).click()
    chosen.value.set_files({'name':'controlled-clamp-case.json','mimeType':'application/json','buffer':json.dumps(design).encode()})
    expect(frame.locator('#source').get_by_label('Drawing number / revision',exact=True)).to_have_value('NAVIGATION-REOPEN-CONTROL')
    working=save(page,frame)
    assert working['source']['drawing']=='NAVIGATION-REOPEN-CONTROL'
    assert working['bands'][0]['geometry']['radius']==design['bands'][0]['geometry']['radius']
    # Common reference replay is now the non-destructive path.
    area(frame,'Reference & Data')
    options=common.get_by_label('Active engineering benchmark')
    options.select_option(json.dumps(['workbook',benchmark_case],separators=(',',':')))
    common.get_by_role('button',name='Replay selected reference').click()
    expect(frame.locator('#benchmark-panel')).to_be_visible()
    expect(common.get_by_text('working design was not changed',exact=False)).to_be_visible()
    area(frame,'Design')
    assert save(page,frame)==working
    # An FEA replay opens the appropriate engineering question, not the main design.
    area(frame,'Reference & Data')
    options.select_option(json.dumps(['fea',contact_case],separators=(',',':')))
    common.get_by_role('button',name='Replay selected reference').click()
    chooser=frame.get_by_label('What do you want to check?',exact=True)
    expect(chooser).to_have_value('fea-contact')
    expect(frame.locator('[data-benchmark-template=normal]:visible [role=status]').first).to_have_text(re.compile(r'^MATCH'),timeout=45000)
    area(frame,'Design')
    assert save(page,frame)==working
    area(frame,'FEA Checks')
    expect(chooser).to_have_value('fea-contact')
    area(frame,'Results')
    expect(frame.locator('#results-panel')).to_be_visible()
    area(frame,'Design')
    assert frame.locator('html').evaluate('(x)=>x.scrollWidth<=x.clientWidth+1')
    print(f"{page.viewport_size['width']}px: R50 catalogue to design, saved design reopen, workbook and FEA replay without design replacement",flush=True)


def main():
    source=Path(os.environ['CL_A1_PRIVATE_R50_HTML'])
    private=source.parent
    data=json.loads((private/'embedded-source-library.json').read_text())
    w=json.loads((private/'embedded-xlsx-benchmarks.json').read_text())
    f=json.loads((private/'embedded-empirical-fea-report.json').read_text())
    wb=next(r['id'] for r in w['records'] if r['kind']=='torque')
    normal=next(r['id'] for r in f['cases'] if r['module']=='normal' and not r.get('validation'))
    handler=functools.partial(host.Handler,directory=host.ROOT)
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server,sync_playwright() as p:
        Thread(target=server.serve_forever,daemon=True).start()
        exe=os.environ.get('FEA_CHROME_EXECUTABLE')
        b=p.chromium.launch(**({'executable_path':exe,'args':['--no-sandbox']} if exe else {}))
        for prefix,width in [('',1120),('docs/',390)]:
            page=b.new_page(viewport={'width':width,'height':900},accept_downloads=True)
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            exercise(page,f'http://127.0.0.1:{server.server_port}/{prefix}__clamp_check__.html',source,data,wb,normal)
            assert not errors,errors
            page.close()
        b.close()


if __name__=='__main__':main()
