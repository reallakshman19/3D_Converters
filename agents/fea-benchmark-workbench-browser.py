"""Exercise the real Engineering registrar and benchmark workers in both static roots."""
import functools
import http.server
import json
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CASES = ['CL-LAME-EXTERNAL', 'CAST-A-10000', 'CAST-A-20000', 'CAST-A-30000',
         'CAST-B-25000', 'CAST-B-50000', 'CAST-B-75000']
PREVIEW = b"""<!doctype html><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="styles/base.css"><link rel="stylesheet" href="styles/tabs.css">
<link rel="stylesheet" href="styles/app-shell-header-fix.css"><link rel="stylesheet" href="styles/app-content-scroll.css">
<div class="app-shell"><nav class="app-nav"></nav><main class="app-content"></main></div>
<script type="module">import {installEngineeringTabs} from './core/engineering-tabs-extension.js';
installEngineeringTabs(document);</script>"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path in ('/__fea_browser_test__.html', '/docs/__fea_browser_test__.html'):
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.end_headers()
            self.wfile.write(PREVIEW)
        else:
            super().do_GET()


def run_cases(page):
    page.get_by_role('button', name='FEA Benchmarks', exact=True).click()
    select = page.get_by_label('Benchmark case')
    expect(select.locator('option')).to_have_count(7)
    for case in CASES:
        select.select_option(case)
        expect(page.get_by_role('status')).to_contain_text('Case selected')
        expect(page.get_by_role('button', name='Export JSON receipt')).to_be_disabled()
        page.get_by_role('button', name='Run benchmark', exact=True).click()
        expect(page.get_by_role('status')).to_contain_text('Calculated.', timeout=15000)
        if case.startswith('CAST'):
            expect(page.get_by_role('status')).to_contain_text('remains conditional')
    select.select_option('CAST-B-25000')
    page.get_by_role('button', name='Run benchmark', exact=True).click()
    expect(page.locator('table')).to_contain_text('-28.85668', timeout=15000)
    with page.expect_download() as result:
        page.get_by_role('button', name='Export JSON receipt').click()
    d = json.loads(Path(result.value.path()).read_text())
    assert d['case']['id'] == 'CAST-B-25000' and not d['modified']
    assert d['rows'][0]['withinTarget'] is False


def run_falsifiers(page):
    page.get_by_text('Case inputs and settings', exact=True).click()
    field = page.get_by_label('Outer radius (mm)')
    expect(field).to_have_value('136.4996')
    field.fill('140')
    expect(page.get_by_role('button', name='Export JSON receipt')).to_be_disabled()
    page.get_by_role('button', name='Run what-if', exact=True).click()
    expect(page.get_by_role('status')).to_contain_text('no benchmark verdict')
    page.get_by_role('button', name='Reset to benchmark').click()
    expect(field).to_have_value('136.4996')
    field.fill('')
    page.get_by_role('button', name='Run what-if', exact=True).click()
    expect(page.get_by_role('status')).to_contain_text('Enter finite values')
    page.get_by_role('button', name='Reset to benchmark').click()
    page.get_by_role('button', name='Run benchmark', exact=True).click()
    page.get_by_label('Benchmark case').select_option('CL-LAME-EXTERNAL')
    expect(page.get_by_role('button', name='Export JSON receipt')).to_be_disabled()
    expect(page.get_by_role('status')).to_contain_text('Case selected')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def installation_cases(page):
    module = page.get_by_label('Analysis module')
    select = page.get_by_label('Benchmark case')
    module.select_option('split')
    expect(select.locator('option')).to_have_count(2)
    for case in ['CL-SPLIT-BALANCED', 'CL-SPLIT-UNEQUAL']:
        select.select_option(case)
        page.get_by_role('button', name='Run benchmark', exact=True).click()
        expect(page.get_by_role('status')).to_contain_text('Controlled numerical verification', timeout=15000)
        expect(page.get_by_role('img', name='Undeformed finite-element mesh from the solver')).to_be_visible()
    expect(page.locator('table')).to_contain_text('-3287.7')
    module.select_option('normal')
    expect(select.locator('option')).to_have_count(6)
    for case in ['CL-NORMAL-SYMMETRIC', 'CL-NORMAL-UNEQUAL', 'CL-NORMAL-OPEN', 'CL-NORMAL-PARTIAL', 'CL-NORMAL-LOW-CLOSURE', 'CL-NORMAL-SEGMENT']:
        select.select_option(case)
        page.get_by_role('button', name='Run benchmark', exact=True).click()
        if case == 'CL-NORMAL-OPEN':
            expect(page.get_by_role('status')).to_contain_text('indeterminate', timeout=15000)
            expect(page.get_by_role('img', name='Undeformed finite-element mesh from the solver')).to_have_count(0)
        else:
            expect(page.get_by_role('status')).to_contain_text('Controlled numerical verification', timeout=15000)
            expect(page.get_by_role('img', name='Interface pressure by angle, including zero pressure points')).to_be_visible()
    with page.expect_download() as exported:
        page.get_by_role('button', name='Export JSON receipt').click()
    receipt = json.loads(Path(exported.value.path()).read_text())
    assert receipt['diagnostics']['integration'] == 'segment' and receipt['contactProfile']
    module.select_option('annulus')
    expect(select.locator('option')).to_have_count(7)
    expect(page.get_by_role('button', name='Export JSON receipt')).to_be_disabled()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def slip_cases(page):
    module = page.get_by_label('Analysis module')
    select = page.get_by_label('Benchmark case')
    for mode, cases in [('rotation', ['CL-ROT-REVERSE','CL-ROT-ZERO-MU','CL-ROT-PARTIAL','CL-ROT-LOW-CLOSURE','CL-ROT-OPEN']),
                        ('combined', ['CL-COMB-ROTATION','CL-COMB-AXIAL','CL-COMB-MIXED','CL-COMB-PARTIAL','CL-COMB-OPEN'])]:
        module.select_option(mode)
        expect(select.locator('option')).to_have_count(5)
        for case in cases:
            select.select_option(case)
            page.get_by_role('button', name='Run benchmark', exact=True).click()
            if case.endswith('OPEN') or case.endswith('LOW-CLOSURE'):
                expect(page.get_by_role('status')).to_contain_text('Unresolved:', timeout=25000)
            else:
                expect(page.get_by_role('status')).to_contain_text('Controlled numerical verification', timeout=25000)
            if case.endswith('PARTIAL'):
                expect(page.locator('table')).to_contain_text('Largest traction on open contact')
                with page.expect_download() as exported:
                    page.get_by_role('button', name='Export JSON receipt').click()
                receipt = json.loads(Path(exported.value.path()).read_text())
                assert receipt['diagnostics']['openSamples'] > 0
                assert receipt['case']['installationCase'] == 'CL-NORMAL-PARTIAL'
                assert next(x for x in receipt['rows'] if x['key']=='openTraction')['calculated'] == 0
                expect(page.get_by_label('Inspect accepted increment')).to_be_visible()
    select.select_option('CL-COMB-MIXED')
    if page.locator('.fea-benchmarks details').get_attribute('open') is None:
        page.get_by_text('Case inputs and settings', exact=True).click()
    page.get_by_label('Signed [rotation rad, axial mm] history (JSON pairs)').fill('[malformed')
    page.get_by_role('button', name='Run what-if', exact=True).click()
    expect(page.get_by_role('status')).to_contain_text('pairs')
    page.get_by_role('button', name='Reset to benchmark').click()
    expect(page.get_by_label('Signed [rotation rad, axial mm] history (JSON pairs)')).not_to_have_value('[malformed')


def structure_cases(page):
    module = page.get_by_label('Analysis module')
    select = page.get_by_label('Benchmark case')
    for family, prefix in [('local', 'CL-LOCAL-'), ('joint', 'CL-JOINT-')]:
        module.select_option(family)
        expect(select.locator('option')).to_have_count(5)
        for i in range(1,6):
            select.select_option(prefix+str(i))
            page.get_by_role('button', name='Run benchmark', exact=True).click()
            expect(page.get_by_role('status')).to_contain_text('Controlled numerical verification', timeout=25000)
            expect(page.get_by_role('img', name='Undeformed solver mesh')).to_be_visible()
        page.get_by_label('Field view').select_option('stress')
        expect(page.get_by_role('img', name='Solved element-mean von Mises stress')).to_be_visible()
        expect(page.get_by_text('Peak integration-point von Mises', exact=False).first).to_be_visible()
        page.get_by_label('Field view').select_option('displacement')
        expect(page.get_by_role('img', name='Solved displacement shape with amplified display')).to_be_visible()
        with page.expect_download() as exported:
            page.get_by_role('button', name='Export JSON receipt').click()
        receipt = json.loads(Path(exported.value.path()).read_text())
        assert abs(next(x for x in receipt['rows'] if x['key']=='mz')['delta'])<.01
        assert next(x for x in receipt['rows'] if x['key']=='peak')['value'] is None
    select.select_option('CL-JOINT-2')
    if page.locator('.fea-benchmarks details').get_attribute('open') is None:
        page.get_by_text('Case inputs and settings', exact=True).click()
    page.get_by_label('Hole radius (mm)').fill('100')
    page.get_by_role('button', name='Run what-if', exact=True).click()
    expect(page.get_by_role('status')).to_contain_text('hole', ignore_case=True)
    expect(page.get_by_role('button', name='Export JSON receipt')).to_be_disabled()


def main():
    launch = {}
    if os.environ.get('FEA_CHROME_EXECUTABLE'):
        launch['executable_path'] = os.environ['FEA_CHROME_EXECUTABLE']
    elif os.environ.get('FEA_CHROME_CHANNEL'):
        launch['channel'] = os.environ['FEA_CHROME_CHANNEL']
    handler = functools.partial(Handler, directory=ROOT)
    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(**launch)
                for prefix, width in [('', 1120), ('docs/', 390)]:
                    page = browser.new_page(viewport={'width': width, 'height': 900}, accept_downloads=True)
                    errors = []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    page.goto(f'http://127.0.0.1:{server.server_port}/{prefix}__fea_browser_test__.html')
                    run_cases(page)
                    run_falsifiers(page)
                    installation_cases(page)
                    slip_cases(page)
                    structure_cases(page)
                    assert not errors, errors
                    print(f'{prefix or "root"}: 35 cases + browser falsifiers passed at {width}px')
                    page.close()
                browser.close()
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
