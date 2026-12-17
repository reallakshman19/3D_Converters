import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {installationCases} from '../converters/engineering-calculations/fea-benchmarks/cl-installation-cases.mjs';
import {normalResult} from '../converters/engineering-calculations/fea-benchmarks/installation-result.mjs';
import {slipResult} from '../converters/engineering-calculations/fea-benchmarks/slip-result.mjs';
import {pressureComparable,rotationComparable,assessReference,readReference,referenceTemplate} from '../converters/engineering-calculations/fea-benchmarks/empirical-comparison.mjs';
import {solveContact} from '../converters/engineering-calculations/supports/cl-a1/contact-continuum.mjs';
import {solveFriction} from '../converters/engineering-calculations/supports/cl-a1/friction-continuum.mjs';

const input=installationCases().find(c=>c.id==='CL-NORMAL-SYMMETRIC').input;
const raw=solveContact(input);
const normal={kind:'cl-normal',input,data:normalResult(raw)};
const pressure=pressureComparable(normal);
function reference(a,patch={}){
  return readReference({...referenceTemplate(a),evidenceClass:'empirical',source:'Contract test only',
    locator:'Not physical evidence',role:'response',value:a.value,confirmedBasis:true,...patch});
}
function solveRotation(history,mu=.3){
  const i={...input,history,mu,kt:100,capTolerance:1e-6};
  const data=slipResult(solveFriction(i),'cl-rotation');
  const actual={normal:data.values.installed,left:data.diagnostics.installationSprings[0].force,right:data.diagnostics.installationSprings[1].force};
  return {kind:'cl-rotation',input:i,case:{installation:{input}},data,verification:{matched:true,actual}};
}
const run=solveRotation([0,.0002,.001]);
const slip=rotationComparable(run);

test('current actual seating result: no substitution of peak or active area',()=>{
  assert.equal(pressure.details.areaMm2,Math.PI*(2*input.pipeRo)*input.width);
  const numerator=raw.contact.reduce((s,p)=>s+p.area*p.pressure,0);
  assert.ok(Math.abs(pressure.value-numerator/pressure.details.areaMm2)<1e-12);
  assert.notEqual(pressure.value,Math.max(...raw.contact.map(p=>p.pressure)));
  assert.equal(assessReference(pressure,reference(pressure,{quantity:'peak-contact-pressure'})).status,'unmatched');
  assert.equal(assessReference(pressure,reference(pressure,{caseBasis:{...pressure.basis,areaConvention:'active-area'}})).status,'unmatched');
});
test('actual workbench signed first-slip point and preceding sample',()=>{
  assert.ok(slip);
  assert.deepEqual(slip.details,{nonSlidingRad:.0002,slidingRad:.001});
  const sample=run.data.history.find(s=>s.sliding>0);
  assert.equal(slip.value,sample.torque/1000);
  assert.equal(assessReference(slip,reference(slip)).delta,0);
  const bits=rotationComparable(solveRotation([0,-.0002,-.001]));
  assert.ok(bits && Math.sign(bits.value)!==Math.sign(slip.value));
  assert.equal(assessReference(bits,reference(slip)).status,'unmatched');
});
test('reject installation changes, wrong load path, wrong onset and indirect unit conversions',()=>{
  for(const [field,value] of [['closeLeft',.9],['leftBoltN',123],['loading','combined'],['onsetCriterion','global-slip']]){
    const r=assessReference(slip,reference(slip,{caseBasis:{...slip.basis,[field]:value}}));
    assert.deepEqual(r.differences,[field]);assert.ok(!Object.hasOwn(r,'percent'));
  }
  assert.equal(assessReference(slip,reference(slip,{unit:'N·mm'})).status,'unmatched');
});
test('unavailable for stale, diagnostic, friction off, partial or reversal histories',()=>{
  assert.equal(assessReference(null,reference(pressure)).status,'unavailable');
  assert.equal(pressureComparable({...normal,data:{...normal.data,warning:'Unresolved'}}),null);
  assert.equal(rotationComparable({...run,kind:'cl-combined'}),null);
  assert.equal(rotationComparable({...run,verification:{matched:false}}),null);
  assert.equal(rotationComparable({...run,data:{...run.data,warning:'Incomplete'}}),null);
  assert.equal(rotationComparable(solveRotation([0,.0002,.001],0)),null);
  assert.equal(rotationComparable(solveRotation([0,.001,-.001])),null);
});
test('reference role and evidence classification are not interchangeable',()=>{
  for(const role of ['target','imposed'])assert.equal(assessReference(pressure,reference(pressure,{role})).status,'context');
  for(const evidenceClass of ['conditional','replay'])assert.equal(assessReference(pressure,reference(pressure,{evidenceClass})).status,'context');
  assert.equal(assessReference(pressure,reference(pressure,{confirmedBasis:false})).status,'unmatched');
  assert.throws(()=>readReference(referenceTemplate(pressure)),/valid reference record/);
});
test('relative band, absolute tolerance at zero and uncertainty remain separate',()=>{
  const within=assessReference(pressure,reference(pressure,{value:pressure.value/1.09,uncertaintyAbs:0}));
  assert.ok(Math.abs(within.percent-9)<1e-10);assert.equal(within.within,true);
  const outside=assessReference(pressure,reference(pressure,{value:pressure.value/1.11,uncertaintyAbs:100}));
  assert.equal(outside.within,false);
  const zero=assessReference(pressure,reference(pressure,{value:0}));
  assert.equal(zero.percent,null);assert.equal(zero.within,null);
  assert.equal(assessReference(pressure,reference(pressure,{value:0,absoluteTolerance:0})).within,false);
});
test('root and Pages receive the same comparison code',async()=>{
  for(const name of ['empirical-comparison.mjs','empirical-comparison-view.mjs','clamp-analysis-tab.mjs','rotation-analysis-tab.mjs']){
    const path='converters/engineering-calculations/fea-benchmarks/'+name;
    assert.deepEqual(await readFile(new URL('../'+path,import.meta.url)),await readFile(new URL('../docs/'+path,import.meta.url)));
  }
});
