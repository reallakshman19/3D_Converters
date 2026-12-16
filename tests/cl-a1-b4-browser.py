"""Actual isolated workspace bytes; no substitute solver or mocked inputs."""
import json, pathlib, copy, os
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parents[1];P=R/'converters/engineering-calculations/supports/cl-a1';OUT=R/'b4-browser';OUT.mkdir(exist_ok=True)
K=['Fx','Fy','Fz','Mx','My','Mz'];z=dict.fromkeys(K,0)
g={'radius':100,'width':50,'bandThickness':8,'bandE':200000,'pipeThickness':10,'pipeE':200000,'pipeNu':.3,'lugCompliance':0};b={'k':100000,'area':100,'loss':0,'eccentricity':0,'delta':.15,'force':10000};l={'segmentsPerHalf':6,'splitAngleDeg':0,'shoeAngleDeg':270,'shoeHalfWidthDeg':0,'foundationStiffness':100,'tangentStiffness':30,'forceTolerance':.001,'maxIterations':150,'serviceMode':'displacement','serviceY':0,'serviceZ':0}
bands=[{'geometry':g,'splits':[[b],[b]],'installation':{'mode':'closure','gap':0,'serviceGapChange':0,'tolerance':1e-5},'contactModel':'local','local':dict(l,stationX=x),'mu':.3} for x in [-250,250]]
settings={'referenceX':0,'pipeG':77000,'steps':2,'maxNewton':120,'maxOuter':100,'forceTolerance':.01,'relaxation':.65,'loadPath':[dict(z,Fx=1000,Fz=-200,My=10000,steps=2),dict(z,Fx=-500,Fz=100,steps=2),dict(z,steps=2)]}
base={'schema':'CL-A1.R02','source':{},'bands':bands,'loads':z,'offset':[0,0,0],'section':{},'welds':[],'serviceModel':'coupled','coupled':settings}
results=[];errors=[]
def check(name,cond,detail=None):
    results.append(dict(name=name,passed=bool(cond),detail=detail));print(name,bool(cond),flush=True);assert cond,name
def download(p,selector):
    with p.expect_download(timeout=15000) as d:p.locator(selector).click()
    return json.loads(pathlib.Path(d.value.path()).read_text())
def load(p,c):
    p.locator('#open').set_input_files({'name':'case.json','mimeType':'application/json','buffer':json.dumps(c).encode()});p.wait_for_function("document.querySelector('#output').textContent.includes('Inputs changed')");p.locator('#calculate').click()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);p=browser.new_page(viewport={'width':1250,'height':850},accept_downloads=True);p.on('pageerror',lambda e:errors.append(str(e)))
    modules={f.name:f.read_text() for f in P.glob('*.mjs')};html=(P/'index.html').read_text().replace('<script type="module" src="./workspace.mjs"></script>','');p.set_content(html)
    p.evaluate(r'''async (files)=>{const urls={};function url(n){if(urls[n])return urls[n];let code=files[n].replace(/(from\s*['"])\.\/([^'"]+)(['"])/g,(_,a,b,c)=>a+url(b)+c);return urls[n]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));}await import(url('workspace.mjs'));}''',modules)
    load(p,base);a=download(p,'#export')['result'];check('01-rigid reference',a['coupled']['status']=='conditional' and a['bands'][0]['service']['pipeWall'] is None)
    for i in range(2):
        p.get_by_label('Parent pipe wall',exact=True).nth(i).select_option('modal');p.get_by_label('Effective axial strip width (mm)',exact=True).nth(i).fill('50');p.get_by_label('Maximum circumferential harmonic',exact=True).nth(i).fill('3')
    p.locator('#calculate').click();r=download(p,'#export')['result'];check('02-modal wall explicit UI and feedback',r['coupled']['status']=='conditional' and abs(r['coupled']['path'][0]['normal'][0]-a['coupled']['path'][0]['normal'][0])>1 and r['bands'][0]['service']['pipeWall']['mode2Ovality']>0);p.get_by_text('Pipe wall harmonic coefficients',exact=True).first.click();p.locator('#output').screenshot(path=str(OUT/'modal-contact.png'))
    p.get_by_text('Explicit rectangular shoe load-path cuts',exact=True).click();p.get_by_role('button',name='Add rectangular shoe cut').click();p.get_by_label('Cut name / actual web, gusset or base',exact=True).fill('Illustrative web');p.get_by_label('Cut load path',exact=True).select_option('all')
    for key,val in [('Cut X width (mm)',40),('Cut Y depth (mm)',10),('Cut centroid X (mm)',0),('Cut centroid Y (mm)',0),('Cut centroid Z (mm)',-80),('Elastic stress limit (MPa)',200),('Even sampling grid (2–80)',12),('Torsion series terms (5–150)',40)]:p.get_by_label(key,exact=True).fill(str(val))
    p.locator('#calculate').click();a=download(p,'#export');cut=a['result']['shoeCuts'][0];check('03-signed achieved cut envelope',cut['achievedEnvelope']['peak']['equivalent']>0 and cut['requested']['wrench']['Fx']==0);p.locator('#output').screenshot(path=str(OUT/'shoe-cut.png'))
    saved=download(p,'#save');load(p,saved);check('04-roundtrip exact result',a==download(p,'#export'))
    c=copy.deepcopy(saved);c['shoeCuts'][0]['scope']='band1';load(p,c);r=download(p,'#export')['result']['shoeCuts'][0];check('05-station achieved no fabricated demand',r.get('requested') is None and r['achievedEnvelope']['peak']['equivalent']>0)
    c=copy.deepcopy(saved);c['shoeCuts'][0]['width']=None;load(p,c);r=download(p,'#export')['result'];check('06-missing cut data warning nonblocking',r['shoeCuts'][0].get('warning') and r['coupled']['status']=='conditional')
    c=copy.deepcopy(saved);c['bands'][0]['local']['shellWidth']=None;load(p,c);r=download(p,'#export')['result'];check('07-missing wall geometry diagnostic',r['coupled']['status']=='unknown' and any('explicit effective axial' in w for w in r['coupled']['warnings']))
    p.set_viewport_size({'width':390,'height':844});load(p,saved);check('08-mobile no horizontal overflow',not p.evaluate('document.documentElement.scrollWidth > innerWidth'));p.screenshot(path=str(OUT/'mobile.png'));browser.close()
check('09-page errors',not errors,errors);(OUT/'receipt.json').write_text(json.dumps(dict(mode='isolated verified HTML/modules with import URLs rewritten; deployed host not executed',checks=results,errors=errors),indent=2))
