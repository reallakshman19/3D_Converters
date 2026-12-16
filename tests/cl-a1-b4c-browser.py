"""Real Chromium UI and native downloads, with exact source bytes. Prefer HTTP;
fall back to isolated workspace imports if the environment prohibits localhost."""
import copy, functools, http.server, json, os, pathlib, threading
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parents[1];P=R/'converters/engineering-calculations/supports/cl-a1';OUT=R/'b4c-browser';OUT.mkdir(exist_ok=True)
K=['Fx','Fy','Fz','Mx','My','Mz'];z=dict.fromkeys(K,0)
g={'radius':100,'width':50,'bandThickness':8,'bandE':200000,'pipeThickness':10,'pipeE':200000,'pipeNu':.3,'lugCompliance':0};b={'k':100000,'area':100,'loss':0,'eccentricity':0,'delta':.15,'force':10000};l={'segmentsPerHalf':6,'splitAngleDeg':0,'shoeAngleDeg':270,'shoeHalfWidthDeg':0,'foundationStiffness':100,'tangentStiffness':30,'forceTolerance':.001,'maxIterations':150,'serviceMode':'displacement','serviceY':0,'serviceZ':0,'pipeWallModel':'modal','shellWidth':50,'shellModes':3}
bands=[{'geometry':g,'splits':[[b],[b]],'installation':{'mode':'closure','gap':0,'serviceGapChange':0,'tolerance':1e-5},'contactModel':'local','local':dict(l,stationX=x),'mu':.3} for x in [-250,250]]
settings={'referenceX':0,'pipeG':77000,'steps':2,'maxNewton':120,'maxOuter':100,'forceTolerance':.01,'relaxation':.65,'loadPath':[dict(z,Fx=1000,Fz=-200,My=10000,steps=2),dict(z,Fx=-500,Fz=100,steps=2),dict(z,steps=2)]}
base={'schema':'CL-A1.R02','source':{},'bands':bands,'loads':z,'offset':[0,0,150],'section':{},'welds':[],'serviceModel':'coupled','coupled':settings}
checks=[];errors=[]
def check(name,cond,detail=None):
    checks.append(dict(name=name,passed=bool(cond),detail=detail));print(name,bool(cond),flush=True);assert cond,name
def download(p,selector):
    with p.expect_download(timeout=15000) as d:p.locator(selector).click()
    return json.loads(pathlib.Path(d.value.path()).read_text())
