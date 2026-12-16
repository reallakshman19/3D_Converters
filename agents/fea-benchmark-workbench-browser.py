"""Exercise the real Engineering registrar and benchmark workers in both static roots."""
import functools
import http.server
import json
import math
import os
import re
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
    page.get_by_role('button', name='Benchmarks', exact=True).click()
    select = page.get_by_label('Benchmark case')
    expect(select.locator('option')).to_have_count(7)
    for case in CASES:
        select.select_option(case)
        expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Case selected')
        expect(page.get_by_role('button', name='Export JSON receipt')).to_be_disabled()
        page.get_by_role('button', name='Run benchmark', exact=True).click()
        expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Calculated.', timeout=15000)
        if case.startswith('CAST'):
            expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('remains conditional')
    select.select_option('CAST-B-25000')
    page.get_by_role('button', name='Run benchmark', exact=True).click()
    expect(page.locator('.fea-workbench').get_by_role('table')).to_contain_text('-28.85668', timeout=15000)
    with page.expect_download() as result:
        page.get_by_role('button', name='Export JSON receipt').click()
    d = json.loads(Path(result.value.path()).read_text())
    assert d['case']['id'] == 'CAST-B-25000' and not d['modified']
    assert d['rows'][0]['withinTarget'] is False


def run_falsifiers(page):
    page.get_by_text('Case inputs and settings', exact=True).click()
    field = page.locator('section.fea-benchmarks:not(.fea-workbench)').get_by_label('Outer radius (mm)')
    expect(field).to_have_value('136.4996')
    field.fill('140')
    expect(page.get_by_role('button', name='Export JSON receipt')).to_be_disabled()
    page.get_by_role('button', name='Run what-if', exact=True).click()
    expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('no benchmark verdict')
    page.get_by_role('button', name='Reset to benchmark').click()
    expect(field).to_have_value('136.4996')
    field.fill('')
    page.get_by_role('button', name='Run what-if', exact=True).click()
    expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Enter finite values')
    page.get_by_role('button', name='Reset to benchmark').click()
    page.get_by_role('button', name='Run benchmark', exact=True).click()
    page.get_by_label('Benchmark case').select_option('CL-LAME-EXTERNAL')
    expect(page.get_by_role('button', name='Export JSON receipt')).to_be_disabled()
    expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Case selected')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def installation_cases(page):
    module = page.get_by_label('Analysis module')
    select = page.get_by_label('Benchmark case')
    module.select_option('split')
    expect(select.locator('option')).to_have_count(2)
    for case in ['CL-SPLIT-BALANCED', 'CL-SPLIT-UNEQUAL']:
        select.select_option(case)
        page.get_by_role('button', name='Run benchmark', exact=True).click()
        expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Controlled numerical verification', timeout=15000)
        expect(page.get_by_role('img', name='Undeformed finite-element mesh from the solver')).to_be_visible()
    expect(page.locator('.fea-workbench').get_by_role('table')).to_contain_text('-3287.7')
    module.select_option('normal')
    expect(select.locator('option')).to_have_count(6)
    for case in ['CL-NORMAL-SYMMETRIC', 'CL-NORMAL-UNEQUAL', 'CL-NORMAL-OPEN', 'CL-NORMAL-PARTIAL', 'CL-NORMAL-LOW-CLOSURE', 'CL-NORMAL-SEGMENT']:
        select.select_option(case)
        page.get_by_role('button', name='Run benchmark', exact=True).click()
        if case == 'CL-NORMAL-OPEN':
            expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('indeterminate', timeout=15000)
            expect(page.get_by_role('img', name='Undeformed finite-element mesh from the solver')).to_have_count(0)
        else:
            expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Controlled numerical verification', timeout=15000)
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
                expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Unresolved:', timeout=25000)
            else:
                expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Controlled numerical verification', timeout=25000)
            if case.endswith('PARTIAL'):
                expect(page.locator('.fea-workbench').get_by_role('table')).to_contain_text('Largest traction on open contact')
                with page.expect_download() as exported:
                    page.get_by_role('button', name='Export JSON receipt').click()
                receipt = json.loads(Path(exported.value.path()).read_text())
                assert receipt['diagnostics']['openSamples'] > 0
                assert receipt['case']['installationCase'] == 'CL-NORMAL-PARTIAL'
                assert next(x for x in receipt['rows'] if x['key']=='openTraction')['calculated'] == 0
                expect(page.get_by_label('Inspect accepted increment')).to_be_visible()
    select.select_option('CL-COMB-MIXED')
    if page.get_by_text('Case inputs and settings', exact=True).locator('..').get_attribute('open') is None:
        page.get_by_text('Case inputs and settings', exact=True).click()
    page.get_by_label('Signed [rotation rad, axial mm] history (JSON pairs)').fill('[malformed')
    page.get_by_role('button', name='Run what-if', exact=True).click()
    expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('pairs')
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
            expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Controlled numerical verification', timeout=25000)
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
    if page.get_by_text('Case inputs and settings', exact=True).locator('..').get_attribute('open') is None:
        page.get_by_text('Case inputs and settings', exact=True).click()
    page.get_by_label('Hole radius (mm)').fill('100')
    page.get_by_role('button', name='Run what-if', exact=True).click()
    expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('hole', ignore_case=True)
    expect(page.get_by_role('button', name='Export JSON receipt')).to_be_disabled()


