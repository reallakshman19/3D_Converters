"""Live app: direct CL-A1 to Workbench copies, no source overwrite."""
import functools
import http.server
import importlib.util
import json
import math
import os
import re
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright

spec=importlib.util.spec_from_file_location('cmp_browser',Path(__file__).resolve().parent/'fea-empirical-comparison-browser.py')
h=importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)
ROOT=h.ROOT
load={k:0 for k in ('Fx','Fy','Fz','Mx','My','Mz')}


def band(r,width,mu):
    g={'radius':r,'width':width,'bandThickness':12,'bandE':210000,'pipeThickness':6.15,'pipeE':200000,'pipeNu':.3}
    b={'k':100000,'area':100,'loss':0,'delta':1,'eccentricity':0}
    return {'geometry':g,'installation':{'mode':'closure','gap':.15},'actualFit':{'clampID':2*(r+.15)},
            'feaShared':{'bandNu':.3,'pipePi':0,'splitGap':3},'splits':[[b],[b]],'mu':mu,'contactModel':'membrane'}


def load_case(frame,design):
    frame.locator('#open').set_input_files({'name':'controlled-case.json','mimeType':'application/json','buffer':json.dumps(design).encode()})


def set_number(pane,label,value):
    pane.get_by_label(label,exact=True).fill(str(value))


