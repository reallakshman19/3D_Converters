"""Actual CL-A1 host renderer and iframe with pinned source bytes. Test harness
is not the deployed application. Prefer native HTTP; otherwise route fulfillment
serves unchanged local bytes (no import rewriting). Actual private source opt-in."""
import copy, functools, http.server, json, os, pathlib, threading, urllib.parse
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parents[1]; OUT=R/'b5-browser';OUT.mkdir(exist_ok=True)
P='converters/engineering-calculations/supports/cl-a1/index.html'; HOST='tabs/engineering-cla1-workspace.js'
HTML='''<!doctype html><meta charset="utf-8"><main id="host"></main><script type="module">import {includeClA1Workspace,renderClA1Workspace,CL_A1_WORKSPACE_ID} from './tabs/engineering-cla1-workspace.js';const r=includeClA1Workspace([],[{id:'SUPPORT',count:0}]);document.querySelector('#host').innerHTML=renderClA1Workspace();document.body.dataset.catalog=String(r.definitions[0].id===CL_A1_WORKSPACE_ID&&r.families[0].count===1);</script>'''
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path=='/cl-a1-host-test.html':
   self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.end_headers();self.wfile.write(HTML.encode());return
  super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(R)));threading.Thread(target=server.serve_forever,daemon=True).start()
source_path=os.environ.get('CL_A1_B1_SOURCE'); assert source_path, 'Actual private source path required for this replay'
source=json.loads(pathlib.Path(source_path).read_text());h=source['historical'][0];z=dict.fromkeys(['Fx','Fy','Fz','Mx','My','Mz'],0)
g={'radius':h['od']/2,'width':h['width'],'bandThickness':8,'bandE':200000,'pipeThickness':min(5,h['od']/8),'pipeE':200000,'pipeNu':.3,'lugCompliance':0};b={'k':100000,'area':100,'loss':0,'delta':.1,'eccentricity':0}
case={'schema':'CL-A1.R02','source':{},'bands':[{'geometry':g,'installation':{'mode':'closure','gap':0,'serviceGapChange':0,'tolerance':1e-5},'splits':[[b],[b]],'mu':h['mu'],'contactModel':'membrane'}],'loads':z,'offset':[0,0,0],'section':{},'welds':[]}
checks=[];errors=[];requests=[]
def check(name,cond):
 checks.append({'name':name,'passed':bool(cond)});print(name,bool(cond),flush=True);assert cond,name
def download(page,frame,selector):
 with page.expect_download(timeout=15000) as d:frame.locator(selector).click()
 return json.loads(pathlib.Path(d.value.path()).read_text())
