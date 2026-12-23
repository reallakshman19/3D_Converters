/**
 * Browser checks for steps 6 (Weight Match) and 10 (Run) of the XML to CII 2019 tab, which come from the v0.45 copy
 * (xml-cii-v055-seam.js). Shared by the existing-workflow browser scripts.
 */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readSourceNodes,weightlessParts,partsWithoutWeight,sourceWeightsKg,ciiRigidWeights,weightsMissingFromCii}
  from './xml229-v045-weight-source.mjs';

const EF05_XML='Benchmarks/EF-05-PRO.TEST.xml';
const SAVED_KG=37.25; // no other part or master row has this weight
const CII_UNITS_PER_KG=10; // the page's own "kg -> N weight conversion (x10)"
const POPUP_ROW='[data-mode-a-rigid-review-row]';
const LEDGER_COLUMNS=['Source XML','Branch','Source component / key','Bore','Rating','Node','DTXR','Length','Status',
  'Saved kg','Suggested draft kg'];

/** Opens step 6 and presses "Recheck missing weights"; returns the status line and the table rows. */
export async function recheckMissingWeights(page){
  await page.locator('[data-phase="weight-match"]').click();
  await page.locator('[data-phase6-refresh-review]').click();
  await page.waitForFunction(()=>/unresolved source physical masses|failed/i.test(
    document.querySelector('[data-phase6-status]')?.textContent||''),null,{timeout:120000});
  const status=await page.locator('[data-phase6-status]').textContent();
  const rows=await page.locator('[data-phase6-ledger-row]').evaluateAll(items=>items.map(row=>({
    status:row.dataset.phase6LedgerStatus,cells:[...row.children].map(cell=>cell.textContent.trim())})));
  const listed=Number(status.match(/^(\d+) unresolved/)?.[1]??NaN);
  assert.equal(listed,rows.filter(row=>row.status==='pending').length,'status and table disagree: '+status);
  return {status,listed,rows};
}

/** A source with a weight on every rigid part must list nothing, before and after visiting other steps. */
export async function checkNothingMissing(page,xmlText,record){
  assert.equal(weightlessParts(readSourceNodes(xmlText)).length,0,'this source is meant to have every weight');
  for(const phase of ['weight-match','regex','json-trace']){
    await page.locator('[data-phase="'+phase+'"]').click();
    if(phase==='regex')await page.waitForTimeout(1500); // step 2 may analyse the masters by itself
    const review=await recheckMissingWeights(page);
    assert.equal(review.listed,0,'after '+phase+': '+review.status);
  }
  record.stages.weightReview='0 missing, as in the source XML';
}

