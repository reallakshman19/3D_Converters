"""Run from repository root with Python Playwright and CHROMIUM_PATH set."""
import os, json
import http.server,threading
server=http.server.ThreadingHTTPServer(("127.0.0.1",8060),http.server.SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever,daemon=True).start()
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox'])
 page=b.new_page(accept_downloads=True)
 page.on('pageerror',lambda e:print('ERROR',e))
 page.goto('http://127.0.0.1:8060/',wait_until='domcontentloaded')
 page.set_default_timeout(12000)
 for case in sys.argv[1:] or ['first','verified','disabled','case','missing','zero','process','space','config','staging','bad']:
  page.evaluate(r"""async name=>{
   const dir='/v045/tabs/xml-cii-2019-standalone/ui-adapted/';
   const state=(await import(dir+'xml-cii-adapted-state.js')).createXmlCiiAdaptedWorkflowState();
   const panel=await import(dir+'xml-cii-adapted-output-run.js');
   const events=await import(dir+'xml-cii-adapted-events-smart.js');
   let sourceText=await (await fetch('/Benchmarks/'+(['first','verified','disabled'].includes(name)?'1885Sjson/FirstpassXML':'XML-CII-2019/SYS-6-S8810010-01.xml'))).text();
   if(name==='case')sourceText=sourceText.replaceAll('NodeNumber>', 'NODENUMBER>').replaceAll('Branchname>', 'BranchName>');
   if(name==='missing')sourceText=sourceText.replace(/<Weight>.*?<\/Weight>/g,'');
   if(name==='zero')sourceText=sourceText.replace(/<Weight>.*?<\/Weight>/g,'<Weight>0</Weight>');
   if(name==="process")sourceText=sourceText.replace(/<(Temperature|Pressure)>[\s\S]*?<\/\1>/g,"");
   if(name==='space')sourceText='   '+sourceText.replace(/^\uFEFF/,'');
   if(name==='bad')sourceText=sourceText.slice(0,300);
   state.sourceText=sourceText;state.sourceKind='xml';state.options.outputMode='both';state.activePhaseId='output-run';
   if(name==='config')state.supportConfigJson='{invalid';
   if(name==='staging'){state.xml229StagedSourceReceipt={phase:'FAILED'};state.stagedJsonText='broken';}
   if(['verified','disabled'].includes(name))state.stagedJsonText=await (await fetch('/Benchmarks/1885Sjson/Sjson.json')).text();
   window.ref={current:state};
   const card=document.createElement('div');document.body.replaceChildren(card);
   const render=()=>{panel.renderStandaloneOutputRunPanel(card,ref,render);events.bindAdaptedWorkflowEvents(card,ref,render)};
   render();
  }""",case)
  if case=='disabled':
   page.get_by_label('Recover rigid weights',exact=False).uncheck()
  page.locator('[data-action=run]').click()
  page.wait_for_function('ref.current.result !== null && !ref.current.running',timeout=90000)
  info=page.evaluate("""()=>{const r=ref.current.result;return [r.ok,r.error?.slice(-200),r.ciiText?.length,[...new Set(r.diagnostics?.warnings?.map(x=>x.split(':')[0]))],document.body.innerText.includes('CII generated with warnings')]}""")
  print(case,info,flush=True)
  buttons=page.locator('[data-action=download-cii]')
  if case=='bad':
   assert not info[0] and buttons.first.is_disabled()
   continue
  assert info[0] and info[2] and info[4] and buttons.count()==2
  code={'verified':'CII_WEIGHT_RECOVERED','disabled':'CII_WEIGHT_NOT_WRITTEN','config':'CII_CONFIG_SKIPPED','staging':'CII_STAGED_SKIPPED','first':'CII_WEIGHT_NOT_WRITTEN','process':'CII_PROCESS_SOURCE_GAPS',
        'case':'CII_XML_NORMALIZED','space':'CII_XML_NORMALIZED'}.get(case,'CII_WEIGHT_INCOMPLETE')
  assert code in info[3]
  expected=page.evaluate('ref.current.result.ciiText').encode()
  assert b'#$ ELEMENTS' in expected

  import xml.etree.ElementTree as ET
  with page.expect_download() as iso:
   page.locator('[data-action=download-uxml]').click()
  assert iso.value.suggested_filename.endswith('.uxml')
  root=ET.fromstring(iso.value.path().read_bytes())
  assert root.attrib['schemaVersion']=='uxml-topology-v1'
  assert json.loads(root.find('Header').attrib['data'])['axes']['stored']['up']=='+Z'
  assert len(root.findall('Segments/Item'))>0
  if case=='verified':
   raw=[json.loads(x.attrib['data'])['rawAttributes'] for x in root.findall('Components/Item')]
   assert sum('XML-STAGED-ELBOW' in x for x in raw)==11
   assert sum('ISO_RIGID_CONTACT' in x.attrib['data'] for x in root.findall('Diagnostics/Item'))==2
   assert sum('XML-RIGID-CONTACT-SOURCES' in x for x in raw)==2
   page.get_by_label('Use verified rigid first contact').uncheck()
   page.get_by_label('Use verified staged elbows').uncheck()
   with page.expect_download() as plain:
    page.locator('[data-action=download-uxml]').click()
   original=plain.value.path().read_bytes()
   assert b'XML-STAGED-ELBOW' not in original
   assert b'XML-RIGID-CONTACT-SOURCES' not in original and original.count(b'ISO_MULTIPLE_RESTS')==2
   assert len(ET.fromstring(original).findall('LossContract/Item'))==4
   assert sum('XML-RESTORED-BOUNDARY' in x for x in raw)==4
   assert sum('XML-COMPONENT-REF' in x for x in raw)==27
   assert abs(sum(x.get('PIPETOOLS-COMPONENT-MASS-KG',0) for x in raw)-1418.2)<1e-6
   losses=[json.loads(x.attrib['data']) for x in root.findall('LossContract/Item')]
   assert len(losses)==4 and all(not x['written'] for x in losses)
   assert abs(sum(x['kg'] for x in losses)-51.6)<1e-6
   assert all(x['review']['stagedWeights']['PSIWEIGHT']=='0kg' for x in losses)
   with page.expect_download() as dl:
    page.locator('[data-action=download-weight-assignments]').click()
   evidence=json.loads(dl.value.path().read_bytes())
   assert evidence['assignedKg']==1418.2 and len(evidence['rows'])==27
   assert all(row['verified'] for row in evidence['rows'])
   with page.expect_download() as dl:
    page.locator('[data-action=download-omitted-weights]').click()
   omitted=json.loads(dl.value.path().read_bytes())
   assert omitted['omittedKg']==51.6 and len(omitted['rows'])==4
   assert len({r['reference'] for r in evidence['rows']+omitted['rows']})==31
   assert [(r['originalNode'],r['pointReview']['node']) for r in omitted['rows']]==[
    ('2210',None),('1930',1930),('2120',2120),('2200',2200)]
   assert all(not r['pointReview']['written'] for r in omitted['rows'])
   assert omitted['rows'][0]['pointReview']['status']=='different-owner'
   assert sum(r['weight'] for r in evidence['rows'] if r['restoredBoundary'])==179
   reviews=page.evaluate('ref.current.result.restraintAudit.coverage.sources.filter(s=>s.review).map(s=>s.review)')
   assert sum(r['classification']=='coincident-group' for r in reviews)==25
   assert sum(r['classification']=='pipeline-location' for r in reviews)==6
   assert page.evaluate('ref.current.result.restraintAudit.summary.provenanceGaps')==0
   assert page.evaluate("ref.current.result.restraintAudit.records.filter(r=>r.source.kind==='original-xml-completed').length")==6
   assert page.evaluate('ref.current.result.restraintAudit.coverage.summary.failed')==0
   assert page.evaluate('ref.current.result.restraintAudit.summary.failed')==0
  if case=='disabled':
   assert 'CII_WEIGHT_RECOVERED' not in info[3]
   assert page.locator('[data-action=download-weight-assignments]').count()==0
   assert page.evaluate('ref.current.result.diagnostics.omissions.omittedKg')==1469.8
  if case == 'first':
   with page.expect_download() as report:
    page.locator('[data-action=download-omitted-weights]').click()
   review=json.loads(report.value.path().read_bytes())
   assert len(review['rows']) == 31 and review['omittedKg'] == 1469.8
   assert all(r['originalNode'] and r['reference'] for r in review['rows'])
   assert len({r['reference'] for r in review['rows']}) == 31
   assert all(r['review']=='No staged JSON' for r in review['rows'])
  for btn in buttons.all():
   with page.expect_download() as dl:btn.click()
   assert dl.value.path().read_bytes()==expected
   assert dl.value.suggested_filename.lower().endswith(".cii")
  print('downloads',buttons.count(),flush=True)
