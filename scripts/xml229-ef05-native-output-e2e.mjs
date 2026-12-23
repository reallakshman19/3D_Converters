/**
 * Real repo public 41-branch EF-05 + zipped ASIM original JSON end-to-end.
 * Uses actual published masters, including auto-loaded 1595 Valve Weights.
 * No private Owner attachments or historical fixed digest. Weight Match and Run are the v0.45 pages.
 */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {proveXml229Issue376BrowserNative} from './xml229-issue376-browser-native-probe.mjs';
import {proveXml229Issue376UiDownload} from './xml229-issue376-ui-click-e2e.mjs';
import {checkWeightMatchList,runAndDownloadCii,checkCiiAgainstSource,assertTypedWeightOnce,
  assertSkippedStayZero}
  from './xml229-ef05-v045-run-route.mjs';
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const TYPED_KG=37.25; // no weight-master row has this value, so it can only come from the check
const sha=x=>createHash('sha256').update(x).digest('hex');
const xmlPath='Benchmarks/EF-05-PRO.TEST.xml';
const zipPath='Benchmarks/ASIM-1836_managed_stage-2.zip';
const lineListVariant=process.env.XML229_E2E_LINELIST_VARIANT||'legacy';
assert(['legacy','bc4-json'].includes(lineListVariant),
  'Only exact legacy/BC4 public fixture E2E variants are allowed');
const lineListPath=lineListVariant==='bc4-json'
  ?'tests/fixtures/xml229/BC4.LineList.json'
  :'docs/Masters/ImportedRawLineListLL.xlsx';
const artifactSuffix=lineListVariant==='bc4-json'?'-bc4':'';
const LOCAL_E2E_URL='http://127.0.0.1:4173/index.html';
const DEPLOYED_E2E_URL='https://reallakshman19.github.io/3D_Converters/index.html';
const siteUrl=process.env.XML229_E2E_BASE_URL||LOCAL_E2E_URL;
assert([LOCAL_E2E_URL,DEPLOYED_E2E_URL].includes(siteUrl),
  'E2E must target only the local isolated server or official published GitHub Pages');

const tmp=await mkdtemp(join(tmpdir(),'xml229-ef05-'));
const record={schema:'XML229.EF05.NativeOutputE2E.v1',
 siteOrigin:siteUrl===DEPLOYED_E2E_URL?'PUBLISHED_GITHUB_PAGES':'ISOLATED_LOCAL_SERVER',
 lineListVariant,
 head:process.env.EXACT_HEAD||null,source:'EF-05 public benchmark',
 passes:[],stages:{},failures:[],pageErrors:[],ok:false};
execFileSync('python3',['-m','zipfile','-e',zipPath,tmp]);
const jsonPath=join(tmp,'ASIM-1836_managed_stage-2.json');
const x=await readFile(xmlPath),j=await readFile(jsonPath);
record.source={xmlSha256:sha(x),jsonSha256:sha(j),
 xmlBytes:x.length,jsonBytes:j.length,
 branches:(x.toString('utf8').match(/<Branch>/g)||[]).length,
 xmlNodes:(x.toString('utf8').match(/<Node>/g)||[]).length};
// Keep the owner-confirmed EF-05 XML byte identity immutable. This check
// does not assert that engineering Final masses or source RIGID classes exist.
assert.equal(record.source.xmlSha256,
  '2573883480af904096dea2663c9cf585be2db28dd047785397b4d61edee0a030',
  'Authoritative EF-05 source XML bytes drifted');