/** Replaces the staged JSON with a broken file: Preview and Weight Match must discard the old file. Run can use XML alone. */
export async function checkBrokenJsonBlocks(page,record){
  await page.locator('[data-phase="json-trace"]').click();
  await page.locator('[data-field="staged-json-file"]').setInputFiles({
    name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('[{"broken":}')});
  await page.waitForFunction(()=>(document.querySelector('[data-lfj-o1-status]')?.textContent||'')
    .startsWith('LFJ Worker FAILED'),null,{timeout:60000});
  await page.locator('[data-phase="preview"]').click();
  const evidence=page.locator('[data-mc-preview-cache-evidence]');
  await evidence.waitFor({timeout:30000});
  record.stages.invalidReplacement=await evidence.evaluate(el=>el.parentElement?.dataset.mcPreviewCacheStatus||'');
  assert.equal(record.stages.invalidReplacement,'JSON_SOURCE_PENDING');
  assert.equal(await page.locator('#mc-preview-table-host table').count(),0);
  for(const phase of ['weight-match']){
    await page.locator('[data-phase="'+phase+'"]').click();
    await page.locator('[data-v055-master-gate="staged-failed"]').waitFor({timeout:30000});
    assert.equal(await page.locator('[data-phase6-open-review],[data-action="run"]').count(),0,
      phase+' must not offer its actions while the staged JSON is broken');
  }
  const {cii,failure}=await runSkippingWeights(page);
  assert.equal(failure,'');
  assert.match(cii,/#\$ ELEMENTS/);
  await page.getByText('Staged JSON skipped',{exact:true}).first().waitFor({state:'attached'});
  record.stages.invalidReplacementXmlOnly=true;
}

async function openSource(page,xmlPath,branches){
  await page.goto('http://127.0.0.1:4173/index.html',{waitUntil:'domcontentloaded'});
  const source=page.locator('[data-phase="source"]').first();
  for(let attempt=0;attempt<5&&!await source.isVisible();attempt++){ // the tab ignores clicks until the app is up
    await page.locator('[data-tab="xml-cii-2019-standalone"]').click();
    await source.waitFor({timeout:8000}).catch(()=>{});
  }
  await source.click();
  await page.locator('[data-field="source-file"]').setInputFiles(xmlPath);
  await page.waitForFunction(count=>(document.querySelector('.xml-cii-header-status-row')?.textContent||'')
    .replace(/\s+/g,'').includes('Branches:'+count+'/'+count),branches,{timeout:60000});
}

async function typeWeight(page,key,kg){
  await page.locator('[data-phase6-open-review]').click();
  const row=page.locator(POPUP_ROW).filter({hasText:key});
  await row.first().waitFor({timeout:60000});
  assert.equal(await row.count(),1,key+' must have one review row');
  await row.locator('input[type="number"]').fill(kg);
}

async function saveWeight(page,key,kg){
  await typeWeight(page,key,kg);
  await page.locator('[data-mode-a-rigid-apply]').click();
  await page.waitForFunction(selector=>!document.querySelector(selector),POPUP_ROW,{timeout:30000});
  await page.waitForFunction(()=>document.querySelector('[data-phase6-undo]')?.disabled===false,null,{timeout:30000});
}

function assertRowsMatchSource(rows,parts,expected){
  const listed=rows.map(row=>row.cells[2]);
  assert.equal(new Set(listed).size,listed.length,'a part is listed twice');
  assert.deepEqual([...listed].sort(),[...expected].sort(),'the list is not exactly the parts without a weight in the source');
  const needed=parts.filter(part=>['FLAN','VALV'].includes(part.otherType)&&part.spanMm>6);
  assert.ok(needed.length>0);
  assert.deepEqual(needed.filter(part=>!listed.includes(part.key)&&!listed.includes(part.elementKey))
    .map(part=>part.key),[],'weightless flanges or valves that are not listed');
}

/** EF-05 has no source weights: a typed kg counts only once saved, survives other steps, and can be undone. */
export async function checkMissingWeightReview(browser,record){
  const page=await browser.newPage({acceptDownloads:true}),errors=[];
  page.setDefaultTimeout(45000);
  page.on('pageerror',error=>errors.push(String(error)));
  const nodes=readSourceNodes(await readFile(EF05_XML,'utf8')),parts=weightlessParts(nodes);
  const valve=parts.find(part=>part.otherType==='VALV'&&part.key===part.elementKey).key;
  const saved=review=>review.rows.filter(row=>row.status==='saved').map(row=>[row.cells[2],row.cells[9]]);
  await openSource(page,EF05_XML,41);
  const first=await recheckMissingWeights(page);
  assert.deepEqual(await page.locator('[data-phase6-ledger] th').allTextContents()
    .then(heads=>heads.map(head=>head.trim())),LEDGER_COLUMNS);
  assertRowsMatchSource(first.rows,parts,partsWithoutWeight(nodes));
  assert.deepEqual(saved(first),[]);
  await typeWeight(page,valve,String(SAVED_KG));
  await page.locator('[data-mode-a-rigid-cancel]').first().click();
  assert.deepEqual(await recheckMissingWeights(page),first,'a typed kg must not count before it is saved');
  await saveWeight(page,valve,String(SAVED_KG));
  await page.locator('[data-phase6-undo]').click();
  assert.deepEqual(await recheckMissingWeights(page),first,'Undo must take the saved kg back');
  await saveWeight(page,valve,String(SAVED_KG));
  for(const phase of ['regex','json-trace','preview'])await page.locator('[data-phase="'+phase+'"]').click();
  const kept=await recheckMissingWeights(page);
  assert.deepEqual(saved(kept).map(([key,kg])=>[key,Number.parseFloat(kg)]),[[valve,SAVED_KG]]);
  assert.equal(kept.listed,first.listed-1);
  assert.deepEqual(errors,[]);
  record.stages.missingWeightReview={listed:first.listed,weightlessSourceParts:parts.length,savedPart:valve};
  return page;
}

const ciiReady=page=>page.evaluate(()=>
  [...document.querySelectorAll('[data-action="download-cii"]')].some(button=>!button.disabled));

const runFailure=page=>page.locator('[data-active-phase="run"] tbody tr').evaluateAll(rows=>
  rows.map(row=>row.textContent).find(text=>text.includes('FAILED:'))?.replace(/^.*?FAILED:/,'FAILED:')||'');

/** Presses Run and answers "skip" in every weight popup. Returns {cii} or {failure}; throws when Run gives neither. */
export async function runSkippingWeights(page,timeoutMs=120000){
  await page.locator('[data-phase="run"]').click();
  await page.locator('[data-action="run"]').click();
  const skipBlanks=page.locator('[data-mode-a-rigid-skip-blanks]'),skipReview=page.locator('[data-rigid-review-skip]');
  for(const end=Date.now()+timeoutMs;Date.now()<end&&!await ciiReady(page);await page.waitForTimeout(500)){
    const failure=await runFailure(page);
    if(failure)return {cii:'',failure};
    if(await skipReview.count())await skipReview.click();
    else if(await skipBlanks.count()){
      await skipBlanks.click();
      await page.locator('[data-mode-a-rigid-apply]').click();
    }
  }
  assert.ok(await ciiReady(page),'Run gave neither a CII nor a failure in '+timeoutMs/1000+' s');
  const [download]=await Promise.all([page.waitForEvent('download'),
    page.locator('[data-action="download-cii"]:enabled').first().click()]);
  assert.match(download.suggestedFilename(),/\.cii$/i);
  return {cii:await readFile(await download.path(),'utf8'),failure:''};
}

/** When requested, Run must ask about the missing weights, refuse blanks, and give a CII only after they are answered. */
export async function checkRunAsksForWeights(page,record){
  await page.locator('[data-phase="run"]').click();
  await page.getByLabel('Review unresolved rigid weights before conversion').check();
  await page.locator('[data-action="run"]').click();
  await page.locator(POPUP_ROW).first().waitFor({timeout:60000});
  await page.locator('[data-mode-a-rigid-apply]').click();
  assert.match(await page.locator('[data-mode-a-rigid-status]').textContent(),/Nothing was applied/);
  assert.ok(await page.locator(POPUP_ROW).count()>0,'blank weights must keep the review open');
  assert.equal(await ciiReady(page),false);
  await page.locator('[data-mode-a-rigid-cancel]').first().click();
  await page.waitForFunction(()=>document.querySelector('[data-action="run"]')?.disabled===false,null,{timeout:30000});
  assert.equal(await ciiReady(page),false,'a cancelled review must not give a CII');
  const {cii,failure}=await runSkippingWeights(page);
  assert.equal(failure,'','Run gave no CII after the weights were skipped');
  const weights=ciiRigidWeights(cii);
  assert.equal(weights.filter(value=>Math.abs(value-SAVED_KG*CII_UNITS_PER_KG)<0.01).length,1,
    'the saved weight must be in the CII once');
  record.stages.runAfterSkips={rigids:weights.length,weighted:weights.filter(value=>value>0).length};
}

/** Account for each FirstpassXML contribution in the file or the omission report. */
async function assertSourceWeightsInCii(browser,xmlPath,record){
  const page=await browser.newPage({acceptDownloads:true});
  page.setDefaultTimeout(45000);
  await openSource(page,xmlPath,5);
  const {cii,failure}=await runSkippingWeights(page);
  const source=sourceWeightsKg(readSourceNodes(await readFile(xmlPath,'utf8')));
  const missing=failure?[]:weightsMissingFromCii(source,ciiRigidWeights(cii),CII_UNITS_PER_KG);
  record.stages.ciiWeights={failure,sourceParts:source.length,missingKg:missing};
  assert.equal(failure,'');
  assert.match(cii,/#\$ ELEMENTS/);
  if(missing.length){
    const [report]=await Promise.all([page.waitForEvent('download'),
      page.locator('[data-action="download-omitted-weights"]').first().click()]);
    const omitted=JSON.parse(await readFile(await report.path(),'utf8'));
    assert.deepEqual(omitted.rows.map(r=>r.weight).sort((a,b)=>a-b),missing.sort((a,b)=>a-b));
    assert.equal(new Set(omitted.rows.map(r=>r.reference)).size,missing.length);
    assert.equal(omitted.omittedKg,1469.8);
  }
  await page.close();
}

/**
 * Check the warning-first Run workflow and collect all discrepancies.
 */
export async function openRunFindings(browser,page,xmlPath,record){
  const failures=[];
  const attempt=async check=>{
    try{await check();}catch(error){failures.push(String(error?.message||error).slice(0,900));}
  };
  await page.locator('[data-phase="run"]').click();
  const run=page.locator('[data-action="run"]');
  await run.waitFor({timeout:30000});
  const rows=await page.locator('[data-active-phase="run"] tbody tr').evaluateAll(items=>Object.fromEntries(
    items.map(row=>[row.children[0]?.textContent.trim(),row.children[2]?.textContent.trim()])));
  await attempt(()=>assert.notEqual(rows['preview-audit'],'missing',
    'Run says the Preview has not been built, but it was built and verified'));
  await attempt(()=>assert.deepEqual(['support-mapper','resolver-json','manual-restraints']
    .filter(id=>rows[id]==='missing'),[],'Run calls steps that were not used "missing"'));
  await attempt(async()=>assert.equal(await run.isDisabled(),false,'Run must accept a source with staged JSON'));
  await attempt(()=>assertSourceWeightsInCii(browser,xmlPath,record));
  record.stages.openRunFindings=failures;
  return failures;
}
