"""Native Chromium workspace replay using actual modules; isolated, not deployed host."""
import json,os,pathlib
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parents[1];out=R/'empirical-browser';out.mkdir(exist_ok=True);P=R/'converters/engineering-calculations/supports/cl-a1'
source=pathlib.Path(os.environ['CL_A1_B1_SOURCE']);db=json.loads(source.read_text());h=db['historical'][0];l=db['legacy'][0];checks=[];errors=[]
def ck(name,x):
 checks.append({'name':name,'pass':bool(x)});print(name,bool(x),flush=True);assert x,name
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);ctx=browser.new_context(accept_downloads=True,viewport={'width':1280,'height':900});page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content((P/'index.html').read_text().replace('<script type="module" src="./workspace.mjs"></script>',''))
 page.evaluate(r'''async(files)=>{const urls={};function url(n){if(urls[n])return urls[n];let code=files[n].replace(/(from\s*['"])\.\/([^'"]+)(['"])/g,(_,a,b,c)=>a+url(b)+c);return urls[n]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));}await import(url('workspace.mjs'));}''',{f.name:f.read_text() for f in P.glob('*.mjs')})
 def dump(sel):
  with page.expect_download(timeout=10000) as d:page.locator(sel).click()
  return json.loads(pathlib.Path(d.value.path()).read_text())
 def load(c):page.locator('#open').set_input_files({'name':'case.json','mimeType':'application/json','buffer':json.dumps(c).encode()});page.get_by_text('Inputs changed; calculate to refresh.',exact=True).wait_for();page.locator('#calculate').click()
 page.get_by_label('Assembly service model',exact=True).select_option('empirical');ck('01 separate empirical mode',page.get_by_label('Minimum prescribed service pressure (MPa)',exact=True).is_visible() and page.get_by_label('Axial stiffness (N/mm)',exact=True).count()==0)
 page.locator('#source-import').set_input_files(str(source));page.get_by_label('Historical pressure benchmark',exact=True).wait_for();ck('02 source selection',page.get_by_label('Historical pressure benchmark',exact=True).locator('option').count()==19)
 page.get_by_label('Historical pressure benchmark',exact=True).select_option(h['id']);page.get_by_role('button',name='Apply selected historical pressure inputs',exact=True).click();page.locator('#calculate').click();v=dump('#export');r=v['result']['empiricalDesign']['bands'][0];ck('03 original pressure/torque result',r['historical']['matchesInput'] and abs(r['result']['min']['axial']-h['frictionMin'])<1e-6 and r['historical']['rounding']['torqueCeiling5Nm']==h['torqueRounded'])
 ck('04 actual bolt allocation not fabricated',r['result']['installation']['bolts']==[])
 # explicit per-split inputs, no inference from source
 page.get_by_text('Actual split 1 installation targets (optional)',exact=True).click()
 for label,value in [('Equal-sharing fasteners in this split',2),('Individual bolt stress area (mm²)',100),('Individual nominal diameter (mm)',16),('Nut factor',.2),('Prevailing torque (Nm)',1),('Bolt stress limit (MPa)',100)]:page.get_by_label(label,exact=True).first.fill(str(value))
 page.locator('#calculate').click();r=dump('#export')['result']['empiricalDesign']['bands'][0];ck('05 editable per-bolt torque',abs(r['result']['installation']['bolts'][0]['torque']-(h['groupForce']/4*.2*16/1000+1))<1e-8)
 page.get_by_label('Band width (mm)',exact=True).fill(str(h['width']+1));page.locator('#calculate').click();r=dump('#export')['result']['empiricalDesign']['bands'][0];ck('06 edits invalidate source equality but retain result',not r['historical']['matchesInput'] and r['result']['min']['normal']>0)
 page.get_by_text('Optional legacy shoe directional capacity',exact=True).click();page.get_by_role('button',name='Enable legacy shoe calculation',exact=True).click();page.get_by_text('Optional legacy shoe directional capacity',exact=True).click();page.get_by_label('Legacy structural benchmark',exact=True).select_option(l['id']);page.get_by_role('button',name='Apply selected legacy benchmark inputs',exact=True).click();page.locator('#calculate').click();v=dump('#export');r=v['result']['empiricalDesign']['legacy'];ck('07 legacy source 14 comparisons',r['sourceInputsMatch'] and len(r['checks'])==14 and all(x['match'] for x in r['checks']))
 saved=dump('#save');load(saved);ck('08 exact save reopen export',dump('#export')==v)
 bad=json.loads(json.dumps(saved));bad['bands'][0]['empirical']['pmax']=-1;load(bad);r=dump('#export')['result'];ck('09 invalid band warning no aggregate, legacy retained',r['empiricalDesign']['grip'] is None and r['empiricalDesign']['legacy']['sourceInputsMatch'])
 load(saved);page.get_by_label('Assembly service model',exact=True).select_option('independent');ck('10 analytical inputs restored',page.get_by_label('Contact calculation',exact=True).is_visible());page.get_by_label('Assembly service model',exact=True).select_option('empirical');page.locator('#calculate').click();ck('11 empirical values retained through mode switch',dump('#export')['result']['empiricalDesign']==v['result']['empiricalDesign'])
 page.set_viewport_size({'width':390,'height':844});ck('12 mobile no horizontal scroll',page.locator('html').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1'));page.locator('#results').scroll_into_view_if_needed();page.screenshot(path=str(out/'mobile.png'));ck('13 no page errors',not errors);browser.close()
(out/'receipt.json').write_text(json.dumps({'checks':checks,'mode':'isolated native Chromium exact source modules with relative import URL rewriting','deployedHost':'NOT_RUN','pageErrors':errors},indent=2))
