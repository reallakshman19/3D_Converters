// Optional real Chromium acceptance gate. Run with RUN_UXML_REPAIR_BROWSER=1
// and Playwright available; no test-only popup or substitute converter.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {once} from 'node:events';
import {createRequire} from 'node:module';

const tags=fields=>Object.entries(fields).map(([k,v])=>'<'+k+'>'+v+'</'+k+'>').join('');
const node=(n,ep,x)=>'<Node>'+tags({NodeNumber:n,ComponentType:'BRAN',Endpoint:ep,Position:x+' 0 0',
  ComponentRefNo:'N'+n,ConnectionType:'OPEN',OutsideDiameter:114.3,WallThickness:6.02,Weight:0})+'</Node>';
const branch=(name,n,a,b)=>'<Branch><Branchname>'+name+'</Branchname><MaterialNumber>1</MaterialNumber>'+node(n,1,a)+node(n+1,2,b)+'</Branch>';
const xml='<PipeStressExport xmlns="http://aveva.com/pipeStress116.xsd"><Units>'+tags({DistanceUnits:'mm',BoreUnits:'mm',WallThicknessUnits:'mm',PressureUnits:'pascal',TemperatureUnits:'degC',WeightUnits:'kg',ForceUnits:'newton',FluidDensityUnits:'kg/m3'})+'</Units><Pipe>'+branch('RUN-A',10,0,1000)+branch('RUN-B',20,1005,2000)+'</Pipe></PipeStressExport>';
const root=resolve(new URL('../',import.meta.url).pathname);
function localServer(){
  return http.createServer((req,res)=>{
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html><body><main>Model Converter</main></body></html>');}
    const file=resolve(root,'.'+decodeURIComponent(pathname));
    if(!file.startsWith(root+sep)){res.statusCode=403;return res.end();}
    try{res.setHeader('Content-Type','application/javascript');res.end(readFileSync(file));}
    catch{res.statusCode=404;res.end();}
  });
}
async function start(page,xml){
  await page.evaluate(async xml=>{
    const {run}=await import('/docs/tabs/model-converters/converters/xml-to-uxml.js');
    window.outputPromise=run({converterId:'xml_to_uxml',inputFiles:[{role:'primary',name:'model.xml',bytes:new TextEncoder().encode(xml)}]});
  },xml);
  await page.getByRole('heading',{name:'UXML Repair'}).waitFor();
}
test('browser: scan, explicit selection, preview invalidation, apply, original and cancel through published runner',
  {skip:process.env.RUN_UXML_REPAIR_BROWSER!=='1',timeout:60000},async()=>{
    const {chromium}=createRequire(import.meta.url)('playwright'),server=localServer();server.listen(0,'127.0.0.1');await once(server,'listening');
    let browser;
    try{
      browser=await chromium.launch({executablePath:process.env.UXML_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
      const page=await browser.newPage({viewport:{width:1280,height:900}});
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.goto('http://127.0.0.1:'+server.address().port);
      await start(page,xml);
      assert.equal(await page.getByLabel('Connection tolerance (mm)').inputValue(),'7');
      const preview=page.getByRole('button',{name:'Preview selected repairs'}),apply=page.getByRole('button',{name:'Apply repairs → UXML'});
      assert.equal(await apply.isDisabled(),true);assert.equal(await preview.isDisabled(),true);
      await page.getByRole('button',{name:'Select eligible',exact:true}).click();
      await preview.click();assert.equal(await apply.isEnabled(),true);
      assert.match(await page.locator('.repair-preview').innerText(),/2 → 1 connected networks/);
      await page.getByLabel('Connection tolerance (mm)').fill('4');
      assert.equal(await apply.isDisabled(),true);
      await page.getByRole('button',{name:'Connect nearby ends · scan'}).click();
      assert.match(await page.locator('.repair-table-wrap').first().innerText(),/No nearby free ends/);
      await page.getByLabel('Connection tolerance (mm)').fill('5');
      await page.getByRole('button',{name:'Connect nearby ends · scan'}).click();
      await page.getByRole('checkbox',{name:'Select nodes 11 and 20'}).check();
      await preview.click();await apply.click();
      const result=await page.evaluate(()=>window.outputPromise);
      assert.equal(result.reviewOnly,true);assert.match(result.outputs[0].name,/repaired\.geometry-review\.uxml$/);
      assert.equal(JSON.parse(result.outputs[1].text).repair.after.networkCount,1);
      await start(page,xml);await page.getByRole('button',{name:'Export original UXML'}).click();
      assert.equal((await page.evaluate(()=>window.outputPromise)).outputs[0].name,'model.uxml');
      await start(page,xml);await page.keyboard.press('Escape');
      const cancel=await page.evaluate(()=>window.outputPromise);assert.equal(cancel.blocked,true);assert.ok(cancel.outputs.every(o=>!o.name.endsWith('.uxml')));
      const large=readFileSync(new URL('../Benchmarks/1885Sjson/FirstpassXML',import.meta.url),'utf8');
      await start(page,large);await page.getByLabel('Connection tolerance (mm)').fill('500');
      await page.getByRole('button',{name:'Connect nearby ends · scan'}).click();
      assert.match(await page.locator('.repair-summary').innerText(),/1\s*Connected networks/);
      assert.match(await page.locator('.repair-body').innerText(),/No nearby free ends/);
      assert.equal(await page.getByRole('button',{name:'Select eligible',exact:true}).isDisabled(),true);
      assert.equal(await apply.isDisabled(),true);
      assert.match(await page.locator('.repair-body').innerText(),/36 location-only eligible/);
      await page.getByRole('button',{name:'Select eligible supports',exact:true}).click();
      await preview.click();assert.equal(await apply.isEnabled(),true);
      assert.match(await page.locator('.repair-preview').innerText(),/36 retained location-only records/);
      await page.getByLabel('Support location tolerance (mm)').fill('4');
      assert.equal(await apply.isDisabled(),true);
      await page.getByLabel('Support location tolerance (mm)').fill('5');
      await page.getByRole('button',{name:'Scan support locations',exact:true}).click();
      await page.getByRole('button',{name:'Select eligible supports',exact:true}).click();
      await preview.click();await apply.click();
      const supportResult=await page.evaluate(()=>window.outputPromise);
      assert.equal(supportResult.reviewOnly,true);
      const supportAudit=JSON.parse(supportResult.outputs[1].text).repair.supportRepair;
      assert.equal(supportAudit.after.retainedLocationOnly,36);
      assert.equal(supportAudit.after.activeSupports,0);
      const cii=readFileSync(new URL('./fixtures/uxml-cii/facing-7mm.cii',import.meta.url),'latin1');
      await page.evaluate(async text=>{
        const {run}=await import('/tabs/model-converters/converters/uxml-to-cii.js');
        window.outputPromise=run({converterId:'uxml_cii',inputFiles:[{role:'primary',name:'gap.cii',bytes:new TextEncoder().encode(text)}]});
      },cii);
      assert.equal(await page.getByLabel('Connection tolerance (mm)').inputValue(),'7');
      await page.getByRole('button',{name:'Select eligible',exact:true}).click();
      await preview.click();
      assert.match(await page.locator('.repair-preview').innerText(),/2 → 1 connected networks/);
      await apply.click();
      const exchange=await page.evaluate(()=>window.outputPromise);
      assert.equal(exchange.outputs[0].name,'gap.uxml');
      assert.equal(exchange.outputs.at(-1).name,'gap.repaired.geometry-review.uxml');
      assert.deepEqual(errors,[]);
    }finally{await browser?.close();await new Promise(r=>server.close(r));}
  });
