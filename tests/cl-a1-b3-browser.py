"""Actual isolated Chromium workspace replay; no app or solver mocks."""
import json, pathlib, re, copy, os
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parents[1]; P=R/'converters/engineering-calculations/supports/cl-a1'
OUT=pathlib.Path(os.environ.get('CL_A1_B3_BROWSER_OUT',str(R/'browser-evidence')));OUT.mkdir(exist_ok=True)
K=['Fx','Fy','Fz','Mx','My','Mz'];z=dict.fromkeys(K,0)
g={'radius':100,'width':50,'bandThickness':8,'bandE':200000,'pipeThickness':10,'pipeE':200000,'pipeNu':.3,'lugCompliance':0}
b={'k':100000,'area':100,'loss':0,'eccentricity':0,'delta':.15,'force':10000}
l={'segmentsPerHalf':6,'splitAngleDeg':0,'shoeAngleDeg':270,'shoeHalfWidthDeg':0,'foundationStiffness':100,'tangentStiffness':30,'forceTolerance':1e-5,'maxIterations':120,'serviceMode':'displacement','serviceY':0,'serviceZ':0}
bands=[{'geometry':g,'splits':[[b],[b]],'installation':{'mode':'closure','gap':0,'serviceGapChange':0,'tolerance':1e-5},'contactModel':'local','local':dict(l,stationX=x),'mu':.3} for x in [-250,250]]
settings={'referenceX':0,'pipeG':77000,'steps':4,'maxNewton':120,'maxOuter':100,'forceTolerance':.01,'relaxation':.65}
base={'schema':'CL-A1.R02','source':{},'bands':bands,'loads':z,'offset':[0,0,0],'section':{'A':1000,'Zx':10000,'Zy':10000,'Avx':1000,'Avy':1000,'Zt':10000,'allow':200},'welds':[],'serviceModel':'coupled','coupled':settings}
path=[dict(z,Fx=14000,Mx=1400000,steps=4),dict(z,Fx=-14000,Mx=1400000,steps=4),dict(z,Fx=-14000,Mx=-1400000,steps=4),dict(z,steps=4)]
results=[];errors=[]
def check(name,cond,details=None):
    results.append({'name':name,'pass':bool(cond),'details':details}); print(name, bool(cond),flush=True);assert cond,name
def download(p,selector):
    with p.expect_download(timeout=12000) as d:p.locator(selector).click()
    return json.loads(pathlib.Path(d.value.path()).read_text())
def load(p,c):
    p.locator('#open').set_input_files({'name':'case.json','mimeType':'application/json','buffer':json.dumps(c).encode()});p.wait_for_function("document.querySelector('#output').textContent.includes('Inputs changed')");p.locator('#calculate').click()
def shot(p,name):p.locator('#output').screenshot(path=str(OUT/(name+'.png')))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);p=browser.new_page(viewport={'width':1250,'height':850},accept_downloads=True);p.on('pageerror',lambda e:errors.append(str(e)))
    modules={f.name:f.read_text() for f in P.glob('*.mjs')};html=(P/'index.html').read_text().replace('<script type="module" src="./workspace.mjs"></script>','');p.set_content(html)
    p.evaluate(r"""async (files)=>{const urls={};function url(n){if(urls[n])return urls[n];let code=files[n].replace(/(from\s*['"])\.\/([^'"]+)(['"])/g,(_,a,b,c)=>a+url(b)+c);return urls[n]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));}await import(url('workspace.mjs'));}""",modules)
    load(p,base);check('01-legacy single ramp',download(p,'#export')['result']['coupled']['achievedFactor']==1)
    for i,row in enumerate(path,1):
        p.get_by_role('button',name='Add signed load leg').click()
        for k in K:p.get_by_label(f'Leg {i} {k} ({"N" if k[0]=="F" else "N·mm"})',exact=True).fill(str(row[k]))
        p.get_by_label(f'Leg {i} increments',exact=True).fill(str(row['steps']))
    p.locator('#calculate').click();a=download(p,'#export');r=a['result']['coupled'];check('02-edit four signed legs and reverse',r['status']=='conditional' and r['completedLegs']==4 and r['firstSlip'] and r['path'][-1]['dissipation']>0 and r['achievedWrench']==z and a['result']['pathScreens']['achieved']['section']['value']>0,{'slip':r['firstSlip'],'work':r['path'][-1]['dissipation']});p.get_by_text('Signed service history',exact=True).click();shot(p,'signed-history')
    saved=download(p,'#save');load(p,saved);check('03-save reopen export exact',a==download(p,'#export'))
    c=copy.deepcopy(base);c['coupled']['loadPath']=[dict(z,Fx=15000,steps=4),dict(z,Fx=50000,steps=1),dict(z,steps=4)];load(p,c);r=download(p,'#export')['result'];check('04-overload rollback with final zero',r['coupled']['status']=='partial' and r['coupled']['achievedWrench']['Fx']==15000 and r['coupled']['failed']['requestedWrench']['Fx']==50000 and r['coupled']['requestedWrench']['Fx']==0 and r['pathScreens']['requested']['section']['value']>r['pathScreens']['achieved']['section']['value']);shot(p,'partial-wrench')
    c=copy.deepcopy(base);c['coupled']['loadPath']=[dict(Fx=1,steps=1)];load(p,c);r=download(p,'#export')['result'];check('05-incomplete path warning/export',r['coupled']['status']=='unknown' and r['reactions'] is None and 'six finite' in p.locator('#output').inner_text())
    p.get_by_role('button',name='Clear signed path').click();p.locator('#calculate').click();check('06-clear restores single ramp',download(p,'#export')['result']['coupled']['status']=='conditional')
    p.set_viewport_size({'width':390,'height':844});load(p,saved);check('07-mobile no horizontal overflow',not p.evaluate('document.documentElement.scrollWidth > innerWidth'));p.screenshot(path=str(OUT/'mobile.png'));browser.close()
check('08-page errors',not errors,errors)
(OUT/'browser-receipt.json').write_text(json.dumps({'mode':'isolated exact workspace bytes with module import URL rewrite; deployed host not run','checks':results,'pageErrors':errors},indent=2))
