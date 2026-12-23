/** User-facing path with the source XML alone; no master, Preview or JSON.
 * Runs the current (v0.45) Run page and downloads the actual CII; it approves no weight. */
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {runAndDownloadCii,checkCiiAgainstSource} from './xml229-ef05-v045-run-route.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

async function independent2019Syntax(download,sourcePath){
 const dir=await mkdtemp(join(tmpdir(),'xml229-ui-issue376-'));
 try{
  const path=join(dir,'out.cii'),result=join(dir,'syntax.json');
  const cii=await readFile(await download.path());
  await writeFile(path,cii);
  execFileSync('python3',['converters/scripts/cii_syntax_check_2019.py',
    '--input',path,'--output',result],{timeout:30000});
  const data=JSON.parse(await readFile(result,'utf8'));
  assert.equal(data.ok,true,JSON.stringify(data.errors));
  assert.deepEqual(data.errors,[]);
  assert(data.metrics.elements>0);
  const weights=checkCiiAgainstSource(cii.toString('utf8'),await readFile(sourcePath,'utf8'));
  // EF-05 has no weights, no master is loaded and every part was skipped: any weight here would be invented.
  assert.deepEqual(weights.filter(value=>value!==0),[],'the CII has weights nobody gave');
  return {ciiBytes:cii.length,ciiSha256:hash(cii),
    syntaxOk:true,elements:data.metrics.elements,rigids:weights.length};
 }finally{await rm(dir,{recursive:true,force:true});}
}
export async function proveXml229Issue376UiDownload(browser,url,sourcePath,record){
 const page=await browser.newPage({acceptDownloads:true});
 page.setDefaultTimeout(60000);
 const started=Date.now();
 try{
  const response=await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  await page.locator('[data-tab="xml-cii-2019-standalone"]').click();
  await page.locator('[data-phase="source"]').click();
  await page.locator('[data-field="source-file"]').setInputFiles(sourcePath);
  await page.waitForFunction(()=>{
    const header=document.querySelector('.xml-cii-header-status-row')?.textContent||'';
    return header.includes('Branches:')&&header.includes('41/41');
  },null,{timeout:60000});
  const {download,reviews}=await runAndDownloadCii(page);
  const syntax=await independent2019Syntax(download,sourcePath);
  record.stages.issue376UiXmlOnly={
   ...syntax,reviews,filename:download.suggestedFilename(),
   sourceKind:'PUBLIC_EF05_XML',masterImports:0,
   stagedJsonSelected:false,governedFinalReleaseAuthorized:false,
   elapsedMs:Date.now()-started,
  };
  record.passes.push('issue 376 actual source-only UI click/download CII syntax accepted');
  console.log('XML229_ISSUE376_REAL_UI_DOWNLOAD',
    JSON.stringify(record.stages.issue376UiXmlOnly));
 }finally{await page.close();}
}
