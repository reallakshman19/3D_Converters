/**
 * Steps 6 (Weight Match) and 10 (Run) of the XML to CII 2019 tab as users see them: both come from the v0.45 copy
 * (xml-cii-v055-seam.js). Used by the EF-05 end-to-end check, locally and on the published site.
 * Expected values are read from the source XML or typed by the check, never taken from the app's own output.
 */
import assert from 'node:assert/strict';
import {readSourceNodes,ciiRigidWeights} from './xml229-v045-weight-source.mjs';

const POPUP_ROW='[data-mode-a-rigid-review-row]';
const CII_BUTTON='[data-action="download-cii"]:enabled';
const ELEMENT_LINES=15; // lines per element in the CII 2019 ELEMENTS section
const CII_UNITS_PER_KG=10; // the Run page's own "kg -> N weight conversion (x10)", asserted to be on
const WEIGHTED_TYPES=['RIGID','FLAN','VALV','INST'];
const LONG_MS=600000; // a wait limit: with masters and staged JSON the conversion alone took 186 s locally

function elementLines(ciiText){
  const lines=String(ciiText).split(/\r?\n/),start=lines.findIndex(line=>line.startsWith('#$ ELEMENTS'));
  assert.ok(start>=0,'the CII has no ELEMENTS section');
  const end=lines.findIndex((line,index)=>index>start&&line.startsWith('#$'));
  return lines.slice(start+1,end<0?undefined:end).filter(line=>line.trim());
}

/** Node numbers of each source branch, in file order. Unnumbered nodes (-1) are left out. */
function branchNumbers(xmlText){
  const branches=[];
  for(const node of readSourceNodes(xmlText)){
    branches[node.branch]??=new Set();
    if(node.number>0)branches[node.branch].add(node.number);
  }
  return branches;
}

/** Every source branch must have an element between two of its own nodes. Returns the CII's rigid weights. */
export function checkCiiAgainstSource(ciiText,xmlText){
  const lines=elementLines(ciiText);
  assert.equal(lines.length%ELEMENT_LINES,0,'the ELEMENTS section is cut short');
  const ends=lines.filter((line,index)=>index%ELEMENT_LINES===0).map(line=>line.trim().split(/\s+/).map(Number));
  const lost=branchNumbers(xmlText).flatMap((own,index)=>
    ends.some(([from,to])=>own.has(from)&&own.has(to))?[]:[index+1]);
  assert.deepEqual(lost,[],'source branches without any element in the CII');
  const weights=ciiRigidWeights(ciiText);
  assert.ok(weights.length>0,'the CII has no rigids');
  return weights;
}

/** Step 6: "Recheck missing weights" must list parts of this source that have no weight in it, each once. */
export async function checkWeightMatchList(page,xmlText){
  await page.locator('[data-phase="weight-match"]').click();
  await page.locator('[data-phase6-refresh-review]').click();
  await page.waitForFunction(()=>/unresolved source physical masses|failed/i.test(
    document.querySelector('[data-phase6-status]')?.textContent||''),null,{timeout:LONG_MS});
  const status=await page.locator('[data-phase6-status]').textContent();
  const rows=page.locator('[data-phase6-ledger-row][data-phase6-ledger-status="pending"]');
  const keys=await rows.evaluateAll(items=>items.map(row=>row.children[2]?.textContent.trim()));
  assert.equal(Number(status.match(/^(\d+) unresolved/)?.[1]),keys.length,'status and table disagree: '+status);
  assert.ok(keys.length>0,'EF-05 has no weights, so parts must be listed: '+status);
  assert.equal(new Set(keys).size,keys.length,'a part is listed twice');
  const weightless=new Set(readSourceNodes(xmlText).filter(node=>!(node.kg>0)).map(node=>node.ref+'_'+node.endpoint));
  assert.deepEqual(keys.filter(key=>!weightless.has(key)),[],'listed parts that are not weightless in the source');
  return {status:status.slice(0,300),listed:keys.length};
}

/** First weight review: blanks are refused, then one weight may be typed and the rest are skipped. */
async function answerFirstReview(page,typedKg){
  const rows=page.locator(POPUP_ROW);
  await rows.first().waitFor({timeout:120000});
  const asked=await rows.count();
  const keys=await rows.evaluateAll(items=>items.map(row=>row.dataset.issueKey));
  assert.equal(new Set(keys).size,asked,'every asked part needs its own key');
  await page.locator('[data-mode-a-rigid-apply]').click();
  assert.equal(await rows.count(),asked,'blank weights must keep the review open');
  assert.match(await page.locator('[data-mode-a-rigid-status]').textContent(),/Nothing was applied/);
  assert.equal(await page.locator(CII_BUTTON).count(),0,'no CII before the weights are answered');
  if(typedKg)await rows.first().locator('input[type="number"]').fill(String(typedKg));
  await page.locator('[data-mode-a-rigid-skip-blanks]').click();
  await page.locator('[data-mode-a-rigid-apply]').click();
  return {asked,keys,typedKey:typedKg?keys[0]:''};
}

