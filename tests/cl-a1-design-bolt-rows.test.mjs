import assert from 'node:assert/strict';
import {test} from 'node:test';
import {TYPED,db,typedDesign} from './helpers/cl-a1-typed.mjs';
const dir='../converters/engineering-calculations/supports/cl-a1/';
const {installationTargets}=await import(dir+'installation-targets.mjs');
const {boltRows,boltSource,feaCapNote,drawingTorqueCheck,screenText}=await import(dir+'design-bolt-rows.mjs');
const {markManual,metricStressArea}=await import(dir+'linked-inputs.mjs');
const load=(nps,typed)=>typedDesign(nps,typed).bands[0];
const near=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<=t,`${a} vs ${b}`);
// Owner decision 26 Dec 2026: the clamp drawing's bolt governs at NPS 12 (roadmap R10.14).
test('NPS 12 Design tab uses the drawing M12, names its source and works from the typed values',()=>{
 const b=load(12),x=installationTargets(b).installation.bolts[0];
 assert.equal(b.actualFit.boltDiameter,12);
 assert.equal(boltSource(b,db),'M12 × 45 mm in a 14 mm hole, from clamp drawing STD-00-000000-MP-4337-00001-0022, Rev 02 standard table row 11');
 // One bolt per split carries D x b x p / 2, with the drawing's OD and 80 mm band width.
 const force=323.9*80*TYPED.pinstall/2,area=metricStressArea(12,1.75);
 near(x.force,force);near(x.stress,force/area);near(x.torque,TYPED.K*force*12/1000);near(x.utilization,force/area/TYPED.allow);
 const rows=boltRows(x,b,db);
 assert.ok(rows.every(([,v])=>v===null||typeof v!=='object'),'no object values, so no [object Object] on the page');
 assert.deepEqual(rows.find(r=>r[0]==='Split 1 your entered limit (MPa)'),['Split 1 your entered limit (MPa)',TYPED.allow]);
 assert.ok(!rows.some(r=>/historical screen/.test(r[0])),'the built-in catalogue carries no historical screen');
});
test('an over-stressed drawing bolt points to the FEA tab cap at the typed limit',()=>{
 const b=load(12),x=installationTargets(b).installation.bolts[0],note=feaCapNote(b,db,x);
 assert.match(note,new RegExp(`caps this M12 bolt at ${TYPED.allow} MPa on its thread minor area`));
 assert.match(note,/does not reach the 2\.5 MPa largest service pressure/);
});
test('no FEA note for a bolt within the limit, one the user changed, or a missing limit',()=>{
 const b=load(12),x=installationTargets(b).installation.bolts[0];
 assert.equal(feaCapNote(b,db,{...x,utilization:.5}),null);
 const c=load(12);markManual(c,'actualFit.boltDiameter',16);c.actualFit.boltDiameter=16;
 assert.equal(boltSource(c,db),'M16, entered by you');
 assert.equal(feaCapNote(c,db,{utilization:2}),null);
 assert.equal(feaCapNote(load(12,{...TYPED,allow:undefined}),db,{utilization:null}),null);
});
test('drawing torque is compared at the typed nut factor and limit, and only warns',()=>{
 const c=drawingTorqueCheck(load(12),db),area=metricStressArea(12,1.75),preload=1000*375/(TYPED.K*12);
 near(c.preload,preload);near(c.stress,preload/area);near(c.ratio,preload/area/TYPED.allow);
 assert.match(c.warning,/375 N·m on the M12 bolt.*nut factor 0\.22.*of the 310 MPa limit in use/);
 assert.match(c.warning,/never in a design result/);
 const small=drawingTorqueCheck(load(2),db);assert.ok(small.ratio<1);assert.equal(small.warning,null);
});
test('drawing torque check says it was not run until nut factor and limit are typed',()=>{
 const none=drawingTorqueCheck(load(12,{}),db);
 assert.equal(none.warning,null);assert.ok(!('ratio' in none));
 assert.match(none.needs,/not run: type the nut factor and the bolt stress limit/);
 assert.match(drawingTorqueCheck(load(12,{K:.22}),db).needs,/not run: type the bolt stress limit/);
});
test('screen text needs a criterion, which only a loaded file can carry',()=>{
 assert.equal(screenText(null),null);assert.equal(screenText({criterion:0}),null);
 assert.match(screenText({criterion:310,ratio:null}),/from your loaded workbook.*ratio not calculated/);
});
