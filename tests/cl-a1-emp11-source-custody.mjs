import assert from 'node:assert/strict';
import fs from 'node:fs';
import {replayEmpiricalSource} from '../converters/engineering-calculations/supports/cl-a1/empirical-source-replay.mjs';
import {modernStructuralAudit} from '../converters/engineering-calculations/supports/cl-a1/modern-structural-audit.mjs';
import {calculate} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
const saved=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),db=saved.inputs.sourceLibrary;
const before=JSON.stringify(db),baseline=replayEmpiricalSource(db),checks=[];
assert.equal(baseline.summary.historical.matchingChecks,180);assert.equal(baseline.summary.legacy.matchingChecks,126);assert.equal(baseline.summary.modern.records,16);assert.equal(baseline.summary.modern.differentChecks,21);assert.equal(baseline.summary.originalErrorCells,232);
const close=(a,b)=>assert.ok(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b)));
for(const r of modernStructuralAudit(db).rows){const x=db.modernAudit.records.find(v=>v.id===r.id),v=k=>x.cells[k].value;close(r.capacity,v('U'+x.geometryRow)*v('K12')/v('K23')/1000);close(r.axialStress,-1000*v('L'+x.loadRow)/v('U'+x.geometryRow));close(r.exactMx,v('N'+x.loadRow)*v('K16')/1000);close(r.exactMz,v('P'+x.loadRow)*v('K16')/1000);}
function scenario(name,mutate,unresolved,orphan=false){const s=structuredClone(db);mutate(s);const a=replayEmpiricalSource(s);assert.equal(a.summary.modern.records,16,name);assert.equal(a.summary.modern.unresolved,unresolved,name);assert.equal(a.summary.modern.recalculated,16-unresolved,name);assert.equal(a.summary.modern.unavailableChecks,4*unresolved,name);assert.deepEqual(a.modern.map(r=>r.originalResults),db.historicalStructural.map(r=>r.results),name);assert.equal(a.summary.originalErrorCells,232);assert.equal(a.summary.historical.matchingChecks,180);assert.equal(a.summary.legacy.matchingChecks,126);if(orphan)assert.ok(a.warnings.some(w=>w.includes('Unmatched modern audit IDs')));checks.push(name);}
scenario('C1 missing modern audit',s=>delete s.modernAudit,16);
scenario('C2 mismatched source hash',s=>s.modernAudit.sourceSha256='0'.repeat(64),16);
scenario('C3 missing individual record',s=>s.modernAudit.records.pop(),1);
scenario('C4 duplicate record',s=>s.modernAudit.records.push(structuredClone(s.modernAudit.records[0])),1);
scenario('C5 orphan record',s=>s.modernAudit.records.push({...s.modernAudit.records[0],id:'orphan'}),0,true);
scenario('C6 mismatched row nominal',s=>s.modernAudit.records[0].nps=999,1);
scenario('C7 invalid gamma',s=>s.modernAudit.records[0].cells.K23.value=0,1);
assert.equal(JSON.stringify(db),before);assert.deepEqual(replayEmpiricalSource(JSON.parse(before)),baseline);checks.push('G1 source immutability and exact roundtrip');
const r=calculate(saved.inputs);close(r.weld.maximum,saved.result.weld.maximum);close(r.empiricalDesign.combined.lowerBound,saved.result.empiricalDesign.combined.lowerBound);assert.deepEqual(r.empiricalDesign.grip,saved.result.empiricalDesign.grip);checks.push('G2 owner case stress/grip invariant');
console.log(JSON.stringify({checks,independentModernComparisons:64,summary:baseline.summary,modern:baseline.modern.map(r=>({nps:r.nps,status:r.status,checks:r.checks,warnings:r.warnings}))},null,2));
