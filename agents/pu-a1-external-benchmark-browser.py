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
 chk('GF02_no_unrun_export',page.get_by_role('button',name='Export benchmark JSON').is_disabled())
 page.get_by_role('button',name='Run published comparisons').click()
 result=page.evaluate('PUExternalBenchmarks.getResult()');assert result
 (P/'results.json').write_text(json.dumps(result,indent=2,ensure_ascii=False))
 chk('CF01_source_cases',len(result['rows'])==3 and len(result['sources'])==8)
 for r in result['rows']:
  for k in ['table','prose']:
   a=r[k]; expected=a['torque_Nm']/(r['K']*r['d_mm']);err=100*(expected-r['measured_kN'])/r['measured_kN'];chk('CF02_'+r['id']+'_'+k,abs(a['app_kN']-expected)<1e-10 and abs(a['error_pct']-err)<1e-9,a)
 chk('CF03_preserves_source_conflict',[r['table']['torque_Nm'] for r in result['rows']]==[30,40,50] and [r['prose']['torque_Nm'] for r in result['rows']]==[40,50,60])
 chk('CF04_no_full_system_claim',result['fullAssemblyValidated'] is False and '0 full-assembly' in page.locator('#ext-summary').inner_text())
 chk('CF05_source_provenance',all(s['url'].startswith('https://') and s['locator'] for s in result['sources']))
 chk('CF06_Iowa_conflict',result['sources'][0]['observations'][0][1]==36 and result['sources'][0]['observations'][1][1]==38)
 chk('CF07_no_fake_app_values',not any('app_kN' in s for s in result['sources']) and result['sources'][1]['observations']==[])
 chk('GF03_case_not_mutated',before==page.evaluate('JSON.stringify(RGWorkspace.getCase())') and pl_before==page.evaluate('JSON.stringify(PLWorkspace.getCase())'))
 with page.expect_download() as dl:page.get_by_role('button',name='Export benchmark JSON').click()
 dl.value.save_as(P/'browser-export.json');chk('GF04_json_exact',json.loads((P/'browser-export.json').read_text())==result)
 with page.expect_download() as dl:page.get_by_role('button',name='Export comparison CSV').click()
 dl.value.save_as(P/'browser-export.csv');rows=list(csv.DictReader(io.StringIO((P/'browser-export.csv').read_text())));chk('GF05_csv_matches',len(rows)==6 and all(abs(float(x['app_kN'])-next(r for r in result['rows'] if r['id']==x['case'])[x['interpretation']]['app_kN'])<1e-10 for x in rows))
 page.screenshot(path=str(P/'desktop.png'),full_page=True)
 for t in ['design-tab','method-tab','a8guide-tab','a8equations-tab','rg-main-tab','pl-main-tab']:
  page.locator('#'+t).click();chk('GF06_exit_'+t,not page.locator('#ext-workspace').is_visible() and page.locator('#'+t).get_attribute('aria-selected')=='true');page.locator('#ext-main-tab').click()
 page.locator('#ext-main-tab').focus();page.keyboard.press('Home');chk('GF07_keyboard_home',page.locator('#design-tab').get_attribute('aria-selected')=='true' and not page.locator('#ext-workspace').is_visible());page.keyboard.press('End');chk('GF08_keyboard_end',page.locator('#ext-workspace').is_visible())
 mobile=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1);mobile.on('pageerror',lambda e:errors.append(str(e)));mobile.set_content(html,wait_until='load');mobile.locator('#ext-main-tab').tap();mobile.get_by_role('button',name='Run published comparisons').tap();chk('GF09_mobile',mobile.locator('#ext-workspace').is_visible() and mobile.evaluate('document.documentElement.scrollWidth')<=390,mobile.evaluate('document.documentElement.scrollWidth'));mobile.screenshot(path=str(P/'mobile.png'),full_page=True)
 chk('GF10_no_page_errors',not errors,errors);b.close()
(P/'browser-receipt.json').write_text(json.dumps(out,indent=2));print(json.dumps({'pass':sum(x['passed'] for x in out),'total':len(out),'errors':errors,'rows':result['rows']},indent=2))