def analysis_case(page):
    page.get_by_role('button', name='FEA Workbench', exact=True).click()
    expect(page.get_by_role('heading', name='Pipe Ring setup')).to_be_visible()
    page.get_by_role('button', name='Run Analysis', exact=True).click()
    expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Cannot run:')
    wall=page.get_by_label('Actual wall thickness (mm)')
    expect(wall).to_have_value('')
    page.get_by_text('Optional sources: catalog OD or CL-A1 design').click()
    selector=page.get_by_label('OD catalog record')
    selector.select_option(index=1)
    page.get_by_role('button', name='Apply catalog OD',exact=True).click()
    expect(page.get_by_label('Outside diameter (mm)')).to_have_value('114.3')
    expect(wall).to_have_value('')
    page.get_by_label('Load model').select_option('pressure')
    page.get_by_label('Plane model').select_option('stress')
    drawing=page.get_by_role('group',name='Interactive pipe ring dimensions')
    od=page.get_by_label('Outside diameter (mm)')
    expect(drawing.get_by_role('button',name='OD · 114.3 mm')).to_be_visible()
    drawing.get_by_role('button',name='Wall · Enter value').click()
    expect(wall).to_be_focused()
    wall.press_sequentially('6')
    expect(wall).to_be_focused()
    expect(drawing.get_by_role('button',name='Wall · 6 mm')).to_have_class('ring-dimension is-linked')
    expect(drawing.get_by_role('button',name='ID · 102.3 mm')).to_be_visible()
    drawing.get_by_role('button',name='ID · 102.3 mm').press('Enter')
    expect(od).to_be_focused()
    expect(drawing.get_by_role('button',name='Wall · 6 mm')).to_have_class('ring-dimension is-linked')
    wall.fill('60')
    expect(drawing.get_by_role('button',name='Wall · Invalid')).to_be_visible()
    expect(drawing.locator('[data-bore-radius]')).to_have_count(0)
    wall.fill('6')
    assert float(drawing.locator('[data-bore-radius]').get_attribute('r')) == 94*(1-12/114.3)
    boxes=[b.bounding_box() for b in drawing.locator('.ring-callout').all()]
    for i,a in enumerate(boxes):
        for b in boxes[i+1:]:
            assert a['x']+a['width']<=b['x'] or b['x']+b['width']<=a['x'] or a['y']+a['height']<=b['y'] or b['y']+b['height']<=a['y']
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.get_by_label('Young’s modulus (MPa)').fill('210000')
    page.get_by_label('Poisson ratio (ratio)').fill('0.3')
    page.get_by_role('button', name='Not applied: Internal pressure',exact=True).click()
    page.get_by_label('External pressure (MPa)').fill('3')
    page.get_by_text('Mesh & advanced',exact=True).click()
    page.get_by_label('Mesh basis').select_option('standard')
    expect(page.get_by_text('Derived inside diameter: 102.3 mm.', exact=True)).to_be_visible()
    page.get_by_role('button', name='Run Analysis', exact=True).click()
    expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Calculated · elastic annulus',timeout=25000)
    with page.expect_download() as result:
        page.get_by_role('button', name='Export Results',exact=True).click()
    receipt=json.loads(Path(result.value.path()).read_text())
    assert receipt['appliedInputs']['ri']==51.15 and receipt['values']['outer']<0
    assert len(receipt['radialProfile'])==12
    page.get_by_role('button',name='Solved fields').click()
    page.get_by_label('Field view').select_option('stress')
    expect(page.get_by_role('img',name='Solved element-mean von Mises stress')).to_be_visible()
    page.get_by_role('button',name='Cross-section').click()
    if os.environ.get('FEA_SCREENSHOT_DIR'):
        page.screenshot(path=str(Path(os.environ['FEA_SCREENSHOT_DIR'])/f'pipe-ring-{page.viewport_size["width"]}.png'))
    with page.expect_download() as saved:
        page.get_by_role('button', name='Save Case',exact=True).click()
    saved_path=saved.value.path()
    page.get_by_role('button', name='New Analysis',exact=True).click()
    expect(wall).to_have_value('')
    page.get_by_label('Open Case').set_input_files(saved_path)
    expect(wall).to_have_value('6')
    page.get_by_role('button', name='Run Analysis',exact=True).click()
    expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Calculated',timeout=25000)
    with page.expect_download() as rerun:
        page.get_by_role('button', name='Export Results',exact=True).click()
    again=json.loads(Path(rerun.value.path()).read_text())
    for key in ('values','appliedInputs','radialProfile'):
        assert receipt[key]==again[key]
    wall.fill('8')
    expect(page.get_by_text('Out of date:',exact=False)).to_be_visible()
    expect(page.get_by_role('button', name='Export Results',exact=True)).to_be_disabled()
    data={"schema":"CL-A1.R02","bands":[{"geometry":{"radius":60,"pipeThickness":7,"pipeE":190000,"pipeNu":.29}}]}
    page.get_by_label('Open saved CL-A1 design').set_input_files({'name':'design.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
    page.get_by_label('CL-A1 design band').select_option(index=1)
    page.get_by_role('button',name='Apply selected design inputs').click()
    expect(page.get_by_label('Outside diameter (mm)')).to_have_value('120')
    expect(wall).to_have_value('7')
    page.get_by_role('button',name='Run Analysis',exact=True).click()
    expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('Calculated',timeout=25000)
    page.get_by_text('Copy benchmark inputs (optional)',exact=True).click()
    page.get_by_label('Copy a ring benchmark').select_option('CAST-A-10000')
    page.once('dialog',lambda d:d.accept())
    page.get_by_role('button',name='Copy to editable case').click()
    expect(page.get_by_label('Load model')).to_have_value('platen')
    page.get_by_role('button',name='Side view').click()
    drawing.get_by_role('button',name='Width ·',exact=False).click()
    expect(page.get_by_label('Loaded axial width (mm)')).to_be_focused()
    expect(drawing.get_by_role('button',name='Width ·',exact=False)).to_have_class('ring-dimension is-linked')
    page.get_by_role('button',name='Run Analysis',exact=True).click()
    expect(page.locator('.fea-workbench').get_by_role('status')).to_contain_text('conditional 2D elastic',timeout=25000)
    expect(page.get_by_text('Outer transverse diameter change',exact=True)).to_be_visible()



def clamp_analysis(page):
    select=page.get_by_label('What do you want to check?')
    select.select_option('split')
    purpose=page.get_by_role('complementary',name='What this analysis tells you')
    expect(purpose.get_by_role('heading',name='What reactions do known pressures and split forces produce?')).to_be_visible()
    expect(purpose).to_contain_text('Does not predict bolt preload')
    split=page.locator('[data-editable-module=split]')
    expect(split.get_by_role('heading',name='Split Clamp setup')).to_be_visible()
    split.get_by_role('button',name='Run clamp analysis').click()
    expect(split.get_by_role('status')).to_contain_text('Cannot run')
    split.get_by_text('Optional sources & example cases').click()
    split.get_by_label('Example case inputs').select_option('CL-SPLIT-UNEQUAL')
    split.get_by_role('button',name='Copy as editable inputs').click()
    split.get_by_role('group',name='Interactive clamp dimensions').get_by_role('button',name='Left cut ·',exact=False).locator('.ring-callout').click()
    expect(split.get_by_label('Left cut-face force (N)')).to_be_focused()
    split.get_by_role('button',name='Run clamp analysis').click()
    expect(split.get_by_role('status')).to_contain_text('Calculated',timeout=25000)
    with page.expect_download() as exported:
        split.get_by_role('button',name='Export results').click()
    r=json.loads(Path(exported.value.path()).read_text())
    x=r['input']
    assert abs(r['values']['fy']-(x['fLeft']+x['fRight']-2*x['pi']*x['ri']*x['width'])) < .01
    assert abs(r['values']['moment']-(x['fRight']-x['fLeft'])*(x['ri']+x['ro'])/2) < .05
    assert r['resolution']=='calculated' and r['independentPipe'] is None
    split.get_by_label('Pipe representation').select_option('explicit-pipe')
    cat=split.get_by_label('Pipe OD catalog')
    cat.select_option(index=1)
    split.get_by_role('button',name='Apply catalog pipe OD').click()
    expect(split.get_by_label('Pipe outer radius (mm)')).to_have_value('57.15')
    expect(split.get_by_label('Pipe inner radius (mm)')).to_have_value('')
    for name,value in [('Pipe inner radius (mm)','51'),('Pipe modulus (MPa)','200000'),('Pipe Poisson ratio (ratio)','0.3'),
                       ('Pipe bore pressure (MPa)','1'),('Pipe external pressure (MPa)','0')]:
        split.get_by_label(name).fill(value)
    split.get_by_text('Mesh & advanced',exact=True).click()
    split.get_by_label('Pipe radial elements (count)').fill('3')
    split.get_by_role('button',name='Run clamp analysis').click()
    expect(split.get_by_role('heading',name='Independent pipe pressure trial')).to_be_visible(timeout=25000)

    select.select_option('normal')
    expect(purpose.get_by_role('heading',name='Does tightening the bolts seat the clamp against the pipe?')).to_be_visible()
    expect(purpose).to_contain_text('not slip resistance')
    normal=page.locator('[data-editable-module=normal]')
    view=normal.get_by_role('group',name='Interactive clamp dimensions')
    normal.get_by_text('Optional sources & example cases').click()
    normal.get_by_label('Example case inputs').select_option('CL-NORMAL-UNEQUAL')
    normal.get_by_role('button',name='Copy as editable inputs').click()
    for caption,field in [('Left closure','Left bolt closure'),('Right closure','Right bolt closure'),('Free split','Free split clearance')]:
        view.get_by_role('button',name=caption+' ·',exact=False).locator('.ring-callout').click()
        expect(normal.get_by_label(field+' (mm)')).to_be_focused()
    view.get_by_role('button',name='Radial gap · 0.15 mm').press('Enter')
    expect(normal.get_by_label('Free clamp inner radius (mm)')).to_be_focused()
    for key in ('ri','pipeRo','radial'):
        expect(view.locator('[data-dimension='+key+']')).to_have_class('ring-dimension is-linked')
    view.get_by_role('button',name='Left closure ·',exact=False).locator('.ring-callout').click()
    left=normal.get_by_label('Left bolt closure (mm)')
    left.fill('1.2')
    expect(left).to_be_focused()
    expect(view.get_by_role('button',name='Left closure · 1.2 mm')).to_be_visible()
    expect(view.get_by_role('button',name='Right closure · 0.9 mm')).to_be_visible()
    expect(view.get_by_role('button',name='Free split · 3 mm')).to_be_visible()
    expect(view.get_by_role('button',name='Radial gap · 0.15 mm')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    normal.get_by_role('button',name='Run clamp analysis').click()
    expect(normal.get_by_role('img',name='Interface pressure by angle, including zero pressure points')).to_be_visible(timeout=25000)
    with page.expect_download() as result:
        normal.get_by_role('button',name='Export results').click()
    current=json.loads(Path(result.value.path()).read_text())
    assert current['input']['closeLeft']==1.2 and current['input']['closeRight']==.9
    assert current['values']['openForce']==0 and current['values']['left']!=current['values']['right']
    with page.expect_download() as saved:
        normal.get_by_role('button',name='Save clamp case').click()
    left.fill('1.3')
    expect(normal.get_by_role('button',name='Export results')).to_be_disabled()
    expect(normal.get_by_text('Out of date:',exact=False)).to_be_visible()
    page.once('dialog',lambda d:d.accept())
    normal.get_by_label('Open Normal Contact case').set_input_files(saved.value.path())
    expect(left).to_have_value('1.2')
    normal.get_by_role('button',name='Run clamp analysis').click()
    expect(normal.get_by_role('status')).to_contain_text('Calculated',timeout=25000)
    if os.environ.get('FEA_SCREENSHOT_DIR'):
        page.screenshot(path=str(Path(os.environ['FEA_SCREENSHOT_DIR'])/f'normal-contact-{page.viewport_size["width"]}.png'))
    normal.get_by_label('Example case inputs').select_option('CL-NORMAL-OPEN')
    normal.get_by_role('button',name='Copy as editable inputs').click()
    normal.get_by_role('button',name='Run clamp analysis').click()
    expect(normal.get_by_role('status')).to_contain_text('Unresolved',timeout=25000)
    expect(normal.get_by_role('img',name='Interface pressure by angle, including zero pressure points')).to_have_count(0)
    with page.expect_download() as result:
        normal.get_by_role('button',name='Export diagnostics').click()
    assert json.loads(Path(result.value.path()).read_text())['resolution']=='diagnostic-only'
    design={'schema':'CL-A1.R02','bands':[{'geometry':{'radius':70,'pipeThickness':6,'bandThickness':10,'width':60},
            'actualFit':{'clampID':142},'feaShared':{'splitGap':4,'closeLeft':.7,'closeRight':.5}}]}
    normal.get_by_label('Open CL-A1 design for normal').set_input_files({'name':'clamp.json','mimeType':'application/json','buffer':json.dumps(design).encode()})
    normal.get_by_label('Design band').select_option('0')
    normal.get_by_role('button',name='Apply selected clamp band').click()
    expect(view.get_by_role('button',name='Radial gap · 1 mm')).to_be_visible()
    expect(view.get_by_role('button',name='Free split · 4 mm')).to_be_visible()
    expect(view.get_by_role('button',name='Left closure · 0.7 mm')).to_be_visible()
    expect(view.get_by_role('button',name='Right closure · 0.5 mm')).to_be_visible()
    expect(normal.get_by_role('button',name='Export diagnostics')).to_be_disabled()



def rotation_analysis(page):
    chooser=page.get_by_label('What do you want to check?')
    chooser.select_option('rotation')
    rot=page.locator('[data-editable-module=rotation]')
    expect(rot.get_by_label('Friction coefficient μ')).to_have_value('')
    rot.get_by_role('button',name='Run Rotational Slip').click()
    expect(rot.get_by_role('status')).to_contain_text('resolved nodal')
    rot.get_by_role('button',name='Open Normal Contact').click()
    normal=page.locator('[data-editable-module=normal]')
    bridge=normal.get_by_role('button',name='Use in Rotational Slip')
    examples=normal.get_by_label('Example case inputs')
    copy=normal.get_by_role('button',name='Copy as editable inputs')
    expect(bridge).to_be_disabled()
    for fixture,reason in [('CL-NORMAL-SEGMENT','Segment is not converted'),('CL-NORMAL-OPEN','resolved Normal Contact'),('CL-NORMAL-SYMMETRIC',None)]:
        examples.select_option(fixture)
        page.once('dialog',lambda d:d.accept())
        copy.click()
        normal.get_by_role('button',name='Run clamp analysis').click()
        if reason:
            expect(normal.get_by_text(reason,exact=False)).to_be_visible(timeout=25000)
            expect(bridge).to_be_disabled()
        else:
            expect(bridge).to_be_enabled(timeout=25000)
    with page.expect_download() as installed:
        normal.get_by_role('button',name='Export results').click()
    reference=json.loads(Path(installed.value.path()).read_text())
    left=normal.get_by_label('Left bolt closure (mm)')
    left.fill('1.01')
    expect(bridge).to_be_disabled()
    left.fill('1')
    expect(bridge).to_be_disabled()
    normal.get_by_role('button',name='Run clamp analysis').click()
    expect(bridge).to_be_enabled(timeout=25000)
    bridge.click()
    expect(chooser).to_have_value('rotation')
    expect(rot.get_by_text('Nodal installation inputs copied.',exact=False)).to_be_visible()
    expect(rot.get_by_label('Friction coefficient μ')).to_have_value('')
    for label,value in [('Friction coefficient μ','0.3'),('Tangential stiffness (N/mm³)','100'),('Cap iteration tolerance','0.000001')]:
        rot.get_by_label(label).fill(value)
    twist=rot.get_by_label('Signed pipe rotations (rad)')
    twist.fill('0,0.0002,0.001,0,-0.001,0')
    rot.get_by_role('button',name='Run Rotational Slip').click()
    expect(rot.get_by_role('status')).to_contain_text('matching rebuilt installation',timeout=25000)
    expect(rot.get_by_text('First sampled sliding:',exact=False)).to_be_visible()
    expect(rot.get_by_role('img',name='Torque (N·m) vs signed rotation')).to_be_visible()
    expect(rot.get_by_label('Inspect accepted increment')).to_have_value('2')
    with page.expect_download() as result:
        rot.get_by_role('button',name='Export rotation result').click()
    receipt=json.loads(Path(result.value.path()).read_text())
    assert receipt['verification']['matched'] and len(receipt['acceptedHistory'])==6
    assert receipt['verification']['expected']==receipt['verification']['actual']
    first=next(s for s in receipt['acceptedHistory'] if s['sliding']>0)
    assert first['rotation']==0.001
    assert any(s['torque']>0 for s in receipt['acceptedHistory']) and any(s['torque']<0 for s in receipt['acceptedHistory'])
    if os.environ.get('FEA_SCREENSHOT_DIR'):
        rot.locator('.ring-results').screenshot(path=str(Path(os.environ['FEA_SCREENSHOT_DIR'])/f'rotational-slip-{page.viewport_size["width"]}.png'))
    with page.expect_download() as case:
        rot.get_by_role('button',name='Save rotation case').click()
    twist.fill('0')
    expect(rot.get_by_role('button',name='Export rotation result')).to_be_disabled()
    expect(rot.get_by_text('Out of date:',exact=False)).to_be_visible()
    page.once('dialog',lambda d:d.accept())
    rot.get_by_label('Open saved rotation case').set_input_files(case.value.path())
    expect(twist).to_have_value('0,0.0002,0.001,0,-0.001,0')
    rot.get_by_label('Friction coefficient μ').fill('0')
    rot.get_by_role('button',name='Run Rotational Slip').click()
    expect(rot.get_by_text('Friction is off',exact=False)).to_be_visible(timeout=25000)
    with page.expect_download() as zero:
        rot.get_by_role('button',name='Export rotation result').click()
    assert json.loads(Path(zero.value.path()).read_text())['values']['peakTorque']==0
    reference['values']['left']+=3
    page.once('dialog',lambda d:d.accept())
    rot.get_by_label('Open saved Normal Contact result').set_input_files(
        {'name':'bad-contact.json','mimeType':'application/json','buffer':json.dumps(reference).encode()})
    expect(twist).to_have_value('')
    for label,value in [('Friction coefficient μ','0.3'),('Tangential stiffness (N/mm³)','100'),('Cap iteration tolerance','0.000001')]:
        rot.get_by_label(label).fill(value)
    twist.fill('0,0.0002')
    rot.get_by_role('button',name='Run Rotational Slip').click()
    expect(rot.get_by_role('status')).to_contain_text('Installation mismatch',timeout=25000)
    expect(rot.get_by_role('button',name='Export rotation result')).to_be_disabled()
    expect(rot.get_by_role('img',name='Torque (N·m) vs signed rotation')).to_have_count(0)
    chooser.select_option('normal')
    examples.select_option('CL-NORMAL-LOW-CLOSURE')
    page.once('dialog',lambda d:d.accept())
    copy.click()
    normal.get_by_role('button',name='Run clamp analysis').click()
    expect(bridge).to_be_enabled(timeout=25000)
    page.once('dialog',lambda d:d.accept())
    bridge.click()
    for label,value in [('Friction coefficient μ','0.3'),('Tangential stiffness (N/mm³)','100'),('Cap iteration tolerance','0.000001')]:
        rot.get_by_label(label).fill(value)
    twist.fill('0,0.0002,0.0006,0,-0.0005,0')
    rot.get_by_role('button',name='Run Rotational Slip').click()
    expect(rot.get_by_role('status')).to_contain_text('Incomplete rotation history',timeout=25000)
    with page.expect_download() as partial:
        rot.get_by_role('button',name='Export accepted steps and diagnostics').click()
    prefix=json.loads(Path(partial.value.path()).read_text())
    assert prefix['resolution']=='accepted-prefix' and prefix['stoppedAt'] is not None
    assert 0<len(prefix['acceptedHistory'])<6 and all(step['accepted'] for step in prefix['acceptedHistory'])
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')



def combined_analysis(page):
    chooser=page.get_by_label('What do you want to check?')
    chooser.select_option('combined')
    combined=page.locator('[data-editable-module=combined]')
    run=combined.get_by_role('button',name='Run Combined Slip')
    motion=combined.get_by_label('Pipe motion pairs (rad, mm)')
    expect(page.get_by_role('complementary',name='What this analysis tells you')).to_contain_text('Both directions share one local friction limit')
    expect(motion).to_have_value('')
    run.click()
    expect(combined.get_by_role('status')).to_contain_text('resolved nodal')
    combined.get_by_role('button',name='Open Normal Contact').click()
    normal=page.locator('[data-editable-module=normal]')
    bridge=normal.get_by_role('button',name='Use in Combined Slip')
    examples=normal.get_by_label('Example case inputs')
    copy=normal.get_by_role('button',name='Copy as editable inputs')
    for fixture in ('CL-NORMAL-SEGMENT','CL-NORMAL-OPEN','CL-NORMAL-SYMMETRIC'):
        examples.select_option(fixture)
        page.once('dialog',lambda d:d.accept())
        copy.click()
        normal.get_by_role('button',name='Run clamp analysis').click()
        status=normal.get_by_role('status')
        if fixture=='CL-NORMAL-SEGMENT':
            expect(normal.get_by_text('Segment is not converted',exact=False)).to_be_visible(timeout=25000)
            expect(bridge).to_be_disabled()
        elif fixture=='CL-NORMAL-OPEN':
            expect(status).to_contain_text('Unresolved',timeout=25000)
            expect(bridge).to_be_disabled()
        else:
            expect(bridge).to_be_enabled(timeout=25000)
    normal.get_by_label('Left bolt closure (mm)').fill('1.01')
    expect(bridge).to_be_disabled()
    normal.get_by_label('Left bolt closure (mm)').fill('1')
    normal.get_by_role('button',name='Run clamp analysis').click()
    expect(bridge).to_be_enabled(timeout=25000)
    with page.expect_download() as saved_normal:
        normal.get_by_role('button',name='Export results').click()
    baseline=json.loads(Path(saved_normal.value.path()).read_text())
    bridge.click()
    expect(chooser).to_have_value('combined')
    expect(combined.get_by_text('Axial movement limit for this pipe:',exact=False)).to_be_visible()
    expect(combined.get_by_label('Friction coefficient μ')).to_have_value('')
    def set_friction(mu='0.3'):
        for label,value in [('Friction coefficient μ',mu),('Tangential stiffness (N/mm³)','100'),('Cap iteration tolerance','0.000001')]:
            combined.get_by_label(label).fill(value)
    set_friction()
    motion.fill('0,0\n0.0002')
    run.click()
    expect(combined.get_by_role('status')).to_contain_text('exactly two signed numbers')
    mixed='0,0\n0.0002,0.015\n0.0006,0.05\n0,0.02\n-0.0005,-0.04\n0,0'
    motion.fill(mixed)
    run.click()
    expect(combined.get_by_role('status')).to_contain_text('matching rebuilt installation',timeout=25000)
    expect(combined.get_by_role('img',name='Torque (N·m) vs signed rotation')).to_be_visible()
    expect(combined.get_by_role('img',name='Axial force (N) vs displacement')).to_be_visible()
    expect(combined.get_by_text('Peak local use of the shared friction limit:',exact=False)).to_be_visible()
    export=combined.get_by_role('button',name='Export combined slip result')
    with page.expect_download() as saved_result:
        export.click()
    data=json.loads(Path(saved_result.value.path()).read_text())
    assert data['kind']=='cl-combined' and data['verification']['matched']
    assert data['input']['path']==[[0,0],[.0002,.015],[.0006,.05],[0,.02],[-.0005,-.04],[0,0]]
    assert len(data['acceptedHistory'])==6
    assert any(s['torque']!=0 and s['axialForce']!=0 for s in data['acceptedHistory'])
    pairs=[point for step in data['acceptedHistory'] for point in step['traction']]
    assert any(abs(x['force'][0])>1 and abs(x['force'][1])>1 for x in pairs)
    assert max((math.hypot(*x['force'])-x['cap'] for x in pairs))<.002
    assert .99 <= data['sharedFriction']['peak'] <= 1.00001
    if os.environ.get('FEA_SCREENSHOT_DIR'):
        combined.locator('.ring-results').screenshot(path=str(Path(os.environ['FEA_SCREENSHOT_DIR'])/f'combined-slip-{page.viewport_size["width"]}.png'))
    with page.expect_download() as saved_case:
        combined.get_by_role('button',name='Save combined slip case').click()
    motion.fill('0,0')
    expect(export).to_be_disabled()
    page.once('dialog',lambda d:d.accept())
    combined.get_by_label('Open saved combined slip case').set_input_files(saved_case.value.path())
    expect(motion).to_have_value(mixed)
    motion.fill('0,0\n0,0.06\n0,-0.06')
    run.click()
    expect(combined.get_by_role('status')).to_contain_text('Calculated',timeout=25000)
    with page.expect_download() as axial:
        export.click()
    axial_result=json.loads(Path(axial.value.path()).read_text())
    assert abs(axial_result['values']['peakTorque'])<1e-5 and axial_result['values']['peakAxial']>0
    set_friction('0')
    motion.fill(mixed)
    run.click()
    expect(combined.get_by_text('Friction is off',exact=False)).to_be_visible(timeout=25000)
    with page.expect_download() as zero:
        export.click()
    unloaded=json.loads(Path(zero.value.path()).read_text())
    assert unloaded['values']['peakTorque']==0 and unloaded['values']['peakAxial']==0
    assert unloaded['sharedFriction']['peak'] is None
    baseline['values']['right']+=5
    page.once('dialog',lambda d:d.accept())
    combined.get_by_label('Open saved Normal Contact result').set_input_files(
        {'name':'mismatched-contact.json','mimeType':'application/json','buffer':json.dumps(baseline).encode()})
    expect(motion).to_have_value('')
    set_friction()
    motion.fill(mixed)
    run.click()
    expect(combined.get_by_role('status')).to_contain_text('Installation mismatch',timeout=25000)
    expect(export).to_be_disabled()
    expect(combined.get_by_role('img',name='Axial force (N) vs displacement')).to_have_count(0)
    chooser.select_option('normal')
    examples.select_option('CL-NORMAL-LOW-CLOSURE')
    page.once('dialog',lambda d:d.accept())
    copy.click()
    normal.get_by_role('button',name='Run clamp analysis').click()
    expect(bridge).to_be_enabled(timeout=25000)
    page.once('dialog',lambda d:d.accept())
    bridge.click()
    set_friction()
    motion.fill(mixed)
    run.click()
    expect(combined.get_by_role('status')).to_contain_text('Incomplete paired motion history',timeout=25000)
    with page.expect_download() as incomplete:
        combined.get_by_role('button',name='Export accepted steps and diagnostics').click()
    partial=json.loads(Path(incomplete.value.path()).read_text())
    assert partial['resolution']=='accepted-prefix'
    assert partial['stoppedAt']=={'rotationRad':.0002,'axialMm':.015}
    assert len(partial['acceptedHistory'])==1 and partial['acceptedHistory'][0]['accepted']
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def comparison_analysis(page):
    def accept_replace(dialog):
        dialog.accept()
    page.on('dialog',accept_replace)
    chooser=page.get_by_label('What do you want to check?')
    compare=page.get_by_role('button',name='Compare checks')
    analysis=page.get_by_role('button',name='Analysis',exact=True)
    pane=page.locator('[data-operating-comparison]')
    normal=page.locator('[data-editable-module=normal]')
    rotation=page.locator('[data-editable-module=rotation]')
    combined=page.locator('[data-editable-module=combined]')
    like=pane.get_by_role('heading',name='Like-for-like service comparison')
    copy_twist=pane.get_by_role('button',name='Copy Combined Slip twist into Rotational Slip')
    compare.click()
    expect(like).to_have_count(0)
    if combined.count():
        expect(pane.locator('.ring-canvas').filter(has=page.get_by_role('heading',name='Combined Slip',exact=True)).get_by_text('Incomplete history.',exact=False)).to_be_visible()
        expect(copy_twist).to_have_count(0)
    pane.get_by_role('button',name='Open Normal Contact',exact=True).click()
    expect(chooser).to_have_value('normal')
    normal.get_by_label('Example case inputs').select_option('CL-NORMAL-SYMMETRIC')
    normal.get_by_role('button',name='Copy as editable inputs').click()
    run_normal=normal.get_by_role('button',name='Run clamp analysis')
    run_normal.click()
    bridge=normal.get_by_role('button',name='Use in Combined Slip')
    expect(bridge).to_be_enabled(timeout=25000)
    bridge.click()
    for label,value in [('Friction coefficient μ','0.3'),('Tangential stiffness (N/mm³)','100'),('Cap iteration tolerance','0.000001')]:
        combined.get_by_label(label).fill(value)
    motion='0,0\n0.0002,0.015\n0.0006,0.05\n0,0.02\n-0.0005,-0.04\n0,0'
    combined.get_by_label('Pipe motion pairs (rad, mm)').fill(motion)
    combined.get_by_role('button',name='Run Combined Slip').click()
    expect(combined.get_by_role('status')).to_contain_text('matching rebuilt installation',timeout=25000)
    with page.expect_download() as combined_json:
        combined.get_by_role('button',name='Export combined slip result').click()
    compare.click()
    expect(like).to_have_count(0)
    copy_twist.click()
    expect(chooser).to_have_value('rotation')
    history=rotation.get_by_label('Signed pipe rotations (rad)')
    expect(history).to_have_value('0\n0.0002\n0.0006\n0\n-0.0005\n0')
    expect(rotation.get_by_label('Friction coefficient μ')).to_have_value('0.3')
    run_rotation=rotation.get_by_role('button',name='Run Rotational Slip')
    run_rotation.click()
    expect(rotation.get_by_role('status')).to_contain_text('matching rebuilt installation',timeout=25000)
    with page.expect_download() as twist_json:
        rotation.get_by_role('button',name='Export rotation result').click()
    compare.click()
    expect(like).to_be_visible()
    expect(pane.get_by_text('Total normal contact:',exact=False)).to_be_visible()
    pane.get_by_text('Show signed reactions at each tested step',exact=True).click()
    t=json.loads(Path(twist_json.value.path()).read_text())['acceptedHistory']
    c=json.loads(Path(combined_json.value.path()).read_text())['acceptedHistory']
    assert len(t)==len(c)==6
    for i,(a,b) in enumerate(zip(t,c)):
        cells=pane.locator('tbody tr').nth(i).locator('td > span:last-child').all_text_contents()
        ref=[i+1,a['rotation'],b['axial'],a['torque']/1000,b['torque']/1000,b['axialForce']]
        assert len(cells)==6 and all(math.isclose(float(x),y,rel_tol=6e-7,abs_tol=1e-9) for x,y in zip(cells,ref)), (cells,ref)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if os.environ.get('FEA_SCREENSHOT_DIR'):
        pane.get_by_text('Show signed reactions at each tested step',exact=True).click()
        pane.screenshot(path=str(Path(os.environ['FEA_SCREENSHOT_DIR'])/f'compare-checks-{page.viewport_size["width"]}.png'))
    print(f'comparison {page.viewport_size["width"]}px: first sampled sliding twist {next((i+1 for i,s in enumerate(t) if s["sliding"]),None)}, combined {next((i+1 for i,s in enumerate(c) if s["sliding"]),None)}; max combined |axial| {max(abs(s["axialForce"]) for s in c):.3f} N')
    analysis.click()
    friction=rotation.get_by_label('Friction coefficient μ')
    friction.fill('0.2')
    compare.click()
    expect(pane.get_by_text('Inputs changed. Run again to calculate.',exact=True)).to_be_visible()
    expect(like).to_have_count(0)
    analysis.click()
    run_rotation.click()
    expect(rotation.get_by_role('status')).to_contain_text('matching rebuilt installation',timeout=25000)
    compare.click()
    expect(pane.get_by_text('Different friction inputs.',exact=False)).to_be_visible()
    analysis.click()
    friction.fill('0.3')
    history.fill('0\n0.0002')
    run_rotation.click()
    expect(rotation.get_by_role('status')).to_contain_text('matching rebuilt installation',timeout=25000)
    compare.click()
    expect(pane.get_by_text('Different twist histories.',exact=False)).to_be_visible()
    pane.get_by_role('button',name='Open Normal Contact',exact=True).click()
    normal.get_by_label('Left bolt closure (mm)').fill('1.02')
    run_normal.click()
    expect(bridge).to_be_enabled(timeout=25000)
    compare.click()
    expect(pane.get_by_text('Different installations.',exact=False)).to_be_visible()
    expect(like).to_have_count(0)
    page.remove_listener('dialog',accept_replace)


def local_structure_analysis(page):
    page.get_by_label('What do you want to check?').select_option('local')
    local=page.locator('[data-editable-module=local]')
    purpose=page.get_by_role('complementary',name='What this analysis tells you')
    expect(purpose).to_contain_text('How much does an ear or web bend')
    expect(purpose).to_contain_text('does not find local loads from slip')
    region=local.get_by_label('Local region')
    length=local.get_by_label('Free length (mm)')
    width=local.get_by_label('Out-of-plane width (mm)')
    fy=local.get_by_label('Transverse force Fy (N)')
    run=local.get_by_role('button',name='Run local structure')
    export=local.get_by_role('button',name='Export local results')
    status=local.get_by_role('status')
    drawing=local.get_by_role('group',name='Interactive local strip dimensions and loads')
    expect(width).to_have_value('')
    run.click()
    expect(status).to_contain_text('Cannot run')
    expect(region).to_be_focused()
    expect(export).to_be_disabled()
    region.select_option('ear')
    local.get_by_text('Optional sources & example cases').click()
    design={'schema':'CL-A1.R02','bands':[{'geometry':{},'lugs':[
        {'lever':81,'thickness':12,'rootWidth':54,'earE':200000},
        {'lever':85,'thickness':13,'rootWidth':57,'earE':205000}]}],
        'empiricalPlate':{'plates':[{'width':91,'depth':15}]},'loads':{'Fx':9999,'Fy':9999}}
    local.get_by_label('Open CL-A1 design for local structure').set_input_files(
        {'name':'CL-A1-R02.json','mimeType':'application/json','buffer':json.dumps(design).encode()})
    local.get_by_label('Local design band').select_option('0')
    local.get_by_label('Local ear split').select_option('1')
    local.get_by_role('button',name='Apply selected design geometry').click()
    expect(status).to_contain_text('4 design fields copied')
    expect(length).to_have_value('85')
    expect(fy).to_have_value('')
    expect(local.get_by_text('bolt line treated as strip end',exact=False)).to_be_visible()
    drawing.get_by_role('button',name='Length · 85 mm').locator('.ring-callout').click()
    expect(length).to_be_focused()
    expect(length.locator('../..')).to_have_class('ring-number is-linked')
    length.fill('90')
    expect(drawing.get_by_role('button',name='Length · 90 mm')).to_be_visible()
    drawing.get_by_role('button',name='Width · 57 mm').press('Enter')
    expect(width).to_be_focused()
    expect(drawing.locator('[data-dimension=width]')).to_have_class('ring-dimension is-linked')
    local.get_by_label('Local example case').select_option('CL-LOCAL-4')
    page.once('dialog',lambda d:d.accept())
    local.get_by_role('button',name='Copy local example inputs').click()
    expect(export).to_be_disabled()
    expect(fy).to_have_value('-1000')
    run.click()
    expect(status).to_contain_text('Calculated',timeout=25000)
    with page.expect_download() as d:
        export.click()
    receipt=json.loads(Path(d.value.path()).read_text())
    assert receipt['schema']=='fea-workbench.local-strip-result/1'
    x=receipt['input']; actual=receipt['values']
    assert x['Fx']==0 and x['Fy']==-1000 and x['M']==-20000
    assert abs(actual['ry']-1000)<.02 and abs(actual['mz']-120000)<.02
    I=x['width']*x['depth']**3/12
    hand=(x['Fy']*x['length']**3/3+x['M']*x['length']**2/2)/(x['E']*I)
    assert math.isclose(actual['uy'],hand,rel_tol=.1) and actual['uy']<0
    local.get_by_label('Field view').select_option('displacement')
    expect(local.get_by_role('img',name='Solved displacement shape with amplified display')).to_be_visible()
    local.get_by_label('Field view').select_option('stress')
    expect(local.get_by_role('img',name='Solved element-mean von Mises stress')).to_be_visible()
    print(f'local {page.viewport_size["width"]}px ear: FEA {actual["uy"]:.6f} mm; beam {hand:.6f} mm; root {actual["mz"]:.2f} N-mm')
    if os.environ.get('FEA_SCREENSHOT_DIR'):
        drawing.screenshot(path=str(Path(os.environ['FEA_SCREENSHOT_DIR'])/f'local-strip-{page.viewport_size["width"]}.png'))
    with page.expect_download() as saved:
        local.get_by_role('button',name='Save local case').click()
    fy.fill('1000')
    expect(export).to_be_disabled()
    expect(local.get_by_text('Out of date:',exact=False)).to_be_visible()
    page.once('dialog',lambda d:d.accept())
    local.get_by_label('Open editable Local Structure case').set_input_files(saved.value.path())
    expect(fy).to_have_value('-1000')
    expect(export).to_be_disabled()
    region.select_option('web')
    local.get_by_label('Local design band').select_option('0')
    local.get_by_label('Local shoe plate').select_option('0')
    local.get_by_role('button',name='Apply selected design geometry').click()
    expect(status).to_contain_text('2 design fields copied')
    expect(length).to_have_value('')
    expect(width).to_have_value('15')
    expect(local.get_by_label('In-plane depth (mm)')).to_have_value('91')
    expect(local.get_by_label('Young’s modulus (MPa)')).to_have_value('')
    local.get_by_label('Local example case').select_option('CL-LOCAL-5')
    page.once('dialog',lambda d:d.accept())
    local.get_by_role('button',name='Copy local example inputs').click()
    run.click()
    expect(status).to_contain_text('Calculated',timeout=25000)
    with page.expect_download() as d:
        export.click()
    web=json.loads(Path(d.value.path()).read_text())
    assert web['input']['region']=='web' and abs(web['values']['rx']+2000)<.02 and abs(web['values']['mz']+90000)<.02
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def joint_geometry_analysis(page):
    page.get_by_label('What do you want to check?').select_option('joint')
    joint=page.locator('[data-editable-module=joint]')
    status=joint.get_by_role('status')
    run=joint.get_by_role('button',name='Run joint geometry')
    purpose=page.get_by_role('complementary',name='What this analysis tells you')
    expect(purpose).to_contain_text('bolt hole or tapered gusset')
    run.click()
    expect(status).to_contain_text('Cannot run')
    joint.get_by_text('Optional sources & example cases').click()
    fixtures=joint.get_by_label('Joint example case')
    copy=joint.get_by_role('button',name='Copy joint example inputs')
    fixtures.select_option('CL-JOINT-2')
    copy.click()
    drawing=joint.get_by_role('group',name='Interactive joint geometry dimensions')
    drawing.get_by_role('button',name='Center X · 35 mm').press('Enter')
    x=joint.get_by_label('Hole center X (mm)')
    expect(x).to_be_focused()
    expect(x.locator('../..')).to_have_class('ring-number is-linked')
    x.fill('34')
    expect(drawing.get_by_role('button',name='Center X · 34 mm')).to_be_visible()
    x.fill('35')
    run.click()
    expect(status).to_contain_text('Calculated',timeout=25000)
    def result(button='Export joint results'):
        with page.expect_download() as out:
            joint.get_by_role('button',name=button).click()
        return json.loads(Path(out.value.path()).read_text())
    bearing=result()
    assert bearing['diagnostics'].get('pinContact') is None
    assert math.isclose(bearing['values']['bearingY'],600*math.pi/2,rel_tol=1e-7)
    ideal=35*bearing['reference']['bearingY']-3*bearing['reference']['bearingX']
    assert math.isclose(bearing['values']['mz'],-ideal,abs_tol=.02)
    expect(joint.get_by_text('No pin contact.',exact=False)).to_be_visible()
    joint.get_by_label('Hole load model').select_option('elastic-pin')
    expect(joint.get_by_label('Peak bearing pressure (MPa)')).to_have_count(0)
    for label,value in [('Hole center X (mm)','50'),('Hole center Y (mm)','0'),('Mesh subdivisions (count)','4'),
                        ('Radial pin clearance (mm)','.05'),('Pin-core travel (mm)','.02'),('Pin travel direction (deg)','0'),
                        ('Pin Young’s modulus (MPa)','210000'),('Pin Poisson ratio','.3'),
                        ('Constrained core radius fraction','.3'),('Pin radial elements (count)','3'),
                        ('Maximum contact updates (count)','64'),('Gap tolerance (mm)','.0000001'),
                        ('Complementarity tolerance (N·mm)','.0001')]:
        joint.get_by_label(label,exact=True).fill(value)
    run.click()
    expect(status).to_contain_text('Calculated',timeout=25000)
    expect(joint.get_by_text('No active contact points.',exact=False)).to_be_visible()
    assert result()['values']['bearingX']==0
    joint.get_by_label('Pin-core travel (mm)').fill('.15')
    run.click()
    expect(status).to_contain_text('Calculated',timeout=25000)
    pin=result()
    assert pin['input']['bearingPressure']==0 and pin['reference'] is None
    assert pin['diagnostics']['pinContact']['active']>0 and pin['values']['bearingX']>0
    assert abs(pin['values']['bearingY'])<1e-5
    joint.get_by_label('Maximum contact updates (count)').fill('1')
    expect(joint.get_by_role('button',name='Export joint results')).to_be_disabled()
    run.click()
    expect(status).to_contain_text('Unresolved contact',timeout=25000)
    expect(joint.get_by_label('Field view')).to_have_count(0)
    assert result('Export joint diagnostics')['values'] is None
    fixtures.select_option('CL-JOINT-4')
    page.once('dialog',lambda d:d.accept())
    copy.click()
    expect(joint.get_by_label('Hole load model')).to_have_count(0)
    expect(drawing.get_by_role('button',name='Tip depth · 20 mm')).to_be_visible()
    run.click()
    expect(status).to_contain_text('Calculated',timeout=25000)
    g=result()
    assert g['input']['model']=='gusset' and g['values']['uy']<0
    assert abs(g['values']['mz']+g['input']['M']+g['input']['length']*g['input']['Fy'])<.02
    with page.expect_download() as saved:
        joint.get_by_role('button',name='Save joint case').click()
    joint.get_by_role('button',name='New joint case').click()
    joint.get_by_label('Open editable Joint Geometry case').set_input_files(saved.value.path())
    expect(joint.get_by_label('Free-end depth (mm)')).to_have_value('20')
    design={'schema':'CL-A1.R02','bands':[{'geometry':{}}],'empiricalPlate':{'plates':[{'width':88,'depth':11}]},
            'loads':{'Fy':99999}}
    joint.get_by_label('Open CL-A1 design for joint geometry').set_input_files(
        {'name':'joint-source.json','mimeType':'application/json','buffer':json.dumps(design).encode()})
    joint.get_by_label('Joint design band').select_option('0')
    joint.get_by_label('Joint shoe plate').select_option('0')
    joint.get_by_role('button',name='Apply selected joint geometry').click()
    expect(joint.get_by_label('Root depth (mm)')).to_have_value('88')
    expect(joint.get_by_label('Out-of-plane thickness (mm)')).to_have_value('11')
    expect(joint.get_by_label('Free-end depth (mm)')).to_have_value('20')
    expect(joint.get_by_label('End Fy (N)')).to_have_value('-500')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print(f'joint {page.viewport_size["width"]}px: eccentric root moment {bearing["values"]["mz"]:.3f} N-mm; pin {pin["values"]["bearingX"]:.3f} N')


def evidence_analysis(page):
    button=page.get_by_role('button',name='Evidence',exact=True)
    button.click()
    expect(button).to_have_attribute('aria-pressed','true')
    panel=page.locator('[data-workbench-evidence]')
    expect(panel.get_by_role('heading',name='What the evidence supports')).to_be_visible()
    expect(panel.locator('[data-evidence-module]')).to_have_count(7)
    expect(panel.get_by_text('no matched full-assembly physical validation',exact=False)).to_be_visible()
    ring=panel.locator('[data-evidence-module=ring]')
    expect(ring.get_by_text('Conditional measured comparison',exact=False)).to_be_visible()
    expect(ring.get_by_role('link',name='Ring A, original test table')).to_have_attribute('href',re.compile(r'#page=105$'))
    expect(ring.get_by_role('link',name='Ring B, original test table')).to_have_attribute('href',re.compile(r'#page=106$'))
    for key,title in [('split','Split Clamp'),('normal','Normal Contact'),('rotation','Rotational Slip'),
                      ('combined','Combined Slip'),('local','Local Structure'),('joint','Joint Geometry')]:
        panel.locator(f'[data-evidence-module={key}]').get_by_text(title,exact=True).click()
    expect(panel.get_by_text('No matched paired motion and force/torque history',exact=False)).to_be_visible()
    expect(panel.get_by_text('Travel-controlled pin',exact=True)).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    panel.get_by_role('button',name='Open Joint Geometry check').click()
    expect(page.get_by_label('What do you want to check?')).to_have_value('joint')
    expect(page.get_by_label('What do you want to check?')).to_be_focused()
    expect(panel).to_be_hidden()
    page.get_by_role('button',name='Benchmarks',exact=True).click()
    expect(page.get_by_label('Benchmark case')).to_be_visible()


def production_navigation(page):
    build=page.get_by_role('button',name='FEA Workbench',exact=True)
    workbench=page.get_by_role('heading',name='FEA Workbench',exact=True)
    panel=page.locator('.app-content')
    page.reload(wait_until='domcontentloaded')
    expect(workbench).to_be_visible(timeout=60000)
    expect(panel).to_have_attribute('data-active-tab','fea-benchmarks')

    # Delay only the ordinary module response, not its bytes. Switching tabs
    # before that load resolves must not let the old render overwrite FEA.
    pattern=re.compile(r'/tabs/interchange-config-tab\.js(?:\?|$)')
    held=[]
    hold=lambda route:held.append(route)
    page.route(pattern,hold)
    with page.expect_request(pattern):
        page.get_by_role('button',name='Interchange Config',exact=True).click()
    expect(panel).to_have_attribute('data-active-tab','interchange-config')
    build.click()
    expect(workbench).to_be_visible()
    assert len(held)==1
    held[0].continue_()
    page.unroute(pattern,hold)
    assert page.evaluate("import('./tabs/interchange-config-tab.js?v=standalone-2').then(()=>true)")
    expect(workbench).to_be_visible()
    expect(panel).to_have_attribute('data-active-tab','fea-benchmarks')

    legacy=page.get_by_role('button',name='Engineering Calculations',exact=True)
    legacy.click()
    expect(page.get_by_role('tablist',name='Engineering Calculations sections')).to_be_visible(timeout=60000)
    expect(panel).to_have_attribute('data-active-tab','engineering-calculations')
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_role('tablist',name='Engineering Calculations sections')).to_be_visible(timeout=60000)
    build.click()
    expect(workbench).to_be_visible()
    assert page.locator('[data-engineering-tabs]').count()==1


def run_browser_journeys(browser,base,production=False,restore=False):
    for prefix,width in [('',1120),('docs/',390)]:
        page=browser.new_page(viewport={'width':width,'height':900},accept_downloads=True)
        if production and restore:
            page.add_init_script("if (!sessionStorage.feaTestStarted) { sessionStorage.feaTestStarted='1';"
                "localStorage.setItem('format-converters.activeTabId','fea-benchmarks'); }")
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        entry='index.html' if production else '__fea_browser_test__.html'
        page.goto(f'{base}/{prefix}{entry}',wait_until='domcontentloaded')
        if production:
            expect(page.get_by_role('button',name='FEA Workbench',exact=True)).to_be_visible(timeout=90000)
            expect(page.locator('.app-content .tab-error, .model-converters-tab--error')).to_have_count(0)
        analysis_case(page)
        run_cases(page)
        run_falsifiers(page)
        installation_cases(page)
        slip_cases(page)
        structure_cases(page)
        page.get_by_role('button',name='Analysis',exact=True).click()
        clamp_analysis(page)
        rotation_analysis(page)
        combined_analysis(page)
        comparison_analysis(page)
        page.get_by_role('button',name='Analysis',exact=True).click()
        local_structure_analysis(page)
        joint_geometry_analysis(page)
        evidence_analysis(page)
        if production:
            page.get_by_role('button',name='Analysis',exact=True).click()
            production_navigation(page)
        assert not errors,errors
        mode='actual shell' if production else 'registrar harness'
        print(f'{prefix or "root"} {width}px [{mode}]: 7 editable checks, comparison, evidence and 35 reference replays passed',flush=True)
        page.close()


def main():
    launch={}
    if os.environ.get('FEA_CHROME_EXECUTABLE'):
        launch['executable_path']=os.environ['FEA_CHROME_EXECUTABLE']
    elif os.environ.get('FEA_CHROME_CHANNEL'):
        launch['channel']=os.environ['FEA_CHROME_CHANNEL']
    handler=functools.partial(Handler,directory=ROOT)
    http.server.ThreadingHTTPServer.request_queue_size=128
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(**launch)
                run_browser_journeys(browser,f'http://127.0.0.1:{server.server_port}',
                    os.environ.get('FEA_BROWSER_FULL_APP')=='1',os.environ.get('FEA_BROWSER_RESTORE_WORKBENCH')=='1')
                browser.close()
        finally:
            server.shutdown()


if __name__=='__main__':
    main()