/** Waits for the CII. v0.45 asks a second time for the skipped weights; answered if shown, so not required. */
async function waitForCii(page){
  let askedAgain=0;
  for(;;){
    const next=await page.waitForFunction(button=>{
      if(document.querySelector('[data-rigid-review-skip]'))return {review:true};
      if(document.querySelector(button))return {ready:true};
      const failure=[...document.querySelectorAll('[data-active-phase="run"] tbody tr')]
        .map(row=>row.textContent).find(text=>text.includes('FAILED:'));
      if(failure)return {failure:failure.slice(0,900)};
      const summary=[...document.querySelectorAll('*')].find(item=>!item.children.length&&
        /^\d+ succeeded · \d+ failed/.test(item.textContent.trim()));
      return summary?{failure:'it ended without a CII: '+summary.textContent.trim()}:null;
    },CII_BUTTON,{timeout:LONG_MS}).then(handle=>handle.jsonValue());
    assert.equal(next.failure,undefined,'Run failed: '+next.failure);
    if(next.ready)return askedAgain;
    assert.equal(askedAgain,0,'the second weight review came back after Skip Review');
    askedAgain=await page.locator('.mc-rigid-review-input').count();
    await page.locator('[data-rigid-review-skip]').click();
    await page.locator('[data-rigid-review-skip]').waitFor({state:'detached',timeout:LONG_MS});
  }
}

/** Presses Run, answers the weight reviews and downloads the CII, as a user would. */
export async function runAndDownloadCii(page,{typedKg=0}={}){
  await page.locator('[data-phase="run"]').click();
  const run=page.locator('[data-active-phase="run"] [data-action="run"]');
  await run.waitFor({timeout:60000});
  assert.equal(await page.locator('label',{hasText:'weight conversion'}).locator('input').isChecked(),true);
  assert.equal(await page.locator(CII_BUTTON).count(),0,'a CII is offered before Run');
  await page.getByLabel('Review unresolved rigid weights before conversion').check();
  await run.click();
  const {asked,keys,typedKey}=await answerFirstReview(page,typedKg);
  const askedAgain=await waitForCii(page);
  const [download]=await Promise.all([
    page.waitForEvent('download'),
    page.locator(CII_BUTTON).first().click(),
  ]);
  assert.match(download.suggestedFilename(),/\.cii$/i);
  return {download,answers:{keys,typedKey},reviews:{asked,askedAgain,typedKg}};
}

/** Each CII rigid as {key, kg}: the branch name and the node its element ends at, as the weight review names a part. */
export function rigidsByPart(ciiText){
  const lines=elementLines(ciiText),weights=ciiRigidWeights(ciiText),rigids=[];
  let branch='';
  for(let at=0;at<lines.length;at+=ELEMENT_LINES){
    // Line 1: from and to node. Line 11: branch name, written where it changes. Line 13: bend and rigid pointers.
    branch=lines[at+10].trim().replace(/^\d+\s*/,'')||branch;
    const rigid=Number(lines[at+12].trim().split(/\s+/)[1]);
    if(rigid)rigids.push({key:branch+'::'+Number(lines[at].trim().split(/\s+/)[1]),kg:weights[rigid-1]/CII_UNITS_PER_KG});
  }
  assert.equal(rigids.length,weights.length,'every RIGID line must belong to one element');
  return rigids;
}

/**
 * Parts skipped as 0 kg must be 0 kg in the CII. Where the part keeps its source node number that is checked part by
 * part. The app renumbers the others, so for them the count is checked: no more weighted rigids than the source has
 * weight-bearing parts that the review never asked about.
 */
export function assertSkippedStayZero(ciiText,xmlText,{keys,typedKey}){
  const skipped=new Set(keys.filter(key=>key!==typedKey)),rigids=rigidsByPart(ciiText);
  const checked=rigids.filter(rigid=>skipped.has(rigid.key));
  assert.ok(checked.length>0,'no CII rigid ends at a skipped part, so the skips cannot be checked');
  assert.deepEqual(checked.filter(rigid=>rigid.kg!==0),[],'parts skipped as 0 kg have a weight in the CII');
  const parts=new Set(readSourceNodes(xmlText).filter(node=>WEIGHTED_TYPES.includes(node.type)).map(node=>node.branch+'|'+node.ref));
  const notAsked=parts.size-keys.length;
  const others=rigids.filter(rigid=>!skipped.has(rigid.key)&&rigid.key!==typedKey&&rigid.kg>0).length;
  assert.ok(others<=notAsked,others+' other rigids have a weight, but only '+notAsked+' parts were never asked about');
  return {skippedCheckedByNumber:checked.length,weightedNotAskedAbout:others,notAsked};
}

/** How many rigids carry the typed weight; it must be exactly one. */
export function assertTypedWeightOnce(weights,typedKg){
  const hits=weights.filter(value=>Math.abs(value-typedKg*CII_UNITS_PER_KG)<0.01).length;
  assert.equal(hits,1,'the typed '+typedKg+' kg must be in the CII exactly once');
}
