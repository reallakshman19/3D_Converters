import assert from 'node:assert/strict';
import {test} from 'node:test';
import {TYPED,typedDesign} from './helpers/cl-a1-typed.mjs';
const dir='../converters/engineering-calculations/supports/cl-a1/';
const F=await import(dir+'fea-master-fields.mjs');
const {r50Master}=await import(dir+'fea-master-r50.mjs');
const {earGeometry}=await import(dir+'fea-master-ear.mjs');
const {earBoltForce,earBoltInputs}=await import(dir+'fea-master-ear-bolt.mjs');
const {checkStatus}=await import(dir+'fea-master-view.mjs');
const {solveLocal}=await import(dir+'local-continuum.mjs');
const {solveJoint}=await import(dir+'joint-continuum.mjs');

test('ear fill (owner choice 22 Dec): NPS 8 takes B, A, C, D and G from drawing -0022 row 9',()=>{
 const r=r50Master(typedDesign(8),{strip:'ear'});
 assert.equal(r.ok,true,r.message);
 const v=r.values;
 assert.equal(v.localRegion,'ear');assert.equal(v.localLength,35.95);assert.equal(v.localDepth,12);assert.equal(v.localWidth,65);
 assert.equal(v.jointModel,'hole');assert.equal(v.jointLength,57.95);assert.equal(v.jointDepth,65);assert.equal(v.jointWidth,12);
 assert.equal(v.holeRadius,7);assert.equal(v.holeX,35.95);assert.equal(v.holeY,0);
 assert.match(r.sources.localLength,/C\/2 - OD\/2 - B = 315\/2 - 219\.1\/2 - 12 .*-0022 Rev 02, clamp table row 9/);
 assert.match(r.sources.holeRadius,/Hole G \/ 2 = 14\/2/);
 assert.match(r.message,/ear sizes from drawing -0022/);
});

test('ear fill works the force on one ear from the typed values and leaves the planar perforated-ear loads blank',()=>{
 const design=typedDesign(8),r=r50Master(design,{strip:'ear'}),bolt=earBoltForce(8,14,earBoltInputs(design.bands[0]));
 assert.equal(bolt.limit.limit,TYPED.allow);
 assert.equal(r.values.localFy,bolt.force.value);assert.equal(r.values.localFx,0);assert.equal(r.values.localM,0);
 for(const k of ['jointFx','jointFy','jointM','bearingPressure'])assert.ok(!(k in r.values),k);
 assert.ok(r.gaps.some(g=>g[0]==='earPlane'));
 assert.equal(checkStatus('local',r.values).ready,true);
 const local=solveLocal(F.caseFromMaster('local',r.values));
 assert.ok(local&&typeof local==='object'&&!local.error,JSON.stringify(local?.error));
});

test('with nothing typed the ear force stays blank and the fill names what to type',()=>{
 const r=r50Master(typedDesign(8,{}),{strip:'ear'});
 assert.equal(r.ok,true);assert.ok(!('localFy' in r.values));
 assert.match(r.gaps.find(g=>g[0]==='earForce')[1],/type the installation pressure target on the Design tab/);
 assert.equal(checkStatus('local',r.values).ready,false);
});

test('with an entered bolt force the filled ear strip and perforated ear solve with the unchanged solvers',()=>{
 const m={...r50Master(typedDesign(8),{strip:'ear'}).values,localFx:0,localFy:1000,localM:0,jointFx:0,jointFy:1000,jointM:0,bearingPressure:10,bearingAngle:0};
 const local=solveLocal(F.caseFromMaster('local',m));
 assert.ok(local&&typeof local==='object'&&!local.error,JSON.stringify(local?.error));
 const joint=solveJoint(F.caseFromMaster('joint',m));
 assert.ok(joint&&typeof joint==='object'&&!joint.error,JSON.stringify(joint?.error));
});

test('every drawing row keeps the hole inside the plate, and the web fill is unchanged by default',()=>{
 for(const nps of [0.5,2,8,14,24,48]){const e=earGeometry(nps);assert.ok(e.plateLength.value-e.holeX.value>e.holeRadius.value&&e.rootWidth.value/2>e.holeRadius.value,'NPS '+nps);}
 assert.equal(earGeometry(5),null);
 const web=r50Master(typedDesign(8));
 assert.equal(web.values.localRegion,'web');assert.equal(web.values.localLength,100);assert.deepEqual(web.gaps.map(g=>g[0]),['ear','stiffener']);
});
