"""Use actual Workbench views and workers; reference numbers here are controls, not evidence."""
import functools
import http.server
import importlib.util
import json
import math
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright

FILE = Path(__file__).resolve()
ROOT = FILE.parents[1]
spec = importlib.util.spec_from_file_location('workbench_harness', FILE.parent/'fea-benchmark-workbench-browser.py')
harness = importlib.util.module_from_spec(spec)
spec.loader.exec_module(harness)


def download(page, view, label):
    with page.expect_download() as event:
        view.get_by_role('button', name=label, exact=True).click()
    return json.loads(Path(event.value.path()).read_text())


def attach(view, data):
    view.get_by_label('Open reference record', exact=True).set_input_files({
        'name': 'reference-control.json', 'mimeType': 'application/json', 'buffer': json.dumps(data).encode()
    })


def exercise(page):
    page.get_by_role('button', name='FEA Workbench', exact=True).click()
    chooser = page.get_by_label('What do you want to check?')
    chooser.select_option('normal')
    normal = page.locator('[data-editable-module=normal]')
    normal.get_by_label('Example case inputs').locator('xpath=ancestor::details[1]/summary').click()
    normal.get_by_label('Example case inputs').select_option('CL-NORMAL-SYMMETRIC')
    normal.get_by_role('button', name='Copy as editable inputs').click()
    normal.get_by_role('button', name='Run clamp analysis').click()
    panel = normal.locator('[data-empirical-comparison]')
    expect(panel.get_by_role('button', name='Download reference template')).to_be_enabled(timeout=25000)
    n = download(page, normal, 'Export results')
    draft = download(page, panel, 'Download reference template')
    assert draft['value'] is None and not draft['confirmedBasis']
    reference = dict(draft, evidenceClass='empirical', source='Browser arithmetic control',
                     locator='Controlled CL-NORMAL-SYMMETRIC, not published evidence', value=3.1)
    attach(panel, reference)
    expect(panel.get_by_text('Confirm the reference conditions', exact=False)).to_be_visible()
    panel.get_by_text('Enter a reference from a source',exact=True).click()
    panel.get_by_label('Reference source or document',exact=True).fill('Browser manual control')
    panel.get_by_label('Page, cell or test ID',exact=True).fill('Manual test, not published evidence')
    panel.get_by_label('Reference value (in displayed units)',exact=True).fill('3.1')
    panel.get_by_label('Evidence type',exact=True).select_option('empirical')
    panel.get_by_label('What the reference gives',exact=True).select_option('response')
    panel.get_by_label('I checked the source:',exact=False).check()
    panel.get_by_role('button',name='Use entered reference',exact=True).click()
    expect(panel.get_by_role('table')).to_be_visible()
    assert download(page,panel,'Export comparison')['reference']['source']=='Browser manual control'
    panel.get_by_text('Enter a reference from a source',exact=True).click()
    reference['confirmedBasis'] = True
    attach(panel, reference)
    expect(panel.get_by_role('table')).to_be_visible()
    result = download(page, panel, 'Export comparison')
    expected = n['values']['normal']/(math.pi*(2*n['input']['pipeRo'])*n['input']['width'])
    assert math.isclose(result['actual']['value'], expected, abs_tol=1e-12)
    assert math.isclose(result['comparison']['delta'], expected-3.1, abs_tol=1e-12)
    wrong = dict(reference, caseBasis=dict(reference['caseBasis'], closeLeft=.5))
    attach(panel, wrong)
    expect(panel.get_by_text('differ in: closeLeft', exact=False)).to_be_visible()
    expect(panel.get_by_role('table')).to_have_count(0)
    normal.get_by_role('button', name='Use in Rotational Slip').click()
    rot = page.locator('[data-editable-module=rotation]')
    for label,value in [('Friction coefficient μ','0.3'),('Tangential stiffness (N/mm³)','100'),
                        ('Cap iteration tolerance','0.000001'),('Signed pipe rotations (rad)','0,0.0002,0.001')]:
        rot.get_by_label(label).fill(value)
    rot.get_by_role('button', name='Run Rotational Slip').click()
    rpanel = rot.locator('[data-empirical-comparison]')
    expect(rpanel.get_by_role('button', name='Download reference template')).to_be_enabled(timeout=25000)
    raw = download(page, rot, 'Export rotation result')
    assert raw['verification']['matched']
    sample = next(row for row in raw['acceptedHistory'] if row['sliding']>0)
    draft = download(page, rpanel, 'Download reference template')
    assert draft['caseBasis']['slidingAtRad'] == sample['rotation'] == .001
    ref = dict(draft, evidenceClass='empirical', confirmedBasis=True, source='Browser arithmetic control',
               locator='Controlled monotonic path, not published evidence', value=100)
    attach(rpanel, ref)
    expect(rpanel.get_by_role('table')).to_be_visible()
    result = download(page, rpanel, 'Export comparison')
    assert math.isclose(result['actual']['value'], sample['torque']/1000, abs_tol=1e-10)
    assert math.isclose(result['comparison']['delta'], sample['torque']/1000-100, abs_tol=1e-10)
    rot.get_by_label('Signed pipe rotations (rad)').fill('0,0.0002,0.001,0,-0.001')
    expect(rpanel.get_by_role('table')).to_have_count(0)
    expect(rpanel.get_by_role('button', name='Export comparison')).to_be_disabled()
    rot.get_by_role('button', name='Run Rotational Slip').click()
    expect(rot.get_by_text('Calculated with a matching rebuilt installation.', exact=True)).to_be_visible(timeout=25000)
    expect(rpanel.get_by_role('table')).to_have_count(0)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    return expected, sample['torque']/1000


def main():
    h = functools.partial(harness.Handler,directory=ROOT)
    http.server.ThreadingHTTPServer.request_queue_size=128
    exe = os.environ.get('FEA_CHROME_EXECUTABLE')
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),h) as server, sync_playwright() as p:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=p.chromium.launch(**({'executable_path':exe,'args':['--no-sandbox']} if exe else {}))
        production=os.environ.get('FEA_BROWSER_FULL_APP')=='1'
        for prefix,width in [('',1120),('docs/',390)]:
            page=browser.new_page(viewport={'width':width,'height':900},accept_downloads=True)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            if production:
                page.add_init_script("localStorage.setItem('format-converters.activeTabId','fea-benchmarks');")
            entry='index.html' if production else '__fea_browser_test__.html'
            page.goto(f'http://127.0.0.1:{server.server_port}/{prefix}{entry}',wait_until='domcontentloaded')
            pressure,torque=exercise(page)
            assert not errors,errors
            print(f'{prefix or "root"} {width}px {entry}: {pressure:.7g} MPa / {torque:.7g} N·m; mismatch, stale, export verified.',flush=True)
            page.close()
        browser.close()


if __name__=='__main__':
    main()
