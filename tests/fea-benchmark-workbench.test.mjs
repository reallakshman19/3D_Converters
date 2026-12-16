import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {builtInCases} from '../converters/engineering-calculations/fea-benchmarks/catalog.mjs';
import {compareRows,checkInputs} from '../converters/engineering-calculations/fea-benchmarks/comparison.mjs';
import {solveAnnulus as pressure} from '../converters/engineering-calculations/supports/cl-a1/continuum-fea.mjs';
import {solveSplit} from '../converters/engineering-calculations/supports/cl-a1/split-continuum.mjs';
import {solveContact} from '../converters/engineering-calculations/supports/cl-a1/contact-continuum.mjs';
import {splitResult,normalResult} from '../converters/engineering-calculations/fea-benchmarks/installation-result.mjs';
const require=createRequire(import.meta.url);
const {solveAnnulus:platen}=require('../converters/engineering-calculations/supports/pu-a1-external/annulus-elasticity.js');
const asset=(path)=>readFile(new URL('../'+path,import.meta.url));
const base='converters/engineering-calculations/';
const support=base+'supports/pu-a1-external/';
const fixtures=builtInCases();
test('seven unique case selections, independent copies and blank-input rejection',()=>{
  assert.equal(fixtures.length,13);assert.equal(new Set(fixtures.map(x=>x.id)).size,13);
  const third=builtInCases()[2];third.input.ri=0;
  assert.notEqual(builtInCases()[2].input.ri,0);
  assert.throws(()=>checkInputs(third.solver,{...third.input,ri:null}),/finite/);
  assert.throws(()=>checkInputs(third.solver,{...fixtures[2].input,nt:1000}),/mesh counts/);
});
test('CL-A1 annulus: independent Lamé oracle, signed displacement at both radii',()=>{
  const c=fixtures[0].input,{ri,ro,E,nu,pi,po}=c;
  const A=(pi*ri**2-po*ro**2)/(ro**2-ri**2),B=(pi-po)*ri**2*ro**2/(ro**2-ri**2);
  const reference=r=>((1-nu)*A*r+(1+nu)*B/r)/E;
  const r=pressure(c);
  for(const [radial,actual] of [[ri,r.innerDisplacement],[ro,r.outerDisplacement]]){
    assert.ok(actual<0);assert.ok(Math.abs(actual/reference(radial)-1)<0.001);
  }
});
test('PU-A1 six real rows: source reading, history and research replay',async()=>{
  const source=JSON.parse(await asset(support+'cast-steel-domain-inputs.json'));
  const receipt=JSON.parse(await asset(support+'annulus-research-receipt.json'));
  let near=0;
  for(const fixture of fixtures.filter(x=>x.solver==='pu-platen')){
    const raw=source.fixtures.find(r=>fixture.id.startsWith('CAST-'+r.id+'-'));
    const [force,oc,oe,ic,ie]=raw.rows.find(row=>fixture.id.endsWith('-'+row[0]));
    assert.equal(fixture.input.P,(force-source.baselineLoad_lbf)*4.4482216152605);
    assert.equal(fixture.references[0].value,(oc+oe)*25.4);
    assert.equal(fixture.references[1].value,(ic+ie)*25.4);
    const replay=platen(fixture.input);
    const q=receipt.results.flatMap(r=>r.comparisons).find(r=>r.id===fixture.id);
    assert.ok(Math.abs(q.trialPlaneStressOuter_mm-replay.outer.spread_mm)<1e-8);
    assert.ok(Math.abs(q.trialPlaneStressInner_mm-replay.inner.spread_mm)<1e-8);
    near+=compareRows(fixture,{outer:replay.outer.spread_mm,inner:replay.inner.spread_mm}).filter(r=>r.withinTarget).length;
    assert.equal(fixture.evidence,'Conditional physical comparison');
  }
  assert.equal(near,3);
  assert.doesNotMatch(fixtures.find(x=>x.id==='CAST-B-25000').scope,/follows unloading/);
  assert.match(fixtures.find(x=>x.id==='CAST-B-75000').scope,/follows unloading/);
});
test('zero reference has absolute delta, no percentage or accuracy score',()=>{
  const fixture={...fixtures[1],references:[{key:'outer',value:0}]};
  const [row]=compareRows(fixture,{outer:.2});
  assert.equal(row.delta,.2);assert.equal(row.percent,null);assert.equal(row.withinTarget,null);
  const boundary=compareRows({...fixture,references:[{key:'outer',value:1}]},{outer:1.1});
  assert.equal(boundary[0].withinTarget,true);
});
test('root and Pages mirror files match, including the classic worker dependency',async()=>{
  const dir=base+'fea-benchmarks/';
  const files=['core/engineering-tabs-extension.js',support+'annulus-elasticity.js',...['catalog.mjs','comparison.mjs','cl-installation-cases.mjs','installation-result.mjs','installation-figure.mjs','installation-worker.mjs','model-diagram.mjs','platen-worker.js','pressure-worker.mjs','runner.mjs','tab.css','tab.mjs'].map(x=>dir+x)];
  for(const p of files)assert.deepEqual(await asset(p),await asset('docs/'+p),p);
  assert.match(String(await asset(files[0])),/id: 'fea-benchmarks'/);
});