HOST=b"""<!doctype html><meta name="viewport" content="width=device-width"><main></main>
<script type="module">import {renderClA1Workspace} from './tabs/engineering-cla1-workspace.js';
const main=document.querySelector('main');main.innerHTML=renderClA1Workspace();</script>"""
def exercise(context,base,prefix,width):
    source=context.new_page()
    source.add_init_script("if (!location.search) localStorage.setItem('format-converters.activeTabId','engineering-calculations');")
    errors=[];source.on('pageerror',lambda e:errors.append(str(e)))
    fallback=os.environ.get('FEA_HANDOFF_SOURCE_HARNESS')=='1'
    if fallback:
        source.route(f'{base}/{prefix}index.html',lambda route:route.fulfill(body=HOST,content_type='text/html'))
    source.goto(f'{base}/{prefix}index.html',wait_until='domcontentloaded')
    if not fallback:
        expect(source.get_by_role('button',name='Engineering Calculations',exact=True)).to_be_visible(timeout=90000)
        source.evaluate("""window.dispatchEvent(new CustomEvent('app:switch-tab',{detail:{tabId:'engineering-calculations',context:{calculationId:'SUPPORT.CL_A1.WORKSPACE'}}}))""")
    launch=source.get_by_role('link',name='Open CL-A1 workspace',exact=True)
    source.goto(launch.get_attribute('href',timeout=90000))
    assert len(source.frames)==1
    frame=source
    pane=frame.locator('[data-workbench-handoff]')
    expect(frame.locator('#design-panel')).to_be_visible(timeout=90000)
    original={'schema':'CL-A1.R02','serviceModel':'independent','assemblyBasis':'independent','source':{},'bands':[band(60,53,.24),band(84.15,65,.3)],'loads':load,'offset':[0,0,0],'section':{},'welds':[]}
    load_case(frame,original)
    frame.get_by_label('Interface friction coefficient',exact=True).last.fill('0.3')
    before=h.download(source,frame,'Save input case')
    assert before['bands'][1]['mu']==.3
    def show_handoff():
        guide=frame.locator('[data-workspace-tab="fea-guide"]')
        if guide.is_visible(): guide.click()
        else: frame.get_by_role('button',name='FEA Checks',exact=True).click()
        if not pane.evaluate('(e)=>e.open'): pane.locator('summary').click()
    def show_design():
        tab=frame.locator('[data-workspace-tab="design"]')
        if tab.is_visible():tab.click()
        else:frame.get_by_role('button',name='Design',exact=True).click()
    show_handoff()
    expect(pane.get_by_label('Band for Workbench').locator('option')).to_have_count(3)
    expect(pane.get_by_role('button',name='Prepare selected band')).to_be_disabled()
    pane.get_by_label('Band for Workbench').select_option('1')
    pane.get_by_role('button',name='Prepare selected band').click()
    jump=source.get_by_role('link',name='Open Band 2 copy in FEA Workbench')
    expect(jump).to_be_visible(timeout=10000)
    with context.expect_page() as open_tab:jump.click()
    wb=open_tab.value;wb.on('pageerror',lambda e:errors.append(str(e)))
    chooser=wb.get_by_label('What do you want to check?')
    expect(chooser).to_have_value('normal',timeout=90000)
    assert re.search(r'\?feaDraft=[0-9a-f-]+$',wb.url)
    top=wb.locator('[data-clamp-handoff]')
    normal=wb.locator('[data-editable-module=normal]')
    expect(normal.get_by_label('Pipe outer radius (mm)',exact=True)).to_have_value('84.15')
    expect(normal.get_by_label('Axial band width (mm)',exact=True)).to_have_value('65')
    expect(normal.get_by_label('Normal penalty stiffness (N/mm³)',exact=True)).to_have_value('')
    assert wb.evaluate('window.opener === null')
    assert wb.evaluate("JSON.parse(localStorage.getItem('3d-converters.fea-handoff.'+new URL(location.href).searchParams.get('feaDraft'))).source.mu")==.3
    normal.locator('[data-group="Material & loads"] summary').click()
    normal.get_by_label('Plane model',exact=True).select_option('stress')
    normal.locator('[data-group="Mesh & advanced"] summary').click()
    normal.get_by_label('Contact integration',exact=True).select_option('nodal')
    for label,val in [('Angular elements per half (count)',12),('Clamp radial elements (count)',2),
                      ('Pipe radial elements (count)',2),('Normal penalty stiffness (N/mm³)',100)]:
        set_number(normal,label,val)
    top.get_by_role('button',name='Save Workbench copy').click()
    wb.reload(wait_until='domcontentloaded')
    expect(chooser).to_have_value('normal',timeout=90000)
    expect(normal.get_by_label('Normal penalty stiffness (N/mm³)',exact=True)).to_have_value('100')
    normal.get_by_role('button',name='Run clamp analysis').click()
    normal.get_by_role('button',name='Use in Combined Slip').click(timeout=30000)
    combined=wb.locator('[data-editable-module=combined]')
    expect(combined.get_by_label('Friction coefficient μ')).to_have_value('0.3')
    expect(combined.get_by_label('Pipe motion pairs (rad, mm)')).to_have_value('')
    for label,val in [('Tangential stiffness (N/mm³)',100),('Cap iteration tolerance',.000001)]:
        set_number(combined,label,val)
    path=combined.get_by_label('Pipe motion pairs (rad, mm)')
    path.fill('0,0\n0.0002,0.02\n0.001,0.1')
    combined.get_by_role('button',name='Run Combined Slip').click()
    exp=combined.get_by_role('button',name='Export combined slip result',exact=True)
    expect(exp).to_be_enabled(timeout=45000)
    receipt=h.download(wb,combined,'Export combined slip result')
    assert receipt['verification']['matched'] and receipt['resolution']=='calculated'
    top.get_by_role('button',name='Link completed result to CL-A1').click()
    card=pane.locator('[data-linked-workbench-result]')
    expect(card).to_contain_text('Linked Combined Slip result · Band 2')
    expect(card).to_contain_text('peak absolute axial force')
    stored=wb.evaluate("""()=>JSON.parse(localStorage.getItem('3d-converters.fea-handoff.'+new URL(location.href).searchParams.get('feaDraft')))""")
    assert stored['result']['accepted']==3 and stored['result']['band']==1
    for actual,ref in zip(stored['result']['steps'],receipt['acceptedHistory']):
        assert math.isclose(actual['torque'],ref['torque']/1000,abs_tol=1e-9)
        assert math.isclose(actual['axial'],ref['axialForce'],abs_tol=1e-9)
    show_design()
    assert h.download(source,frame,'Save input case')==before
    show_handoff()
    # Selected band and source revision are both relevant to the original result's status.
    pane.get_by_label('Band for Workbench').select_option('0')
    expect(card).to_contain_text('earlier design or different band')
    pane.get_by_label('Band for Workbench').select_option('1')
    expect(card).to_contain_text('Linked Combined Slip result')
    show_design()
    frame.locator('#bands').get_by_label('Band width (mm)',exact=True).last.fill('66')
    show_handoff()
    expect(card).to_contain_text('earlier design or different band')
    path.fill('0,0')
    top.get_by_role('button',name='Link completed result to CL-A1').click()
    expect(top).to_contain_text('Run Combined Slip to completion')
    assert not errors,errors
    print(f'{prefix or "root"} {width}px: selected Band 2, persisted edit, 3 signed steps, linked receipt, unchanged source, stale controls passed ({"real CL-A1 host harness" if fallback else "actual application"})',flush=True)


def main():
    handler=functools.partial(h.harness.Handler,directory=ROOT)
    http.server.ThreadingHTTPServer.request_queue_size=128
    exe=os.environ.get('FEA_CHROME_EXECUTABLE')
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server,sync_playwright() as p:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=p.chromium.launch(**({'executable_path':exe,'args':['--no-sandbox']} if exe else {}))
        for prefix,width in [('',1120),('docs/',390)]:
            ctx=browser.new_context(viewport={'width':width,'height':900},accept_downloads=True)
            exercise(ctx,f'http://127.0.0.1:{server.server_port}',prefix,width)
            ctx.close()
        browser.close()


if __name__=='__main__':main()
