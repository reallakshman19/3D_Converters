import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseSource,sourceDiagnostics,applyDrawingGeometry,applyScheduleGeometry} from '../converters/engineering-calculations/supports/cl-a1/source-data.mjs';
import {auditCaseSource} from '../converters/engineering-calculations/supports/cl-a1/source-authority.mjs';
import {calculate} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
// Synthetic dimensional counterexamples test only identity semantics; original project evidence is replayed separately.
const source={id:'sample',revision:'R1',fileName:'test-reference',sha256:'a'.repeat(64)};
const record=(id,fields)=>({id,sourceId:'sample',revision:'R1',locator:id,...fields});
const drawing=record('d1',{nps:4,width:40,thickness:6,bolt:20,torque:80});
const d2=record('d2',{...drawing,id:'d2',locator:'d2',width:55});
const schedule=[record('sample:Pipe Sch:C15',{locator:'Pipe Sch!C15',nps:4,dn:100,series:'metallic-b36',od:114}),record('sample:Pipe Sch:D15',{locator:'Pipe Sch!D15',nps:4,dn:100,series:'cuni-90-10',od:114}),record('sample:Pipe Sch:C16',{locator:'Pipe Sch!C16',nps:5,dn:125,series:'metallic-b36',od:140})];
const historical=record('h1',{dn:100,nps:5,od:114,width:30,bolt:10,count:4,groupArea:200,pinstall:2,pmin:.5,pmax:1,mu:.2,torqueRounded:20,lookupScheduleId:'sample:Pipe Sch:D15',lookupSeries:'cuni-90-10',lookupColumn:4,column:'P',cells:{10:{cell:'P10',value:100},11:{cell:'P11',value:114,formula:"VLOOKUP(P10,'Pipe Sch'!$A$10:$D$50,4,0)"}}});
const raw={schema:'CL-A1.source.v1',sources:[source],drawing:[drawing,d2],schedule,historical:[historical],legacy:[],historicalStructural:[record('err',{results:{x:{type:'e',value:'#REF!'}}})],structuralErrors:[record('cell',{cell:'X1',value:'#REF!',type:'e'})],historicalBasis:{sourceId:'sample',nutFactor:.2,stressCriterion:225}};
const db=parseSource(JSON.stringify(raw)),d=sourceDiagnostics(db);
assert.equal(d.rows.length,2);assert.equal(d.hist[0].identity.lookup.id,'sample:Pipe Sch:D15');assert.equal(d.counts.nominalConflicts,1);assert.equal(d.rows[0].association,'SEARCH_CANDIDATES_ONLY');assert.equal(d.rows[1].drawing.width,55);
// CF01: identical numeric OD is not evidence of the same material series.
let bad=structuredClone(raw);bad.historical[0].lookupScheduleId='sample:Pipe Sch:C15';assert.equal(sourceDiagnostics(parseSource(JSON.stringify(bad))).hist[0].identity.lookup,null);
// CF02: width/thickness application does not alter hardware, radius, actual torque or materials.
const band={geometry:{radius:77,bandE:200000},splits:[[{torque:9,d:10}],[{torque:9,d:10}]],installation:{mode:'torque'},mu:.2};
let b=applyDrawingGeometry(band,db.drawing[1],db,'sloped-line');assert.equal(b.geometry.radius,77);assert.equal(b.geometry.width,55);assert.deepEqual(b.splits,band.splits);assert.equal(b.drawingReference.nominalTorque,80);assert.equal(b.drawingReference.arrangement,'sloped-line');assert.equal(b.geometry.bandE,200000);
// CF03: explicit OD selection only; mismatch warns, calculation is not blocked.
b=applyScheduleGeometry(b,db.schedule[2],db);assert.equal(b.geometry.radius,70);assert.equal(auditCaseSource({bands:[b],sourceLibrary:db}).bands[0].warnings.length,1);assert.match(auditCaseSource({bands:[b],sourceLibrary:db}).bands[0].warnings[0],/designation/);
// CF04: original invalid cells remain invalid and absent numerical source fields cannot produce zero capacity.
assert.equal(d.structural[0].status,'INVALID_SOURCE');assert.equal(d.errors[0].value,'#REF!');bad=structuredClone(raw);bad.historical[0].groupArea=0;assert.equal(sourceDiagnostics(parseSource(JSON.stringify(bad))).hist[0].status,'INVALID_SOURCE');
// CF05: group versus individual torque formula, source metadata and actual torque independent.
assert.equal(d.hist[0].force,6840);assert.equal(d.hist[0].torque,13.68);assert.equal(d.hist[0].equalShareTorque,3.42);assert.equal(b.splits[0][0].torque,9);
// GF01: serialization, provenance and stale-record mismatch retain actual inputs.
const roundtrip=JSON.parse(JSON.stringify({bands:[b],sourceLibrary:db}));assert.deepEqual(auditCaseSource(roundtrip),auditCaseSource({bands:[b],sourceLibrary:db}));let replaced=structuredClone(db);replaced.sources[0].sha256='b'.repeat(64);assert.match(auditCaseSource({bands:[b],sourceLibrary:replaced}).bands[0].warnings.join(' '),/absent or changed/);
// GF02: duplicate source ID cannot be conflated; repeated nominal designation can.
bad=structuredClone(raw);bad.drawing[1].id='d1';assert.throws(()=>parseSource(JSON.stringify(bad)),/IDs must be distinct/);
const input={bands:[{...b,geometry:{...b.geometry,pipeThickness:4,pipeE:200000,pipeNu:.3,lugCompliance:0},installation:{mode:'force',gap:0,serviceGapChange:0,tolerance:1e-6},splits:[[{k:1e5,area:50,force:1000,loss:0}],[{k:1e5,area:50,force:1000,loss:0}]]}],loads:{Fx:0,Fy:0,Fz:0,Mx:0,My:0,Mz:0},offset:[0,0,0],sourceLibrary:db};
assert.ok(calculate(input).bands[0].normal>0);assert.ok(calculate(input).sourceAuthority.bands[0].warnings.some(w=>w.includes('designation')));
// Private actual-file replay is opt-in, not a mock or embedded engineering table.
if(process.env.CL_A1_B1_SOURCE){const real=parseSource(readFileSync(process.env.CL_A1_B1_SOURCE,'utf8')),r=sourceDiagnostics(real);assert.equal(r.counts.drawing,20);assert.equal(r.counts.schedule,52);assert.equal(r.counts.historical,18);assert.equal(r.counts.torqueComparisons,108);assert.equal(r.counts.torqueComparisonMatches,108);assert.equal(r.counts.invalidStructuralRows,16);assert.equal(r.counts.sourceErrorCells,232);assert.equal(r.counts.legacyReconstructed,9);assert.equal(r.counts.legacyChecks,126);assert.equal(r.counts.legacyMatches,126);assert.equal(r.counts.nominalConflicts,2);assert.equal(r.counts.metallicOdDifferences,9);assert.equal(r.counts.criterionExceedances,6);console.log('Original source replay',r.counts);}
console.log('5 critical and 2 general source authority falsifiers passed');
