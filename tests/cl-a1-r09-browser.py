import json,os,pathlib,math
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parents[1];out=R/'r09-browser';out.mkdir(exist_ok=True)
html=pathlib.Path(os.environ['CL_A1_UI_HTML']).read_text();db=json.loads(pathlib.Path(os.environ['CL_A1_EMP03_SOURCE']).read_text());receipts=[];errors=[];reopens=mobile=0
start=int(os.environ.get('CL_A1_R09_RESUME_INDEX','0'))
if start:
 previous=json.loads((out/'receipts.json').read_text());receipts=previous['captures'];errors=previous['errors'];reopens=previous['reopens'];mobile=previous['mobile'];assert len(receipts)==start*3
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);ctx=browser.new_context(accept_downloads=True,viewport={'width':1440,'height':1000})
 for idx,d in enumerate(db['drawing']):
  if idx<start:continue
  n=d['nps'];p=ctx.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html,wait_until='load');L=lambda s:p.get_by_label(s,exact=True).first;B=lambda s:p.get_by_role('button',name=s,exact=True).first
  L('Catalogue nominal pipe size').wait_for(timeout=20000);L('Actual pipe material family').select_option('CS');L('Catalogue nominal pipe size').select_option(str(n))
  def export():
   p.locator('#calculate').click()
   with p.expect_download() as ev:p.locator('#export').click()
   return json.loads(pathlib.Path(ev.value.path()).read_text())
  def fill(label,value):
   i=L(label);i.fill(str(value));i.press('Tab')
  def capture(stage):
   j=export();s=j['inputs'];r=j['result'];q=r['empiricalDesign'];b=q['bands'];assert len(s['bands'])==2 and all(x['linkedInputs']['nps']==n for x in s['bands']);assert all(x['geometry']['width']==d['width'] for x in s['bands']);assert all(x['actualFit']['boltDiameter']==d['bolt'] for x in s['bands']);assert all(x['empirical']['groups'][0].get('actualForce') is None for x in s['bands']);assert not any(x.startswith('section:') for x in r['warnings']);rec={'nps':n,'stage':stage,'grip':q.get('grip'),'weld':r.get('weld') and r['weld']['maximum'],'lower':q.get('combined') and q['combined']['lowerBound'],'weldUtil':r.get('weld') and r['weld']['utilization'],'sectionUtil':q.get('combined') and q['combined']['utilization'],'pressure':s['bands'][0]['empirical'].get('pinstall'),'loads':s['loads']};receipts.append(rec);return j
  fresh=capture('fresh linked assembly');assert fresh['result']['weld'] is None and fresh['result']['empiricalDesign']['plate'] is None
  # Explicit user-entered demonstration profile only for gaps. No unsupported source data is invented by application.
  if any(fresh['inputs']['loads'].get(k) is None for k in ['Fx','Fy','Fz','Mx','My','Mz']) or fresh['inputs']['bands'][0]['empirical'].get('pinstall') is None:
   p.get_by_text('Project fallback inputs — fill missing source fields',exact=True).click()
   for k,v in [('Project friction coefficient',.2),('Project minimum pressure (MPa)',.5),('Project maximum pressure (MPa)',1),('Project installation pressure (MPa)',2),('Project Fx (N)',1000),('Project Fy (N)',-1500),('Project Fz (N)',-2500),('Project Mx (N·mm)',0),('Project My (N·mm)',0),('Project Mz (N·mm)',0),('Project offset X (mm)',0),('Project offset Y (mm)',0),('Project offset Z (mm)',100)]:fill(k,v)
   B('Apply project inputs to blanks').click()
  if B('Apply historical shoe and weld trial').count():B('Apply historical shoe and weld trial').click()
  else:
   # Explicitly entered benchmark rectangle, not a claimed actual shoe.
   L('Shoe section topology').select_option('rectangle');fill('Overall section X (mm)',100);fill('Overall section Y (mm)',20);B('Use cut centre at origin').click();L('Weld layout').select_option('all');fill('Template effective weld throat (mm)',4);fill('Template actual weld plane Z (mm)',0);B('Apply section and generated welds').click();fill('Actual cut Z (mm)',0)
  no=capture('explicit geometry without limits');r=no['result'];assert r['weld']['maximum']>=0 and r['weld']['utilization'] is None;assert r['empiricalDesign']['combined']['lowerBound']>=0 and r['empiricalDesign']['combined']['utilization'] is None
  if n==10:p.screenshot(path=str(out/'nps10-no-allowables.png'),full_page=True)
  fill('Actual section elastic stress limit (MPa)',245);fill('Weld equivalent stress limit (MPa)',140);yes=capture('explicit test criteria');q=yes['result'];assert math.isclose(q['weld']['maximum'],r['weld']['maximum']) and math.isclose(q['empiricalDesign']['combined']['lowerBound'],r['empiricalDesign']['combined']['lowerBound']);assert math.isclose(q['weld']['utilization'],q['weld']['maximum']/140)
  if idx%2==0:
   f=out/'roundtrip.json';f.write_text(json.dumps(yes['inputs']));p.locator('#open').set_input_files(str(f));p.wait_for_timeout(250);assert export()==yes;reopens+=1
  if idx in [0,3,6,9,12,15]:
   p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+2');mobile+=1
  print('NPS',n,'3 captures, demand invariant',flush=True);p.close();(out/'receipts.json').write_text(json.dumps({'captures':receipts,'reopens':reopens,'mobile':mobile,'errors':errors},indent=2))
 assert len(receipts)==60 and reopens==10 and mobile==6 and not errors;browser.close()
 print('60 captures; 10 exact reopen; 6 mobile; no page errors',flush=True)
