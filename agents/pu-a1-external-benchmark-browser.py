from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, csv, io, json, os, shutil
parser=argparse.ArgumentParser(description='Actual desktop/mobile external benchmark replay')
parser.add_argument('--app', type=Path, default=Path(__file__).resolve().parent.parent/'converters/engineering-calculations/supports/pu-a1-r10.html')
parser.add_argument('--out', type=Path, default=Path('pu-a1-external-benchmark-evidence'))
args=parser.parse_args();P=args.out;P.mkdir(parents=True,exist_ok=True)
html=args.app.read_text(encoding='utf-8');out=[];errors=[]
def chk(n,c,d=None):
 out.append(dict(id=n,passed=bool(c),detail=d)); assert c,n
with sync_playwright() as p:
 executable=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium')
 b=p.chromium.launch(**({'executable_path':executable} if executable else {}),headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True);page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(html,wait_until='load')
 before=page.evaluate('JSON.stringify(RGWorkspace.getCase())');pl_before=page.evaluate('JSON.stringify(PLWorkspace.getCase())')
 page.locator('#ext-main-tab').click();chk('GF01_tab_navigation',page.locator('#ext-workspace').is_visible() and page.locator('main > nav [aria-selected=true]').count()==1)

 # Individual records are available before running the bulk benchmark.
 catalog=page.evaluate('PUExternalBenchmarks.getRecords()');chk('TR01_catalog',len(catalog)==72 and len({r['id'] for r in catalog})==72 and sum(r['recordedApp'] is not None for r in catalog)==48)
 chk('TR02_initial_state',page.locator('#ext-check-record').is_disabled() and page.locator('#ext-export-record').is_disabled() and page.evaluate('PUExternalBenchmarks.getLoadedRecord()') is None)
 for record in catalog:
  page.locator('#ext-record-select').select_option(record['id']);page.locator('#ext-load-record').click()
  loaded=page.evaluate('PUExternalBenchmarks.getLoadedRecord()');chk('TR_load_'+record['id'],loaded['record']==record and loaded['check'] is None and loaded['evidence']['productionCommit']==record.get('evidence',{'productionCommit':'2103a20f25368225429b5fb3732771d2dfefd792'})['productionCommit'] and bool(record['source']['locator']) and bool(record['explanation']))
  family='observation' if record['kind']=='observation' else record['id'].split('-')[0].lower() if record['kind']=='mechanism' else record['kind']
  drawing=page.locator('#ext-record-detail .pu-record-figure svg');chk('DG_record_'+record['id'],drawing.count()==1 and drawing.get_attribute('data-family')==family and drawing.get_attribute('data-record-id')==record['id'] and drawing.locator('title').count()==1 and drawing.locator('desc').count()==1 and page.locator('.pu-record-figure figcaption').inner_text().strip()!='')
  if record['kind']=='cast':
   chk('CAST_provenance_'+record['id'],loaded['evidence']['productionCommit']=='829fa45aca8aec19bbc5a1b26510a47f7f81d96f' and loaded['evidence']['artifact']==16964671305 and 'thick' in record['basis'])
  if record['kind']=='observation':
   chk('TR_observation_'+record['id'],page.locator('#ext-check-record').is_disabled() and record['reference'] is None and record['recordedApp'] is None)
  else:
   page.locator('#ext-check-record').click();page.wait_for_function('PUExternalBenchmarks.getLoadedRecord()?.check!==null',timeout=30000)
   replay=page.evaluate('PUExternalBenchmarks.getLoadedRecord()')['check']
   chk('TR_check_'+record['id'],replay['recordId']==record['id'] and replay['reproduced'] and replay['inputsMatch'] and replay['app']==record['recordedApp'] and abs(replay['externalError_pct']-100*(replay['app']-record['reference'])/abs(record['reference']))<1e-10,replay)

   if record['kind']=='cast':
    t=record['trial'];live=replay['calculation']['continuumTrial'];chk('CAST_live_trial_'+record['id'],abs(live['outer_mm']-t['trialPlaneStressOuter_mm'])<1e-10 and abs(live['inner_mm']-t['trialPlaneStressInner_mm'])<1e-10 and replay['calculation']['thinness_t_over_rm']>.1 and live['model']['inputs']==t['inputs'])
 # Desktop-specific layout and diagram evidence, using loaded fixtures (not static screenshots).
 for rid,terms in [('SH-1-table',['T = 30 N·m','d = 12 mm']),('CT-OL',['3.5 in','n = 2 U-bolt(s)']),('AVE-17',['pₒ = 50 psi','pᵢ = 0 psi']),('RING-1',['P = 100 N','OD = 200 mm']),('SEAT-3',['Contact = 27.014%','Partial contact / lift-off']),('SECTION-3',['d = 12 mm','N = 5000 N']),('M1-1',['L = 500 mm','F = 100 N']),('CORNELL-1',['Mean-D assumption','E = 451 ksi']),('STEEL-A-MP1-12',['P = 1.2e+4 N','Ring A · MP1']),('TORSION-A',['No comparable app prediction','Evidence scope'])]:
  page.locator('#ext-record-select').select_option(rid);page.locator('#ext-load-record').click()
  svg=page.locator('.pu-record-figure svg');content=svg.text_content()
  # JS compact numeric formatter uses plain decimal strings where supported.
  terms=[t.replace('1.2e+4','12000') for t in terms]
  chk('DG_labels_'+rid,all(t in content for t in terms),content)
  page.locator('#ext-record-inspector').scroll_into_view_if_needed()
  page.locator('#ext-record-detail').screenshot(path=str(P/('diagram-'+rid+'.png')))
 for width in [1024,1280,1440,1920]:
  page.set_viewport_size({'width':width,'height':1000});page.locator('#ext-record-select').select_option('STEEL-A-MP1-12');page.locator('#ext-load-record').click()
  layout=page.locator('.pu-record-grid').evaluate("""e=>{let a=e.children[0].getBoundingClientRect(),b=e.children[1].getBoundingClientRect(),s=e.querySelector('svg').getBoundingClientRect();return {left:a.x,right:b.x,firstWidth:a.width,svgWidth:s.width,topDelta:Math.abs(a.y-b.y),viewport:innerWidth,scroll:document.documentElement.scrollWidth,cols:getComputedStyle(e).gridTemplateColumns}}""")
  chk('DG_desktop_'+str(width),layout['right']>layout['left']+layout['firstWidth'] and layout['topDelta']<2 and layout['svgWidth']>250 and layout['scroll']<=width,layout)
 page.set_viewport_size({'width':1440,'height':1000})
 page.locator('#ext-record-select').select_option('SEAT-3');page.locator('#ext-load-record').click()
 before_diagram=page.locator('.pu-record-figure svg').inner_html()
 page.locator('#ext-check-record').click();page.wait_for_function('PUExternalBenchmarks.getLoadedRecord()?.check!==null')
 chk('DG_live_seat',page.locator('.pu-record-figure svg').inner_html()==before_diagram and page.evaluate('PUExternalBenchmarks.getLoadedRecord()')['check']['reproduced'])
 page.locator('#ext-record-inspector').screenshot(path=str(P/'desktop-seat-checked.png'))
 page.locator('#ext-record-select').select_option('STEEL-A-MP1-12');page.locator('#ext-load-record').click()
 page.locator('#ext-check-record').click();page.wait_for_function('PUExternalBenchmarks.getLoadedRecord()?.check!==null')
 page.locator('#ext-record-inspector').screenshot(path=str(P/'desktop-steel-checked.png'))
 chk('DG_design_unchanged',before==page.evaluate('JSON.stringify(RGWorkspace.getCase())') and pl_before==page.evaluate('JSON.stringify(PLWorkspace.getCase())'))

 # Reset by selecting placeholder so original bulk checks count unchanged.
 page.locator('#ext-record-select').select_option('')
 chk('TR03_reset',page.evaluate('PUExternalBenchmarks.getLoadedRecord()') is None and page.locator('#ext-check-record').is_disabled())
 chk('GF02_no_unrun_export',page.get_by_role('button',name='Export benchmark JSON').is_disabled())
 page.get_by_role('button',name='Run published comparisons').click()
 page.wait_for_function('PUExternalBenchmarks.getResult()!==null',timeout=20000);result=page.evaluate('PUExternalBenchmarks.getResult()');assert result
 (P/'results.json').write_text(json.dumps(result,indent=2,ensure_ascii=False))
 chk('CF01_source_cases',len(result['rows'])==3 and len(result['sources'])==10)
 for r in result['rows']:
  for k in ['table','prose']:
   a=r[k]; expected=a['torque_Nm']/(r['K']*r['d_mm']);err=100*(expected-r['measured_kN'])/r['measured_kN'];chk('CF02_'+r['id']+'_'+k,abs(a['app_kN']-expected)<1e-10 and abs(a['error_pct']-err)<1e-9,a)
 chk('CF03_preserves_source_conflict',[r['table']['torque_Nm'] for r in result['rows']]==[30,40,50] and [r['prose']['torque_Nm'] for r in result['rows']]==[40,50,60])
 chk('CF04_no_full_system_claim',result['fullAssemblyValidated'] is False and '0 full-assembly' in page.locator('#ext-summary').inner_text())
 chk('CF05_source_provenance',all(s['url'].startswith('https://') and s['locator'] for s in result['sources']))
 chk('CF06_Iowa_conflict',result['sources'][0]['observations'][0][1]==36 and result['sources'][0]['observations'][1][1]==38)
 chk('CF07_no_fake_app_values',not any('app_kN' in s for s in result['sources']) and result['sources'][2]['observations']==[])
 chk('CF08_4_CT_rows_2_geometries',len(result['slipRows'])==4 and len({(r['rod_in'],r['width_in'],r['bolts']) for r in result['slipRows']})==2)
 for r in result['slipRows']:
  legP=12*r['torque_lbft']/(r['K']*r['rod_in']); raw=2*r['bolts']*legP*r['mu']*r['width_in']/12
  chk('CF09_'+r['id']+'_preload',abs(r['appForce_lbf']-legP)<1e-8 and abs(legP-r['publishedForce_lbf'])<1e-8)
  chk('CF10_'+r['id']+'_source_factor',abs(r['unfactored_lbft']-raw)<1e-8 and abs(r['sourceFactored_lbft']-r['publishedMoment_lbft'])<1e-8 and abs(r['sourceFactored_lbft']-raw*r['Du']*r['phi'])<1e-8 and abs(r['usage']-r['publishedUsage'])<.0051)
 chk('CF11_5_pressure_rows_3_geometries',len(result['pressureRows'])==5 and len({(r['outer_in'],r['inner_in'],r['internal_psi'],r['external_psi']) for r in result['pressureRows']})==3)
 for r in result['pressureRows']:
  a,inner,pi,po=r['outer_in'],r['inner_in'],r['internal_psi'],r['external_psi'];theory=(pi*(a*a+inner*inner)-2*po*a*a)/(a*a-inner*inner)
  chk('CF12_'+r['id']+'_independent_hoop',abs(r['app_psi']-theory)<1e-8 and abs(r['app_psi']-r['theory_psi'])<=.5 and abs(r['fea_error_pct'])<2)
  chk('CF13_'+r['id']+'_boundary_and_scope',abs(r['radial_inner_psi']+pi)<1e-8 and abs(r['radial_outer_psi']+po)<1e-8 and r['axial_psi']==0 and not r['localAssessed'] and (po<=pi or any('buckling' in w for w in r['warnings'])))
 chk('CF14_not_calibration',result['pressureRows'][2]['alternateFEA_psi']==-133.12 and all('Analytical' in r['status'] for r in result['slipRows']))
 chk('GF12_case_source_links',page.locator('#ext-workspace a').count()==71 and all(page.get_by_role('link',name=r['id'],exact=True).get_attribute('href')==r['url'] for r in result['slipRows']))
 m=result['mechanism'];chk('CF15_actual_mechanism_checks',m['passed']==m['total']==59 and len(m['rows'])==27)
 chk('CF16_physical_scope',len(m['physical'])==19 and all('app' not in r for r in m['physical']) and all('Conditional physical' in r['basis'] for r in m['rows'] if r['id'].startswith('CORNELL')))
 chk('CF17_mechanism_links',len(m['methods'])==7 and all('#L' in r['url'] for r in m['methods']) and page.locator('#ext-mechanisms').is_visible())
 chk('CF18_m1_and_ring',all(abs(r['error_pct'])<1 for r in m['rows'] if r['id'].startswith('M1-')) and all(r['inputs']['supplier_E_ksi']==451 for r in m['rows'] if r['id'].startswith('CORNELL')))
 steel=[r for r in m['rows'] if r['id'].startswith('STEEL-')];chk('CF19_steel_source_identity',len(steel)==12 and {r['reference'] for r in steel}=={88,119,118,93.8,127,94,125,96,128,92,122} and all(r['inputs']['E_MPa']==200000 and 'Conditional physical' in r['basis'] for r in steel))
 torsion=[r for r in m['physical'] if r['id'].startswith('TORSION-')];chk('CF20_true_torque_observations',len(torsion)==4 and all('app' not in r and 'No measured normal resultant' in r['reason'] for r in torsion))
 chk('GF03_case_not_mutated',before==page.evaluate('JSON.stringify(RGWorkspace.getCase())') and pl_before==page.evaluate('JSON.stringify(PLWorkspace.getCase())'))
 with page.expect_download() as dl:page.get_by_role('button',name='Export benchmark JSON').click()
 dl.value.save_as(P/'browser-export.json');chk('GF04_json_exact',json.loads((P/'browser-export.json').read_text())==result)
 with page.expect_download() as dl:page.get_by_role('button',name='Export comparison CSV').click()
 dl.value.save_as(P/'browser-export.csv');rows=list(csv.DictReader(io.StringIO((P/'browser-export.csv').read_text())));chk('GF05_csv_matches',len(rows)==72 and all(abs(float(x['app'])-next(r for r in result['rows'] if r['id']==x['case'])[x['interpretation']]['app_kN'])<1e-10 for x in rows if x['quantity']=='preload') and all(abs(float(x['app'])-next(r for r in result['slipRows'] if r['id']==x['case'])['sourceFactored_lbft'])<1e-9 for x in rows if x['quantity']=='moment') and all(abs(float(x['app'])-next(r for r in result['pressureRows'] if r['id']==x['case'])['app_psi'])<1e-9 for x in rows if x['quantity']=='inner hoop stress'))
 chk('GF13_mechanism_csv',all(any(x['case']==r['id'] and abs(float(x['app'])-r['app'])<1e-8 for x in rows) for r in m['rows']) and all(any(x['case']==r['id'] and x['app']=='' for x in rows) for r in m['physical']))

 chk('TR04_csv_provenance',len({r['record_id'] for r in rows})==72 and all(r['source_url'].startswith('https://') and r['source_locator'] and r['tested_commit']==next(c for c in catalog if c['id']==r['record_id']).get('evidence',{'productionCommit':'2103a20f25368225429b5fb3732771d2dfefd792'})['productionCommit'] for r in rows) and all(r['production_method_url'] and r['recorded_app'] for r in rows if r['app']!=''))
 chk('B15_bridge_bulk',result['mechanism']['gaugeAudit']['passed']==result['mechanism']['gaugeAudit']['total'] and len(result['mechanism']['gaugeAudit']['rows'])==12 and sum(len(r['gauges']) for r in result['mechanism']['gaugeAudit']['rows'])==36)
 chk('B15_source_signed',all(g['reference_microstrain']*g['app_microstrain']>0 for r in result['mechanism']['gaugeAudit']['rows'] for g in r['gauges']) and all(abs(next(g for g in r['gauges'] if g['loadedAxis'])['app_microstrain']-next(x for x in m['rows'] if x['id']==r['id'])['app'])<1e-10 for r in result['mechanism']['gaugeAudit']['rows']))
 chk('B16_source_theory',len(result['preloadSourceAudit'])==3 and all(not r['variants'][0]['roundingConsistent'] and r['variants'][1]['roundingConsistent'] and r['sourceConflict'] for r in result['preloadSourceAudit']))
 chk('CAST_bulk',len(result['castResearch']['rows'])==6 and result['castResearch']['passed']==result['castResearch']['total']==38 and len(result['castResearch']['additionalSources'])==5)
 chk('CAST_csv',all(any(x['record_id']==r['id'] and abs(float(x['app'])-r['app'])<1e-10 for x in rows) for r in result['castResearch']['rows']) and all(any(x['record_id']==r['id'] and x['app']=='' for x in rows) for r in result['castResearch']['additionalSources']))
 page.locator('[data-record-id="CAST-B-75000"]').click()
 page.locator('#ext-check-record').click();page.wait_for_function('PUExternalBenchmarks.getLoadedRecord()?.check!==null',timeout=30000)
 chk('CAST_loaded_desktop','Independent continuum research' in page.locator('#ext-record-detail').inner_text() and 'Thick-ring warning' in page.locator('.pu-record-figure svg').text_content() and page.evaluate('PUExternalBenchmarks.getLoadedRecord()')['check']['reproduced'])
 chk('CAST_desktop_width_label','Axial specimen width (in)' in page.locator('#ext-record-detail').inner_text() and 'Effective source lever (in)' not in page.locator('#ext-record-detail').inner_text() and 'Inside diameter (in)' in page.locator('#ext-record-detail').inner_text())
 chk('CAST_desktop_continuum_column',page.locator('.pu-record-grid > div').first.locator('.pu-continuum-trial').count()==1 and page.locator('.pu-continuum-trial').bounding_box()['x']<page.locator('.pu-record-grid > div').nth(1).bounding_box()['x'])
 page.locator('#ext-record-inspector').screenshot(path=str(P/'desktop-cast-checked.png'))
 with page.expect_download() as dl:page.locator('#ext-export-record').click()
 dl.value.save_as(P/'cast-record-export.json');chk('CAST_record_export',json.loads((P/'cast-record-export.json').read_text())==page.evaluate('PUExternalBenchmarks.getLoadedRecord()'))
 page.locator('#ext-record-select').select_option('')
 page.locator('[data-record-id="STEEL-A-MP1-12"]').click()
 chk('TR05_table_load',page.evaluate('PUExternalBenchmarks.getLoadedRecord()')['record']['id']=='STEEL-A-MP1-12')
 page.locator('#ext-check-record').click();page.wait_for_function('PUExternalBenchmarks.getLoadedRecord()?.check!==null')
 chk('B15_record_gauges',page.locator('.pu-gauge-audit tbody tr').count()==3 and len(page.evaluate('PUExternalBenchmarks.getLoadedRecord()')['check']['calculation']['gaugeAudit']['gauges'])==3)
 chk('TR06_conditional_warning','Conditional comparison only' in page.locator('#ext-record-detail').inner_text() and page.evaluate('PUExternalBenchmarks.getLoadedRecord()')['check']['externalError_pct']>20)
 with page.expect_download() as dl:page.locator('#ext-export-record').click()
 dl.value.save_as(P/'loaded-record-export.json');chk('TR07_record_export',json.loads((P/'loaded-record-export.json').read_text())==page.evaluate('PUExternalBenchmarks.getLoadedRecord()'))
 page.screenshot(path=str(P/'record-desktop.png'),full_page=True)
 page.locator('#ext-record-select').select_option('')
 page.screenshot(path=str(P/'desktop.png'),full_page=True)
 for t in ['design-tab','method-tab','a8guide-tab','a8equations-tab','rg-main-tab','pl-main-tab']:
  page.locator('#'+t).click();chk('GF06_exit_'+t,not page.locator('#ext-workspace').is_visible() and page.locator('#'+t).get_attribute('aria-selected')=='true');page.locator('#ext-main-tab').click()
 page.locator('#ext-main-tab').focus();page.keyboard.press('Home');chk('GF07_keyboard_home',page.locator('#design-tab').get_attribute('aria-selected')=='true' and not page.locator('#ext-workspace').is_visible());page.keyboard.press('End');chk('GF08_keyboard_end',page.locator('#ext-workspace').is_visible())
 mobile=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1);mobile.on('pageerror',lambda e:errors.append(str(e)));mobile.set_content(html,wait_until='load');mobile.locator('#ext-main-tab').tap();mobile.get_by_role('button',name='Run published comparisons').tap();mobile.wait_for_function('PUExternalBenchmarks.getResult()!==null',timeout=20000);chk('GF09_mobile',mobile.locator('#ext-workspace').is_visible() and mobile.evaluate('document.documentElement.scrollWidth')<=390,mobile.evaluate('document.documentElement.scrollWidth'));mobile.screenshot(path=str(P/'mobile.png'),full_page=True);chk('GF11_mobile_results_identical',mobile.evaluate('PUExternalBenchmarks.getResult()')==result)

 mobile.locator('#ext-record-select').select_option('SEAT-3');mobile.locator('#ext-load-record').tap();mobile.locator('#ext-check-record').tap();mobile.wait_for_function('PUExternalBenchmarks.getLoadedRecord()?.check!==null',timeout=30000);chk('TR08_mobile_record',mobile.evaluate('PUExternalBenchmarks.getLoadedRecord()')['check']['reproduced'] and mobile.evaluate('document.documentElement.scrollWidth')<=390)
 mobile.screenshot(path=str(P/'record-mobile.png'),full_page=True)

 # Explicit measured transfer is tested after all isolation checks; inputs are analytical verification fixtures, not experimental data.
 page.locator('#ext-measured-preload').evaluate("e=>e.open=true")
 chk('B16_blank_not_inferred',page.locator('#ext-apply-measured').is_disabled() and page.locator('#ext-retained-left').input_value()=='')
 for field,value in [('left','12500'),('right','17500'),('left-u','150'),('source','Verification fixture — not measured experiment'),('stage','Analytical transfer test')]:
  page.locator('#ext-retained-'+field).fill(value)
 chk('B16_explicit_preview',not page.locator('#ext-apply-measured').is_disabled() and '30000 N' in page.locator('#ext-measured-preload').inner_text())
 original_design=page.evaluate('JSON.stringify(RGWorkspace.designSnapshot().portProvenance.raw)')
 original_pl=page.evaluate('JSON.stringify(PLWorkspace.getCase())')
 page.locator('#ext-apply-measured').click()
 after=page.evaluate('RGWorkspace.getCase()');p=after['portProvenance']['preloadTransfer']
 chk('B16_independent_leg_targets',after['preload']['left_N']==12500 and after['preload']['right_N']==17500 and after['preload']['schedule']=='simultaneous' and page.evaluate('RG.preload(RGWorkspace.getCase()).targets')==[12500,17500])
 chk('B16_uncertainty_provenance',p['force_N']==[12500,17500] and p['sourceInputs']['uncertainty_N']==[150,None] and p['installedState'] is None and 'target-force scenario' in p['replay'])
 chk('B16_no_design_mutation',original_design==page.evaluate('JSON.stringify(RGWorkspace.designSnapshot().portProvenance.raw)') and original_pl==page.evaluate('JSON.stringify(PLWorkspace.getCase())'))
 page.locator('#ext-measured-preload').screenshot(path=str(P/'desktop-measured-transfer.png'))
 (P/'measured-transfer-case.json').write_text(json.dumps(after,indent=2))

 chk('GF10_no_page_errors',not errors,errors);b.close()
(P/'browser-receipt.json').write_text(json.dumps(out,indent=2));print(json.dumps({'pass':sum(x['passed'] for x in out),'total':len(out),'errors':errors,'rows':result['rows']},indent=2))