def load(p,c):
    p.locator('#open').set_input_files({'name':'case.json','mimeType':'application/json','buffer':json.dumps(c).encode()});p.wait_for_function("document.querySelector('#output').textContent.includes('Inputs changed')");p.locator('#calculate').click()
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(R)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--no-proxy-server']);p=browser.new_page(viewport={'width':1250,'height':850},accept_downloads=True);p.on('pageerror',lambda e:errors.append(str(e)))
    mode='direct localhost HTTP';navigationError=None
    try:
        p.goto(f'http://127.0.0.1:{server.server_port}/converters/engineering-calculations/supports/cl-a1/index.html',timeout=8000);p.get_by_label('Contact calculation',exact=True).first.wait_for(timeout=5000)
    except Exception as e:
        mode='isolated workspace exact HTML/modules with import URLs rewritten';navigationError=str(e);p.close();p=browser.new_page(viewport={'width':1250,'height':850},accept_downloads=True);p.on('pageerror',lambda e:errors.append(str(e)))
        modules={f.name:f.read_text() for f in P.glob('*.mjs')};html=(P/'index.html').read_text().replace('<script type="module" src="./workspace.mjs"></script>','');p.set_content(html)
        p.evaluate(r'''async(files)=>{const urls={};function url(n){if(urls[n])return urls[n];let code=files[n].replace(/(from\s*['"])\.\/([^'"]+)(['"])/g,(_,a,b,c)=>a+url(b)+c);return urls[n]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));}await import(url('workspace.mjs'));}''',modules)
    print('MODE',mode,flush=True)
    load(p,base);strips=download(p,'#export')['result'];check('01-independent strip regression',strips['coupled']['status']=='conditional')
    p.get_by_label('Axial pipe wall model',exact=True).select_option('continuous')
    for label,v in [('Pipe wall extension left of first station (mm)',100),('Pipe wall extension right of last station (mm)',100),('Axial elements per interval (1–48)',8)]:p.get_by_label(label,exact=True).fill(str(v))
    p.get_by_label('Left modal wall end',exact=True).select_option('free');p.get_by_label('Right modal wall end',exact=True).select_option('free');p.locator('#calculate').click();r=download(p,'#export')['result'];check('02-continuous wall controls and installation',r['coupled']['status']=='conditional' and r['coupled']['stations'][0]['installed']['continuous'] and abs(r['coupled']['stations'][0]['installed']['normal']-strips['coupled']['stations'][0]['installed']['normal'])>1)
    check('03-axial warping and sampled stress',any(v['component']=='axial' for v in r['bands'][0]['service']['pipeWall']['coefficients']) and r['bands'][0]['service']['pipeWall']['peakSampledEquivalent']>0)
    p.locator('#output').screenshot(path=str(OUT/'continuous-wall.png'));case=download(p,'#save');p.get_by_label('Left modal wall end',exact=True).select_option('clamped');p.locator('#calculate').click();q=download(p,'#export')['result'];check('04-end restraint changes actual equilibrium',q['coupled']['status']=='conditional' and abs(q['coupled']['stations'][0]['installed']['normal']-r['coupled']['stations'][0]['installed']['normal'])>1e-3)
    load(p,case);p.locator('summary').filter(has_text='Explicit shoe connection network').click();p.get_by_role('button',name='Enable explicit shoe connection model').click()
    for j,(id,x,y,z0,restraint) in enumerate([('base',0,0,0,'fixed'),('top',0,0,150,'free')]):
        p.get_by_role('button',name='Add connection node').click();p.get_by_label('Node ID',exact=True).nth(j).fill(id)
        for label,v in [('Node X (mm)',x),('Node Y (mm)',y),('Node Z (mm)',z0)]:p.get_by_label(label,exact=True).nth(j).fill(str(v))
        p.get_by_label('Node restraint',exact=True).nth(j).select_option(restraint)
    p.get_by_role('button',name='Add connection member').click();p.get_by_label('From node ID',exact=True).fill('base');p.get_by_label('To node ID',exact=True).fill('top')
    for label,v in [('Member local X width (mm)',40),('Member local Y depth (mm)',10),('Member Young modulus (MPa)',200000),('Member shear modulus (MPa)',77000),('Local X direction global X',1),('Local X direction global Y',0),('Local X direction global Z',0),('Member stress limit (MPa)',250),('Member even sampling grid (2–80)',12),('Member torsion terms (5–150)',60)]:p.get_by_label(label,exact=True).fill(str(v))
    p.get_by_role('button',name='Add load port').click();p.get_by_label('Load port node ID',exact=True).fill('top');p.get_by_label('Load port scope',exact=True).select_option('all');p.locator('#calculate').click();v=download(p,'#export');check('05-actual connection model UI',v['result']['shoeNetwork']['achievedEnvelope']['peak']>0 and v['result']['shoeNetwork']['requestedEnvelope']['peak']>0);p.locator('#output').screenshot(path=str(OUT/'connection-results.png'))
    saved=download(p,'#save');load(p,saved);check('06-save/open/export exact result',download(p,'#export')==v)
    bad=copy.deepcopy(saved);bad['shoeNetwork']['ports'].append({'node':'top','scope':'band1'});load(p,bad);r=download(p,'#export')['result'];check('07-duplicate load allocation diagnosed, contact retained',r['coupled']['status']=='conditional' and any('double-counted' in w for w in r['shoeNetwork']['warnings']))
    bad=copy.deepcopy(saved);bad['coupled']['shellElements']=None;load(p,bad);r=download(p,'#export')['result'];check('08-missing mesh warning/export',r['coupled']['status']=='unknown' and any('axial elements' in w for w in r['coupled']['warnings']))
    p.set_viewport_size({'width':390,'height':844});load(p,saved);check('09-mobile no horizontal overflow',not p.evaluate('document.documentElement.scrollWidth > innerWidth'));p.screenshot(path=str(OUT/'mobile.png'))
    check('10-page errors',not errors,errors);browser.close()
server.shutdown();(OUT/'receipt.json').write_text(json.dumps(dict(mode=mode,navigationError=navigationError,checks=checks,errors=errors,productionHost='NOT_RUN'),indent=2))