assert.equal(record.source.xmlBytes,898252);
assert.equal(record.source.branches,41);
assert.equal(record.source.xmlNodes,1654);
if(lineListVariant==='bc4-json'){
  const bc4Bytes=await readFile(lineListPath);
  assert.equal(sha(bc4Bytes),
    '53b322405795dc7a74c1154043c31bf9c8b2a1763f207cabf0c7f1888fd9c1bb');
  const bc4=JSON.parse(bc4Bytes.toString('utf8'));
  assert.equal(bc4.schema,'XML229.BC4.LineListRawJsonFixture.v1');
  assert.equal(bc4.sourceWorkbookSha256,
    '3e3b8494f9e70bffd92f5c13492c8c0421739c29a086d41f41306f0d386f240a');
  assert.equal(bc4.worksheet,'LineList');
  assert.equal(bc4.rowCount,385);
  assert.equal(bc4.rows.length,385);
  assert.equal(bc4.engineeringApproval,false);
  assert.equal(bc4.nativeCiiReleaseAuthorized,false);
  record.stages.lineListFixture={file:'BC4.LineList.json',rows:385,
    sha256:sha(bc4Bytes),historicalConfigProven:false,originalXlsxPreservedInRepository:false};
}
let browser;
try{
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({acceptDownloads:true});
  page.setDefaultTimeout(60000);
  page.on('pageerror',e=>record.pageErrors.push(String(e)));
  // The live GitHub Pages CDN can occasionally load the app shell before its
  // lazy workspace code. Retry only the blank startup, before any XML/JSON,
  // masters, Worker session or review decisions are created.
  const maxBootstrapAttempts=siteUrl===DEPLOYED_E2E_URL?3:1;
  record.stages.bootstrapAttempts=[];
  for(let attempt=1;attempt<=maxBootstrapAttempts;attempt++){
    try{
      const resp=await page.goto(siteUrl,{waitUntil:'domcontentloaded',timeout:60000});
      assert.equal(resp.status(),200);
      await page.locator('[data-tab="xml-cii-2019-standalone"]').click({timeout:35000});
      await page.locator('[data-phase="source"]').waitFor({state:'visible',timeout:35000});
      record.stages.bootstrap={attempts:attempt,sourcePhasePresent:true,
        liveHosted:siteUrl===DEPLOYED_E2E_URL};
      break;
    }catch(error){
      const diagnostic=await page.evaluate(()=>({
        xmlTabCount:document.querySelectorAll('[data-tab="xml-cii-2019-standalone"]').length,
        sourcePhaseCount:document.querySelectorAll('[data-phase="source"]').length,
        workspaceSections:document.querySelectorAll('[data-phase]').length,
        appOverlayActive:document.querySelector('#app-loading-overlay')?.classList.contains('is-visible')??null,
        title:document.title,
      })).catch(()=>({domDiagnosticUnavailable:true}));
      record.stages.bootstrapAttempts.push({attempt,
        failure:String(error?.message||error).slice(0,240),...diagnostic});
      if(attempt===maxBootstrapAttempts)throw error;
    }
  }
  await page.locator('[data-phase="source"]').click();
  await page.locator('[data-field="source-file"]').setInputFiles(xmlPath);
  // Source FileReader is async; the header can still say "Source: Not Loaded"
  // immediately after setInputFiles resolves.
  await page.waitForFunction(()=>/Branches:\s*41\/41/.test(
    document.querySelector('.xml-cii-header-status-row')?.textContent||''
  ),null,{timeout:60000});
  const actualBranches=await page.locator('.xml-cii-header-status-row').textContent();
  assert.match(actualBranches,/Branches:\s*41\/41/);
  record.passes.push('real 41/41 loaded');
  // Independent user-facing XML-only GUI route; no Weight advisory prerequisite.
  await proveXml229Issue376UiDownload(browser,siteUrl,xmlPath,record);
  // Issue #376: real Worker native output before unrelated advisory panels.
  await proveXml229Issue376BrowserNative(page,x,record);
  for(const [kind,file] of [
    ['lineList',lineListPath],
    ['pipingClass','docs/Masters/Piping_class_master.json'],
    ['materialMap','docs/Masters/PCF_MAT_MAP.TXT'],
  ]){
    await page.locator('[data-sub-tab="'+(kind==='lineList'?'linelist':kind)+'"]').click();
    await page.locator('input[data-master-file="'+kind+'"]').setInputFiles(file);
    await page.locator('[data-master-mapping-status="'+kind+'"]')
      .filter({hasText:'Mapping status: APPLIED'}).waitFor({timeout:60000});
  }
  await page.locator('[data-sub-tab="weight"]').click();
  record.stages.masters=await page.evaluate(async()=>{
    const {createXmlCiiAdaptedWorkflowState}=await import(
      new URL('tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-state.js',document.baseURI).href);
    const m=createXmlCiiAdaptedWorkflowState().masterContext;
    return {lineList:m.lineRows?.length,pipingClass:m.pipingClassRows?.length,
      materialMap:m.materialMapRows?.length,weight:m.weightMasterRows?.length,
      weightSource:m.sourceMetadata?.weight?.source,
      weightSourceType:m.sourceMetadata?.weight?.sourceType};
  });
  assert.equal(record.stages.masters.weight,1595);
  assert.equal(record.stages.masters.weightSourceType,'default');
  record.passes.push('real three-master applied import controls and default Valve autoload');

  await page.locator('[data-phase="json-trace"]').click();
  await page.locator('[data-field="staged-json-file"]').setInputFiles(jsonPath);
  await page.waitForFunction(()=>{
    const status=document.querySelector('[data-lfj-o1-status]')?.textContent||'';
    return status.startsWith('LFJ source index COMMITTED')||
      status.startsWith('LFJ Worker FAILED');
  },null,{timeout:420000});
  record.stages.jsonIndex=await page.locator('[data-lfj-o1-status]').textContent();
  assert.match(record.stages.jsonIndex,/LFJ source index COMMITTED/,
    'real EF05 original JSON index did not commit');
  record.passes.push('real original JSON O1 index committed');

  await page.locator('[data-phase="preview"]').click();
  // createXmlCiiAdaptedWorkflowState() is a *new* state and intentionally
  // does not include already imported browser-memory class/map/line rows.
  // Verify those imports from the active Preview inventory instead.
  const masterInventory=await page.locator('#mc-preview-table-host').evaluate(el=>
    el.parentElement?.textContent||'');
  record.stages.activeMasterInventoryText=masterInventory.slice(0,1300);
  record.stages.activeMasterInventory=Object.fromEntries([
    ['lineList',/Line List:\s*(\d+) row\(s\)/],
    ['pipingClass',/Piping Class:\s*(\d+) row\(s\)/],
    ['materialMap',/Material Map:\s*(\d+) row\(s\)/],
    ['weight',/Valve Weights:\s*(\d+) row\(s\)/],
  ].map(([k,re])=>[k,Number(masterInventory.match(re)?.[1]||0)]));
  assert(record.stages.activeMasterInventory.lineList>0);
  if(lineListVariant==='bc4-json'){
    assert.equal(record.stages.activeMasterInventory.lineList,385);
    record.passes.push('BC4 original 385-row LineList JSON loaded into current live Preview');
  }
  assert.equal(record.stages.activeMasterInventory.pipingClass,10699);
  assert.equal(record.stages.activeMasterInventory.materialMap,383);
  assert.equal(record.stages.activeMasterInventory.weight,1595);
  record.passes.push('verified four-master active Preview inventory');

  const previewBuild=page.locator('#mc-preview-table-host [data-mc-preview-build]').first();
  await previewBuild.click();
  await page.waitForFunction(()=>{
    const host=document.querySelector('#mc-preview-table-host');
    return host?.dataset.mcPreviewJsonSource==='P4_ENGINEERING_VERIFIED'||
      /Preview failed/.test(host?.textContent||'');
  },null,{timeout:420000});
  record.stages.preview=await page.locator('#mc-preview-table-host').evaluate(host=>{
    const r=host.__xmlCiiPreviewResult;
    return {status:host.dataset.mcPreviewJsonSource,
      basisId:host.dataset.mcPreviewBasisId,
      branchRows:r?.branchRows?.length||0,
      nodeRows:r?.nodeRows?.length||0,
      tables:host.querySelectorAll('table').length,
      sourceSha256:host.dataset.mcPreviewOriginalJsonSha256,
      error:(host.textContent||'').slice(-700)};
  });
  assert.equal(record.stages.preview.status,'P4_ENGINEERING_VERIFIED');
  assert.equal(record.stages.preview.sourceSha256,record.source.jsonSha256);
  assert.equal(record.stages.preview.branchRows,41);
  record.passes.push('real Preview Worker 41 source branches verified');
  record.stages.weightMatch=await checkWeightMatchList(page,x.toString('utf8'));
  record.passes.push('Weight Match lists only parts that have no weight in the source XML');

  const {download,answers,reviews}=await runAndDownloadCii(page,{typedKg:TYPED_KG});
  const cii=await readFile(await download.path());
  assert(cii.length>0);
  record.stages.conversion={reviews,
    filename:download.suggestedFilename(),bytes:cii.length,
    sha256:sha(cii),lineCount:cii.toString('utf8').split(/\r?\n/).length};
  assert.match(download.suggestedFilename(),/\.cii$/i);
  // Validate the *downloaded browser artifact*, not an in-memory string
  // or a standalone native-engine fixture.
  await mkdir('ValidationRecords',{recursive:true});
  const ciiSyntaxPath='ValidationRecords/xml229-ef05-browser-downloaded-cii-syntax'+artifactSuffix+'.json';
  execFileSync('python3',[
    'converters/scripts/cii_syntax_check_2019.py',
    '--input',await download.path(),'--output',ciiSyntaxPath,
  ]);
  const syntax=JSON.parse(await readFile(ciiSyntaxPath,'utf8'));
  record.stages.conversion.syntax={
    ok:syntax.ok,errors:syntax.errors,warnings:syntax.warnings,
    elements:syntax.metrics?.elements,
  };
  assert.equal(syntax.ok,true,'Downloaded browser CII failed 2019 syntax check');
  assert.deepEqual(syntax.errors,[]);
  const weights=checkCiiAgainstSource(cii.toString('utf8'),x.toString('utf8'));
  assertTypedWeightOnce(weights,TYPED_KG);
  const skips=assertSkippedStayZero(cii.toString('utf8'),x.toString('utf8'),answers);
  record.stages.conversion.rigids={total:weights.length,weighted:weights.filter(value=>value>0).length,
    typed:1,skippedInReview:reviews.asked-1,...skips};
  // Preserve this test CII only as a test file, never as an engineering
  // release. The attestation binds exact source bytes, executable revision
  // and output digest. The file name is the one the workflows upload.
  const xmlOnlyOutput='ValidationRecords/xml229-ef05-xml-only-test'+artifactSuffix+'.cii';
  await writeFile(xmlOnlyOutput,cii);
  await writeFile('ValidationRecords/xml229-ef05-xml-only-test-attestation'+artifactSuffix+'.json',
    JSON.stringify({
      schema:'XML229.EF05.XmlOnlyTestArtifact.v1',
      category:'TEST_ONLY_NOT_GOVERNED_FINAL_MASS_RELEASE',
      sourceXmlSha256:record.source.xmlSha256,
      sourceXmlBytes:record.source.xmlBytes,
      ciiSha256:sha(cii),
      ciiBytes:cii.length,
      runHead:record.head,
      outputParticipation:'NO_CHOICE_ON_V045_RUN_PAGE',
      stagedJsonLoaded:true,
      nativeCiiReleaseAuthorized:false,
      engineeringFinalMassReconciled:false,
      syntax2019Ok:syntax.ok,
    },null,2)+'\n');
  record.passes.push('Run asked for the weights; CII downloaded, syntax-checked, all 41 branches and the typed weight in it, skipped parts at 0 kg');

  assert.deepEqual(record.pageErrors,[]);
  record.ok=true;
}catch(error){
  record.failures.push(String(error?.stack||error).slice(0,2800));
}finally{
  await mkdir('ValidationRecords',{recursive:true});
  await writeFile('ValidationRecords/xml229-ef05-native-output-e2e'+artifactSuffix+'.json',JSON.stringify(record,null,2)+'\n');
  console.log('XML229_EF05_NATIVE_E2E '+JSON.stringify(record));
  await browser?.close();
  await rm(tmp,{recursive:true,force:true});
}
assert.equal(record.ok,true,record.failures.join('\n'));
