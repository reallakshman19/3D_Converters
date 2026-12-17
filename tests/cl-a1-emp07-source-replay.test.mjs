import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {replayEmpiricalSource} from '../converters/engineering-calculations/supports/cl-a1/empirical-source-replay.mjs';
import {auditBandSource,applyDrawingGeometry} from '../converters/engineering-calculations/supports/cl-a1/source-authority.mjs';
import {applyHistoricalPressure} from '../converters/engineering-calculations/supports/cl-a1/empirical-design.mjs';
import {calculate} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
const file=process.env.CL_A1_EMP03_SOURCE;
if(!file){console.log('Private source replay NOT_RUN');process.exit(0)}
const db=JSON.parse(readFileSync(file,'utf8')),snapshot=JSON.stringify(db),r=replayEmpiricalSource(db);
assert.equal(r.summary.historical.matched,18,'E07_HIST');assert.equal(r.summary.historical.matchingChecks,180,'E07_HIST');assert.equal(r.summary.legacy.matched,9,'E07_LEGACY');assert.equal(r.summary.legacy.matchingChecks,126,'E07_LEGACY');assert.equal(r.summary.modern.recalculated,16,'E07_MODERN');assert.equal(r.summary.originalErrorCells,232,'E07_ERRORS');
assert.equal(r.summary.modern.matchingChecks,43,'E07_MODERN_COMPARE');assert.equal(r.summary.modern.differentChecks,21,'E07_MODERN_COMPARE');
let checks=0;for(const q of r.modern){const original=db.modernAudit.records.find(v=>v.id===q.source.id),v=k=>original.cells[k].value,A=v('U'+original.geometryRow),stress=v('K12')/v('K23'),L=original.loadRow;
 for(const [a,b] of [[q.corrected.capacity,A*stress/1000],[q.corrected.axialStress,-1000*v('L'+L)/A],[q.corrected.exactMx,v('N'+L)*v('K16')/1000],[q.corrected.exactMz,v('P'+L)*v('K16')/1000]]){assert.ok(Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),'E07_CORRECTED');checks++}assert.ok(['#REF!','#VALUE!'].includes(q.originalResults.AQ.value),'E07_ERRORS');}
const bad=structuredClone(db);bad.historical[0].groupForce+=100;const h=replayEmpiricalSource(bad);assert.equal(h.historical[0].status,'REPLAY_DIFFERENCE','E07_MISMATCH');assert.equal(h.summary.historical.matched,17);assert.equal(h.historical[0].checks.filter(v=>v.status==='DIFFERENT').length,2);
const missing=structuredClone(db);delete missing.historical[0].normalMin;assert.equal(replayEmpiricalSource(missing).historical[0].status,'UNRESOLVED','E07_MISSING');
const wrong=structuredClone(db);wrong.historical[0].lookupScheduleId='wrong';assert.equal(replayEmpiricalSource(wrong).historical[0].status,'UNRESOLVED','E07_IDENTITY');
const stale=structuredClone(db);stale.modernAudit.records[0].sourceSha256='bad';assert.equal(replayEmpiricalSource(stale).modern[0].status,'UNRESOLVED','E07_MODERN_IDENTITY');
const old=structuredClone(db);delete old.modernAudit;assert.equal(replayEmpiricalSource(old).summary.modern.recalculated,0);assert.ok(replayEmpiricalSource(old).warnings.some(w=>w.includes('not available')));
const band=applyDrawingGeometry(applyHistoricalPressure({geometry:{},empirical:{}},db,db.historical[0].id),db.drawing[0],db,'normal-line');const warnings=auditBandSource(band,null).warnings;assert.ok(warnings.some(w=>w.includes('drawing source library unavailable')),'E07_DETACH');assert.ok(warnings.some(w=>w.includes('OD source library unavailable')),'E07_DETACH');
const c={serviceModel:'empirical',source:{},sourceLibrary:db,bands:[band],loads:{Fx:1000,Fy:0,Fz:0,Mx:0,My:0,Mz:0},offset:[0,0,0],section:{},welds:[]};const before=calculate(c);replayEmpiricalSource(db);assert.deepEqual(calculate(c),before,'E07_NONINTERFERENCE');const detached=calculate({...c,sourceLibrary:undefined});assert.deepEqual(detached.empiricalDesign.grip,before.empiricalDesign.grip,'E07_DETACH_GRIP');assert.ok(detached.empiricalDesign.bands[0].historical.warning.includes('unavailable'));assert.equal(JSON.stringify(db),snapshot,'E07_SOURCE_MUTATION');assert.deepEqual(JSON.parse(JSON.stringify(r)),r,'E07_ROUNDTRIP');
console.log(JSON.stringify({summary:r.summary,independentModernChecks:checks,criticalFalsifiers:['original numeric replay','mismatch','missing value','wrong OD lineage','wrong modern identity','detached provenance'],generalFalsifiers:['source immutability','roundtrip and design noninterference']}));
