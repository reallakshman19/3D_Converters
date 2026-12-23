import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
const dir='../converters/engineering-calculations/supports/cl-a1/';
const F=await import(dir+'fea-master-fields.mjs');
const {r50Master}=await import(dir+'fea-master-r50.mjs');
const {earGeometry}=await import(dir+'fea-master-ear.mjs');
const {applyAllHistory}=await import(dir+'historical-preset.mjs');
const {parseSource}=await import(dir+'source-data.mjs');
const {checkStatus}=await import(dir+'fea-master-view.mjs');
const {solveLocal}=await import(dir+'local-continuum.mjs');
const {solveJoint}=await import(dir+'joint-continuum.mjs');
const html=await readFile(new URL(dir+'index.html',import.meta.url),'utf8');
const db=parseSource(html.match(/id="embedded-source-library">([\s\S]*?)<\/script>/)[1]);
const r50Design=nps=>{
 const blankBand=()=>({sourcePopulationPending:true,geometry:{},installation:{mode:'closure'},mu:null,splits:[[{}],[{}]]});
 const s={schema:'CL-A1.R02',serviceModel:'empirical',inputPopulationMode:'trial',assemblyBasis:'drawing',source:{},bands:[blankBand()],loads:{},offset:[null,null,null],section:{},welds:[],weldAllow:null};
 assert.equal(applyAllHistory(s,db,{nps,blankBand}).ok,true);return s;
};

test('ear fill (owner choice 22 Dec): NPS 8 takes B, A, C, D and G from drawing -0022 row 9',()=>{
 const r=r50Master(r50Design(8),{strip:'ear'});
 assert.equal(r.ok,true,r.message);
 const v=r.values;
 assert.equal(v.localRegion,'ear');assert.equal(v.localLength,35.95);assert.equal(v.localDepth,12);assert.equal(v.localWidth,65);
 assert.equal(v.jointModel,'hole');assert.equal(v.jointLength,57.95);assert.equal(v.jointDepth,65);assert.equal(v.jointWidth,12);
 assert.equal(v.holeRadius,7);assert.equal(v.holeX,35.95);assert.equal(v.holeY,0);
 assert.match(r.sources.localLength,/C\/2 - OD\/2 - B = 315\/2 - 219\.1\/2 - 12 .*-0022 Rev 02, clamp table row 9/);
 assert.match(r.sources.holeRadius,/Hole G \/ 2 = 14\/2/);
 assert.match(r.message,/ear sizes from drawing -0022/);
});

test('ear fill takes the strip force from 0014 and leaves the planar perforated-ear loads blank',()=>{
 const r=r50Master(r50Design(8),{strip:'ear'});
 assert.equal(r.values.localFy,32865);assert.equal(r.values.localFx,0);assert.equal(r.values.localM,0);
 for(const k of ['jointFx','jointFy','jointM','bearingPressure'])assert.ok(!(k in r.values),k);
 assert.deepEqual(r.gaps.map(g=>g[0]),['earPlane','boltFit']);
 assert.equal(checkStatus('local',r.values).ready,true);
 const local=solveLocal(F.caseFromMaster('local',r.values));
 assert.ok(local&&typeof local==='object'&&!local.error,JSON.stringify(local?.error));
});

test('with an entered bolt force the filled ear strip and perforated ear solve with the unchanged solvers',()=>{
 const m={...r50Master(r50Design(8),{strip:'ear'}).values,localFx:0,localFy:1000,localM:0,jointFx:0,jointFy:1000,jointM:0,bearingPressure:10,bearingAngle:0};
 const local=solveLocal(F.caseFromMaster('local',m));
 assert.ok(local&&typeof local==='object'&&!local.error,JSON.stringify(local?.error));
 const joint=solveJoint(F.caseFromMaster('joint',m));
 assert.ok(joint&&typeof joint==='object'&&!joint.error,JSON.stringify(joint?.error));
});

test('every drawing row keeps the hole inside the plate, and the web fill is unchanged by default',()=>{
 for(const nps of [0.5,2,8,14,24,48]){const e=earGeometry(nps);assert.ok(e.plateLength.value-e.holeX.value>e.holeRadius.value&&e.rootWidth.value/2>e.holeRadius.value,'NPS '+nps);}
 assert.equal(earGeometry(5),null);
 const web=r50Master(r50Design(8));
 assert.equal(web.values.localRegion,'web');assert.equal(web.values.localLength,100);assert.deepEqual(web.gaps.map(g=>g[0]),['tipDepth','ear']);
});
