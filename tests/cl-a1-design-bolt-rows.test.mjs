import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
const dir='../converters/engineering-calculations/supports/cl-a1/';
const {applyAllHistory}=await import(dir+'historical-preset.mjs');
const {parseSource}=await import(dir+'source-data.mjs');
const {installationTargets}=await import(dir+'installation-targets.mjs');
const {boltRows,boltSource,feaCapNote,drawingTorqueCheck,screenText}=await import(dir+'design-bolt-rows.mjs');
const {markManual}=await import(dir+'linked-inputs.mjs');
const html=await readFile(new URL(dir+'index.html',import.meta.url),'utf8');
const db=parseSource(html.match(/<script type="application\/json" id="embedded-source-library">([\s\S]*?)<\/script>/)[1]);
const blankBand=()=>({sourcePopulationPending:true,geometry:{},installation:{mode:'closure'},mu:null,splits:[[{}],[{}]]});
const load=nps=>{const s={schema:'CL-A1.R02',serviceModel:'empirical',inputPopulationMode:'trial',assemblyBasis:'drawing',source:{},bands:[blankBand()],loads:{},offset:[null,null,null],section:{},welds:[],weldAllow:null};applyAllHistory(s,db,{nps,blankBand});return s.bands[0];};
const near=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<=t,`${a} vs ${b}`);

// Owner decision 26 Dec 2026: the clamp drawing's bolt governs at NPS 12 (roadmap R10.14).
test('NPS 12 Design tab uses the drawing M12 and names its source; numbers unchanged',()=>{
 const b=load(12),t=installationTargets(b),x=t.installation.bolts[0];
 assert.equal(b.actualFit.boltDiameter,12);
 assert.equal(boltSource(b,db),'M12 × 45 mm in a 14 mm hole, from clamp drawing STD-00-000000-MP-4337-00001-0022, Rev 02 standard table row 11');
 near(x.force,38868);near(x.stress,461.25163742246554);near(x.torque,93.2832);near(x.historicalScreen.ratio,2.0500072774331803);
 const rows=boltRows(x,b,db);
 assert.ok(rows.every(([,v])=>v===null||typeof v!=='object'),'no object values, so no [object Object] on the page');
 assert.deepEqual(rows.find(r=>r[0]==='Split 1 historical screen'),['Split 1 historical screen','225 MPa, torque calc 0014 G50 and note B52 (a workbook screen, not a grade allowable): 205 % of it']);
});
test('NPS 12 points to the FEA tab cap: 17,155.7 N per bolt, strip stress 1.324 MPa, fails 1.5 MPa',()=>{
 const b=load(12),x=installationTargets(b).installation.bolts[0],note=feaCapNote(b,db,x);
 assert.match(note,/caps this M12 bolt at 225 MPa on its thread minor area \(17155\.7 N per bolt, 41\.2 N·m\)/);
 assert.match(note,/clamp strip stress is 1\.324 MPa, which fails 0014's 1\.5 MPa/);
});
test('no FEA note for a bolt within the screen or one the user entered',()=>{
 const b=load(14),x=installationTargets(b).installation.bolts[0];
 assert.ok(x.historicalScreen.ratio<1);assert.equal(feaCapNote(b,db,x),null);
 const c=load(12);markManual(c,'actualFit.boltDiameter',16);c.actualFit.boltDiameter=16;
 assert.equal(boltSource(c,db),'M16, entered by you');
 assert.equal(feaCapNote(c,db,{historicalScreen:{ratio:2}}),null);
});
test('drawing torque at 0014 nut factor 0.2: warning, values from the drawing table',()=>{
 const c=drawingTorqueCheck(load(12),db);
 near(c.preload,156250,1e-6);near(c.area,84.26636752380863,1e-9);near(c.stress,1854.2391774019818,1e-6);
 assert.match(c.warning,/375 N·m on the M12 bolt.*156250 N of preload, 1854\.2 MPa on the 84\.3 mm² tensile stress area, 824\.1 % of the 225 MPa screen/);
 assert.match(c.warning,/never in a design result/);
 const small=drawingTorqueCheck(load(2),db);near(small.stress,123.6,0.1);assert.equal(small.warning,null);
});
test('screen text needs a criterion',()=>{
 assert.equal(screenText(null),null);assert.equal(screenText({criterion:0}),null);
 assert.match(screenText({criterion:225,ratio:null}),/ratio not calculated/);
});
