import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseSource,applyScheduleGeometry} from '../converters/engineering-calculations/supports/cl-a1/source-data.mjs';
import {bands as fixtureBands,settings,leg} from './cl-a1-b3-fixtures.mjs';
import {calculate} from '../converters/engineering-calculations/supports/cl-a1/mechanics.mjs';
const z={Fx:0,Fy:0,Fz:0,Mx:0,My:0,Mz:0},g={radius:50,width:40,bandThickness:8,bandE:200000,pipeThickness:5,pipeE:200000,pipeNu:.3,lugCompliance:0},bolt={k:100000,area:100,loss:0,delta:.1},band={geometry:g,installation:{mode:'closure',gap:0,serviceGapChange:0,tolerance:1e-5},splits:[[bolt],[bolt]],mu:.3};
const c={bands:[band],loads:z,offset:[0,0,0],source:{},section:{},welds:[]};
assert.equal(calculate(c).empiricalComparison,null);
const bad={...c,bands:[{...band,empiricalReferenceId:'not present'}]};const r0=calculate(c),r1=calculate(bad);assert.deepEqual(r0.bands,r1.bands);assert.equal(r1.empiricalComparison[0].reference,null);assert.ok(r1.empiricalComparison[0].computed.normal>0);
const file=process.env.CL_A1_B1_SOURCE;
if(!file){console.log('Private historical file not provided; actual-source comparisons NOT_RUN. Missing-source and no-selection checks passed.');process.exit(0);}
const db=parseSource(readFileSync(file,'utf8')),receipts=[];
for(const h of db.historical){
 const od=db.schedule.find(x=>x.id===h.lookupScheduleId);assert.ok(od);const b=applyScheduleGeometry({...band,geometry:{...g,width:h.width,pipeThickness:Math.min(g.pipeThickness,h.od/8)},mu:h.mu,empiricalReferenceId:h.id},od,db);
 const input={...c,bands:[b],sourceLibrary:db},v=calculate(input),q=v.empiricalComparison[0],a=q.reference;
 const near=(x,y)=>assert.ok(Math.abs(x-y)<=1e-8*Math.max(1,Math.abs(y)),`${x} != ${y}`);
 near(a.axialMin,Math.PI*h.od*h.width*h.pmin*h.mu);near(a.axialMax,Math.PI*h.od*h.width*h.pmax*h.mu);near(a.axialMin,h.frictionMin);near(a.axialMax,h.frictionMax);near(a.torsionMax,h.frictionMax*h.od/2);assert.ok(Object.values(q.matches).every(Boolean));near(q.computed.fixedStateAxialBound,v.bands[0].normal*h.mu);near(q.comparisons.normalToMin,v.bands[0].normal/(Math.PI*h.od*h.width*h.pmin));
 assert.deepEqual(v,calculate(JSON.parse(JSON.stringify(input))));const plain=calculate({...input,bands:[{...b,empiricalReferenceId:null}]});assert.deepEqual(v.bands,plain.bands);
 for(const change of [{geometry:{...b.geometry,radius:b.geometry.radius+1}},{geometry:{...b.geometry,width:b.geometry.width+1}},{mu:h.mu+.01},{odReference:{...b.odReference,recordSnapshot:'stale'}}]){const result=calculate({...input,bands:[{...b,...change}]}).empiricalComparison[0];assert.equal(result.comparisons,null,'B5_ORACLE_MATCH');assert.ok(result.reference&&result.computed);}
 const broken=structuredClone(input);broken.bands[0].splits[0][0].k=null;const unknown=calculate(broken).empiricalComparison[0];assert.equal(unknown.computed,null,'B5_ORACLE_UNKNOWN');assert.equal(unknown.comparisons,null);
 const invalid=structuredClone(input);invalid.sourceLibrary.historical.find(x=>x.id===h.id).pmin=h.pmax+1;assert.equal(calculate(invalid).empiricalComparison[0].comparisons,null);
 receipts.push({historicalFormulaChecks:5,noninterference:true,mismatches:4,unknown:true,invalid:true,roundtrip:true});
}
const bs=fixtureBands(6),partial=calculate({...c,bands:bs.map(b=>({...b,empiricalReferenceId:db.historical[0].id})),sourceLibrary:db,serviceModel:'coupled',coupled:{...settings,loadPath:[leg({Fx:15000}),leg({Fx:50000},1)]}});
assert.equal(partial.coupled.status,'partial');for(const q of partial.empiricalComparison){const station=partial.coupled.stations.find(s=>s.inputIndex===q.inputIndex);assert.equal(q.computed.achievedAxial,station.force[0],'B5_ORACLE_ACHIEVED');assert.match(q.warnings.join(' '),/last committed/);assert.equal(q.comparisons,null);}
assert.equal(receipts.length,18);console.log(JSON.stringify({actualSourceRows:receipts.length,formulaComparisons:90,mismatchTests:72,unknownInvalid:36,actualPartialStations:2,noninterference:18,roundtrip:18}));