def load(frame,c):
 frame.locator('#open').set_input_files({'name':'case.json','mimeType':'application/json','buffer':json.dumps(c).encode()});frame.get_by_text('Inputs changed; calculate to refresh.',exact=True).wait_for();frame.locator('#calculate').click()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--no-proxy-server']);ctx=browser.new_context(accept_downloads=True,viewport={'width':1280,'height':850});p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));mode='native localhost HTTP harness';navError=None
 try:
  p.goto(f'http://127.0.0.1:{server.server_port}/cl-a1-host-test.html',timeout=6000);p.locator('iframe').wait_for(timeout=5000)
 except Exception as e:
  navError=str(e);p.close();p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));mode='HTTP route fulfillment harness with exact module and iframe bytes; not deployed'
  origin='https://cl-a1-verification.invalid'
  def route(r):
   u=urllib.parse.urlsplit(r.request.url);requests.append(u.path)
   if u.netloc!='cl-a1-verification.invalid':return r.abort()
   if u.path=='/cl-a1-host-test.html':return r.fulfill(status=200,content_type='text/html; charset=utf-8',body=HTML)
   f=R/u.path.lstrip('/')
   if f.is_file() and (u.path.startswith('/converters/engineering-calculations/supports/cl-a1/') or u.path=='/'+HOST):return r.fulfill(status=200,content_type='text/html; charset=utf-8' if f.suffix=='.html' else 'text/javascript; charset=utf-8',body=f.read_bytes())
   return r.fulfill(status=404,body='Not found')
  ctx.route('**/*',route)
  try:p.goto(origin+'/cl-a1-host-test.html',timeout=10000)
  except Exception as e:
   navError+='; '+str(e);ctx.unroute('**/*');p.close();p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));mode='isolated exact workspace bytes with rewritten import URLs; host NOT_RUN'
   base=R/P;modules={f.name:f.read_text() for f in base.parent.glob('*.mjs')};html=base.read_text().replace('<script type=\"module\" src=\"./workspace.mjs\"></script>','');p.set_content(html)
   p.evaluate(r'''async(files)=>{const urls={};function url(n){if(urls[n])return urls[n];let code=files[n].replace(/(from\s*['"])\.\/([^'"]+)(['"])/g,(_,a,b,c)=>a+url(b)+c);return urls[n]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));}await import(url('workspace.mjs'));}''',modules)
 print('MODE',mode,flush=True)
 isolated=mode.startswith('isolated');fr=p if isolated else p.frame_locator('iframe')
 if not isolated:
  p.locator('iframe').wait_for();check('01 actual catalog registration',p.locator('body').get_attribute('data-catalog')=='true')
  check('02 sandbox download capability','allow-downloads' in p.locator('iframe').get_attribute('sandbox').split())
  check('03 exact standalone and iframe route',p.locator('iframe').get_attribute('src').endswith(P) and p.get_by_role('link',name='Open full workspace').get_attribute('href')==p.locator('iframe').get_attribute('src'))
 fr.get_by_label('Contact calculation',exact=True).first.wait_for(timeout=12000);check('04 real workspace initialized',fr.locator('#calculate').is_visible())
 load(fr,case);plain=download(p,fr,'#export');check('05 base calculation',plain['result']['bands'][0]['normal']>0 and plain['result']['empiricalComparison'] is None)
 fr.locator('#source-import').set_input_files(source_path);fr.get_by_label('Historical pressure reference (comparison only)',exact=True).wait_for(timeout=15000);check('06 actual private source imported',fr.get_by_label('Historical pressure reference (comparison only)',exact=True).locator('option').count()==19)
 fr.get_by_label('Historical pressure reference (comparison only)',exact=True).select_option(h['id']);fr.locator('#calculate').click();v=download(p,fr,'#export');q=v['result']['empiricalComparison'][0];check('07 reference selected, no silent ratio',q['reference'] and q['comparisons'] is None)
 check('08 source selection does not modify mechanics',v['result']['bands']==plain['result']['bands'])
 fr.get_by_label('Actual pipe OD series',exact=True).select_option(h['lookupScheduleId']);fr.get_by_role('button',name='Use selected series OD as actual pipe radius').click();fr.locator('#calculate').click();v=download(p,fr,'#export');q=v['result']['empiricalComparison'][0];check('09 exact OD lineage enables numeric comparison',all(q['matches'].values()) and q['comparisons'] is not None)
 check('10 reference versus actual distinction',q['computed']['fixedStateAxialBound']>=0 and q['computed']['achievedAxial'] is None and q['reference']['axialMin']>0)
 saved=download(p,fr,'#save');load(fr,saved);check('11 exact save reopen export',download(p,fr,'#export')==v)
 fr.get_by_label('Band width (mm)',exact=True).fill(str(h['width']+1));fr.locator('#calculate').click();r=download(p,fr,'#export')['result'];check('12 mismatch preserves calculation',r['bands'][0]['normal']>0 and r['empiricalComparison'][0]['comparisons'] is None and not r['empiricalComparison'][0]['matches']['width'])
 load(fr,saved);fr.get_by_label('Interface friction coefficient',exact=True).fill(str(h['mu']+.01));fr.locator('#calculate').click();r=download(p,fr,'#export')['result'];check('13 coefficient mismatch',not r['empiricalComparison'][0]['matches']['mu'] and r['empiricalComparison'][0]['comparisons'] is None)
 bad=copy.deepcopy(saved);bad['bands'][0]['empiricalReferenceId']='unavailable';load(fr,bad);r=download(p,fr,'#export')['result'];check('14 absent reference does not block mechanics',r['bands'][0]['normal']>0 and r['empiricalComparison'][0]['reference'] is None)
 bad=copy.deepcopy(saved);bad['bands'][0]['splits'][0][0]['k']=None;load(fr,bad);r=download(p,fr,'#export')['result'];check('15 unresolved mechanics no computed bound',r['empiricalComparison'][0]['computed'] is None and r['empiricalComparison'][0]['comparisons'] is None)
 load(fr,saved);fr.get_by_label('Historical pressure reference (comparison only)',exact=True).select_option('');fr.locator('#calculate').click();check('16 reference optional',download(p,fr,'#export')['result']['empiricalComparison'] is None)
 if not isolated:
  with p.expect_popup(timeout=10000) as pop:p.get_by_role('link',name='Open full workspace').click()
  standalone=pop.value;standalone.locator('#calculate').wait_for(timeout=15000);check('17 actual standalone link opens separate workspace',standalone.url.endswith(P));standalone.close()
 # Save a source-free case to demonstrate export doesn't invent embedded data.
 load(fr,case);check('18 source-free save contains no private source',not download(p,fr,'#save').get('sourceLibrary'))
 p.set_viewport_size({'width':390,'height':844});check('19 mobile iframe viewport',fr.locator('html').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1'));p.screenshot(path=str(OUT/'host-mobile.png'))
 check('20 browser page errors',not errors);browser.close()
server.shutdown();(OUT/'receipt.json').write_text(json.dumps({'mode':mode,'nativeNavigationError':navError,'checks':checks,'errors':errors,'deployedHost':'NOT_RUN','routedAssetCount':len(requests),'privateSourceValuesInReceipt':False},indent=2))
