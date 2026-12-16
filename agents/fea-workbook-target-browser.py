"""Check private original workbook intake without committing or publishing source data."""
import functools
import http.server
import importlib.util
import json
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright

spec=importlib.util.spec_from_file_location('cmp_browser',Path(__file__).resolve().parent/'fea-empirical-comparison-browser.py')
h=importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


def exercise(page):
    path=Path(os.environ['CL_A1_WORKBOOK_EVIDENCE'])
    raw=json.loads(path.read_text())
    torque=[r for r in raw['records'] if r['kind']=='torque']
    record=min(torque,key=lambda r:abs(r['cells']['11']['value']-168.3))
    pipe_ro=record['cells']['11']['value']/2
    page.get_by_role('button',name='FEA Workbench',exact=True).click()
    page.get_by_label('What do you want to check?').select_option('normal')
    normal=page.locator('[data-editable-module=normal]')
    normal.get_by_text('Optional sources & example cases',exact=True).click()
    normal.get_by_label('Example case inputs').select_option('CL-NORMAL-SYMMETRIC')
    normal.get_by_role('button',name='Copy as editable inputs').click()
    panel=normal.locator('[data-empirical-comparison]')
    panel.get_by_text('CL-A1 workbook targets',exact=True).click()
    panel.get_by_label('Open CL-A1 workbook evidence',exact=True).set_input_files(path)
    select=panel.get_by_label('Workbook reference row',exact=True)
    expect(select.locator('option')).to_have_count(len(torque)+1)
    select.select_option(record['id'])
    expect(panel.get_by_text('Minimum pressure:',exact=False)).to_be_visible()
    expect(panel.get_by_text('Installation pressure:',exact=False)).to_be_visible()
    first=h.download(page,panel,'Export workbook target context')
    assert first['selected']['id']==record['id'] and first['selected']['role']=='target'
    assert first['context']['status']=='awaiting-fea' and first['currentFEA'] is None
    normal.get_by_role('button',name='Run clamp analysis').click()
    expect(panel.get_by_text('Different pipe OD',exact=False)).to_be_visible(timeout=20000)
    for label,v in [('Pipe outer radius (mm)',pipe_ro),('Pipe inner radius (mm)',pipe_ro-6.15),
                    ('Free clamp inner radius (mm)',pipe_ro+.15),('Clamp outer radius (mm)',pipe_ro+12.15),
                    ('Axial band width (mm)',record['cells']['18']['value'])]:
        normal.get_by_label(label,exact=True).fill(str(v))
    expect(panel.get_by_text('Current FEA nominal mean seating pressure:',exact=False)).to_have_count(0)
    normal.get_by_role('button',name='Run clamp analysis').click()
    expect(panel.get_by_text('OD and width match.',exact=False)).to_be_visible(timeout=20000)
    out=h.download(page,panel,'Export workbook target context')
    assert out['context']['status']=='geometry-only'
    assert 'within' not in out['context'] and 'percent' not in out['context']
    for actual,key in zip(out['selected']['targets'],['22','36']):
        assert actual['cell']==record['cells'][key]['cell'] and actual['value']==record['cells'][key]['value']
    assert out['selected']['source']['sha256']==next(s['sha256'] for s in raw['sources'] if s['id']==record['sourceId'])
    expect(panel.get_by_role('table')).to_have_count(0)
    print(f"{page.viewport_size['width']}px: {len(torque)} original pressure rows; exact record, stale clearing, OD/width mismatch & match, no score",flush=True)


def main():
    handler=functools.partial(h.harness.Handler,directory=h.ROOT)
    http.server.ThreadingHTTPServer.request_queue_size=128
    exe=os.environ.get('FEA_CHROME_EXECUTABLE')
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server,sync_playwright() as p:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=p.chromium.launch(**({'executable_path':exe,'args':['--no-sandbox']} if exe else {}))
        for prefix,width in [('',1120),('docs/',390)]:
            page=browser.new_page(viewport={'width':width,'height':900},accept_downloads=True)
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            full=os.environ.get('FEA_BROWSER_FULL_APP')=='1'
            if full:page.add_init_script("localStorage.setItem('format-converters.activeTabId','fea-benchmarks');")
            entry='index.html' if full else '__fea_browser_test__.html'
            page.goto(f'http://127.0.0.1:{server.server_port}/{prefix}{entry}',wait_until='domcontentloaded')
            exercise(page)
            assert not errors,errors
            page.close()
        browser.close()


if __name__=='__main__':main()
