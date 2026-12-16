"""Exact workspace modules in isolated Chromium; not deployed host."""
import json,pathlib
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parents[1];P=R/'converters/engineering-calculations/supports/cl-a1';out=R/'emp05-browser';out.mkdir(exist_ok=True);checks=[];errors=[]
def ck(name,x):
 checks.append({'name':name,'pass':bool(x)});print(name,bool(x),flush=True);assert x,name
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);ctx=browser.new_context(accept_downloads=True,viewport={'width':1280,'height':900});page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content((P/'index.html').read_text().replace('<script type="module" src="./workspace.mjs"></script>',''))
 page.evaluate(r'''async(files)=>{const urls={};function url(n){if(urls[n])return urls[n];let code=files[n].replace(/(from\s*['"])\.\/([^'"]+)(['"])/g,(_,a,b,c)=>a+url(b)+c);return urls[n]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));}await import(url('workspace.mjs'));}''',{f.name:f.read_text() for f in P.glob('*.mjs')})
 def dump(sel):
  with page.expect_download(timeout=10000) as x:page.locator(sel).click()
  return json.loads(pathlib.Path(x.value.path()).read_text())
 def calc():page.locator('#calculate').click();return dump('#export')['result']
 def fill(items):
  for label,v in items:page.get_by_label(label,exact=True).fill(str(v))
 page.get_by_label('Assembly service model',exact=True).select_option('empirical')
 fill([('Actual pipe outer radius (mm)',100),('Band width (mm)',50),('Band thickness (mm; optional stress)',10),('Interface friction coefficient',.3),('Minimum prescribed service pressure (MPa)',1),('Maximum prescribed service pressure (MPa)',2),('Band membrane stress limit (MPa; optional)',40),('Fx axial (N)',100),('Fy lateral (N)',0),('Fz vertical (N)',-10000),('Mx torsion (N·mm)',0),('My (N·mm)',100000),('Mz (N·mm)',100000),('x (mm)',0),('y (mm)',0),('z (mm)',60),('Actual weld plane Z from shoe check origin (mm)',20),('Weld equivalent stress limit (MPa)',140)])
 page.get_by_role('button',name='Add weld segment',exact=True).click();fill([('x1',-50),('y1',0),('x2',50),('y2',0),('Effective throat (mm)',5)])
 panel='Empirical combined load combinations'
 def openpanel():page.get_by_text(panel,exact=True).click()
 def action(name):page.get_by_role('button',name=name,exact=True).click()
 openpanel();action('Enable combined load combinations');openpanel();action('Add signed load combination');openpanel();ck('01 case authoring',page.get_by_label('Combination 1 name',exact=True).is_visible())
 fill([('Combination 1 name','Reverse grip'),('Combination 1 Fx (N)',-18000),('Combination 1 Fy (N)',0),('Combination 1 Fz (N)',0),('Combination 1 Mx (N·mm)',0),('Combination 1 My (N·mm)',100000),('Combination 1 Mz (N·mm)',0)])
 q=calc();e=q['empiricalDesign']['envelope'];ck('02 base plus case',len(e['cases'])==2);ck('03 reverse axial retained',e['cases'][1]['loads']['Fx']==-18000);ck('04 shared offset',e['cases'][1]['offset']==[0,0,60]);ck('05 pressure bases distinct',e['cases'][1]['min']['screens'][0]['utilization']==2*e['cases'][1]['max']['screens'][0]['utilization']);ck('06 governing results visible',page.get_by_text('Combined empirical load envelope',exact=True).is_visible());ck('07 unresolved plate explicit', 'plate' in e['cases'][1]['min']['unknown']);page.get_by_text('Combined empirical load envelope',exact=True).scroll_into_view_if_needed();page.screenshot(path=str(out/'envelope.png'))
 action('Enter separate load point');openpanel();fill([('Combination 1 load point X (mm)',0),('Combination 1 load point Y (mm)',0),('Combination 1 load point Z (mm)',20)]);q=calc();e=q['empiricalDesign']['envelope'];ck('08 separate load point',e['cases'][1]['offset']==[0,0,20]);ck('09 separate weld moment',e['cases'][1]['details']['weld']['wrench']['My']==100000)
 action('Add signed load combination');openpanel();fill([('Combination 2 name','Incomplete'),('Combination 2 Fx (N)',500),('Combination 2 Mx (N·mm)',0)]);q=calc();e=q['empiricalDesign']['envelope'];ck('10 partial input retained',e['cases'][2]['status']=='PARTIAL_INPUT');ck('11 partial grip computed',e['cases'][2]['min']['screens'][0]['utilization']>0);ck('12 no guessed weld',e['cases'][2]['details']['weld'] is None)
 saved=dump('#save');page.locator('#open').set_input_files({'name':'case.json','mimeType':'application/json','buffer':json.dumps(saved).encode()});page.get_by_text('Inputs changed; calculate to refresh.',exact=True).wait_for();ck('13 save/open/export exact',calc()==q)
 page.get_by_label('Assembly service model',exact=True).select_option('independent');page.get_by_label('Assembly service model',exact=True).select_option('empirical');ck('14 mode change preserves cases',calc()==q);openpanel();action('Remove combination 2');ck('15 remove combination',len(calc()['empiricalDesign']['envelope']['cases'])==2);page.set_viewport_size({'width':390,'height':844});ck('16 mobile no horizontal scroll',page.locator('html').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1'));ck('17 no page errors',not errors);browser.close()
(out/'receipt.json').write_text(json.dumps({'checks':checks,'mode':'isolated native Chromium, exact modules with relative URL rewrite','deployedHost':'NOT_RUN','pageErrors':errors},indent=2))