test('split: independent pressure force and cut-face moment predict signed guides',()=>{
  for(const fixture of fixtures.filter(x=>x.module==='split')){
    const c=fixture.input,result=solveSplit(c), top=result.halves[0];
    const halfPressure=2*c.width*(c.pi*c.ri-c.po*c.ro);
    const forceExpected=c.fLeft+c.fRight-halfPressure;
    const momentExpected=(c.fRight-c.fLeft)*(c.ri+c.ro)/2;
    assert.ok(Math.abs(top.reaction[1]-forceExpected)<1e-3);
    assert.ok(Math.abs(top.reaction[2]-momentExpected)<.1);
    const exposed=splitResult(result).values;
    assert.ok(Math.abs(exposed.left-c.fLeft)<1e-8);
    assert.ok(Math.abs(exposed.right-c.fRight)<1e-8);
    for(const h of result.halves){
      for(let k=0;k<3;k++)assert.ok(Math.abs(h.applied[k]+h.reaction[k])<.1);
      assert.ok(Math.abs(2*h.energy-h.work)<1e-5);
    }
  }
});
test('normal contact: independent gap law, closure order and indeterminate open limit',()=>{
  for(const f of fixtures.filter(x=>x.module==='normal')){
    const c=f.input,r=solveContact(c),n=normalResult(r);
    assert.ok(r.converged&&r.residual<1e-8);
    for(const p of r.contact){
      assert.ok(p.force>=0);
      assert.ok(Math.abs(p.force-Math.max(0,-p.gap)*p.area*c.kn)<1e-7);
      assert.ok(Math.abs(p.pressure*p.area-p.force)<1e-9);
    }
    assert.ok(Math.hypot(...r.balance)<.01);
    assert.ok(r.regionBalance.every(r=>Math.hypot(...r.values)<.05));
    if(f.id.endsWith('OPEN')){
      assert.equal(n.values.normal,0);
      assert.equal(n.values.left+n.values.right,0);
      assert.match(n.warning,/indeterminate/);
      assert.equal(n.mesh,null);
    }else if(f.id.endsWith('UNEQUAL')){
      assert.ok(n.values.left>n.values.right);
    }else assert.ok(Math.abs(n.values.leftRight)<1e-5);
    if(f.id.endsWith('SEGMENT'))assert.equal(n.diagnostics.integration,'segment');
  }
});
test('diagnostic values with no reference are not compared with zero',()=>{
  const f=fixtures.find(x=>x.id==='CL-NORMAL-SYMMETRIC');
  const [row]=compareRows(f,{normal:5});
  assert.equal(row.value,null);assert.equal(row.delta,null);assert.equal(row.percent,null);
});
