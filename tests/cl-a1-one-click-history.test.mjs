import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
const dir='../converters/engineering-calculations/supports/cl-a1/';
const {applyAllHistory,historicalLimits,historicalSizes,historicalCoverage}=await import(dir+'historical-preset.mjs');
const {parseSource}=await import(dir+'source-data.mjs');
const {plainCheck}=await import(dir+'workspace-ui.mjs');
const html=await readFile(new URL(dir+'index.html',import.meta.url),'utf8');
const db=parseSource(html.match(/<script type="application\/json" id="embedded-source-library">([\s\S]*?)<\/script>/)[1]);
const blankBand=()=>({sourcePopulationPending:true,geometry:{},installation:{mode:'closure'},mu:null,splits:[[{}],[{}]]});
const empty=()=>({schema:'CL-A1.R02',serviceModel:'empirical',inputPopulationMode:'trial',assemblyBasis:'drawing',source:{},bands:[blankBand()],loads:{},offset:[null,null,null],section:{},welds:[],weldAllow:null});
test('R50 stress limits come from the workbook cells and match the historical calculation',()=>{
 const l=historicalLimits(db,6);
 assert.deepEqual([l.fy,l.fu,l.gammaM0,l.gammaM2,l.betaW],[245,400,1,1.25,.85]);
 assert.equal(l.section,245);assert.ok(Math.abs(l.weld-217.355)<.001);
 for(const n of [.5,.75,1,1.5])assert.equal(historicalLimits(db,n),null,'NPS '+n+' has no R50 limits');
});
test('size list says which sizes have no shoe or no limits',()=>{
 const sizes=historicalSizes(db);assert.equal(sizes.length,20);
 assert.equal(historicalCoverage(db,6).label,'NPS 6');
 assert.equal(historicalCoverage(db,1).label,'NPS 1 (no shoe, no stress limits)');
 assert.equal(historicalCoverage(db,30).label,'NPS 30 (no shoe)');
});
test('one action fills every built-in input for a covered size and lists the values to type',()=>{
 const s=empty(),r=applyAllHistory(s,db,{nps:6,blankBand});
 assert.equal(r.ok,true);
 assert.deepEqual(r.missing,['friction coefficient, minimum service pressure, maximum service pressure, installation pressure target, nut factor, bolt stress limit (type them, or load your own R50 file)']);
 assert.equal(s.bands[0].mu??null,null);assert.equal(s.bands[0].empirical?.pinstall??null,null);
 assert.equal(s.bands.length,2);assert.ok(s.bands.every(b=>b.linkedInputs.nps===6));
 assert.equal(s.serviceLoadTrial.mode,'workbook');assert.ok(s.welds.length&&s.empiricalPlate.plates.length);
 assert.equal(s.structuralCriterion.basis,'historical');assert.equal(s.structuralCriterion.fy,245);
});
test('kept: entered pipe material and project criteria; reported: what R50 lacks',()=>{
 const s=empty();s.source.pipeMaterial='SS';s.structuralCriterion={basis:'project',fy:300,gammaM0:1};
 const r=applyAllHistory(s,db,{nps:6,blankBand});
 assert.equal(s.source.pipeMaterial,'SS');assert.equal(s.structuralCriterion.fy,300);assert.match(r.message,/project stress criteria \(kept\)/);
 const small=applyAllHistory(empty(),db,{nps:1,blankBand});
 assert.match(small.message,/Still needed: friction coefficient.*; loads.*shoe and weld geometry.*stress limits/);
 assert.equal(applyAllHistory(empty(),db,{nps:5,blankBand}).ok,false);
 assert.equal(applyAllHistory(empty(),null,{nps:6}).ok,false);
});
test('plain checks name the limit and its basis',()=>{
 const fmt=v=>String(Math.round(v*1000)/1000);
 assert.match(plainCheck(2,{ratio:.01,limit:200,basis:'your project limit'},fmt).text,/^Within limit: 1% of 200 MPa \(your project limit\)\.$/);
 assert.equal(plainCheck(2,{ratio:1.2,limit:200,basis:'x'},fmt).kind,'exceeded');
 assert.match(plainCheck(2,null,fmt).text,/No limit set/);
 assert.equal(plainCheck(null,null,fmt).kind,'not-calculated');
});
