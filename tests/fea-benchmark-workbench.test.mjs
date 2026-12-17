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
import {solveFriction} from '../converters/engineering-calculations/supports/cl-a1/friction-continuum.mjs';
import {solveVector} from '../converters/engineering-calculations/supports/cl-a1/vector-friction.mjs';
import {slipResult} from '../converters/engineering-calculations/fea-benchmarks/slip-result.mjs';
import {solveLocal} from '../converters/engineering-calculations/supports/cl-a1/local-continuum.mjs';
import {solveJoint} from '../converters/engineering-calculations/supports/cl-a1/joint-continuum.mjs';
import {structureResult} from '../converters/engineering-calculations/fea-benchmarks/structure-result.mjs';
import {newRingCase,parseRingCase,ringRequest,ringIssues,copyRingBenchmark,ringFieldSource} from '../converters/engineering-calculations/fea-benchmarks/ring-case.mjs';
import {bundledOd,readDesign,pullRingDesign,applyOd,applyRingPull} from '../converters/engineering-calculations/fea-benchmarks/ring-sources.mjs';
import {pressureResult} from '../converters/engineering-calculations/fea-benchmarks/ring-pressure-result.mjs';
const require=createRequire(import.meta.url);
const {solveAnnulus:platen}=require('../converters/engineering-calculations/supports/pu-a1-external/annulus-elasticity.js');
const asset=(path)=>readFile(new URL('../'+path,import.meta.url));
const base='converters/engineering-calculations/';
const support=base+'supports/pu-a1-external/';
const fixtures=builtInCases();
test('seven unique case selections, independent copies and blank-input rejection',()=>{
  assert.equal(fixtures.length,35);assert.equal(new Set(fixtures.map(x=>x.id)).size,35);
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
  const profile=pressureResult(r,c).radialProfile;
  for(const {radius,hoop,radial} of profile){
    assert.ok(Math.abs(hoop/(A+B/radius**2)-1)<.001);
    assert.ok(Math.abs(radial/(A-B/radius**2)-1)<.05);
  }
});
test('PU-A1 six real rows: source reading, history and research replay',async()=>{
  const source=JSON.parse(await asset(support+'cast-steel-domain-inputs.json'));
  const receipt=JSON.parse(await asset(support+'annulus-research-receipt.json'));
  // Independent transcription of the published averages, pp. 71–72:
  // (outer compression + extension, inner compression + extension), in inches.
  const printed={
    'CAST-A-10000':[.0045,.0034], 'CAST-A-20000':[.0073,.0070], 'CAST-A-30000':[.0122,.0112],
    'CAST-B-25000':[.0073,.0041], 'CAST-B-50000':[.0143,.0089], 'CAST-B-75000':[.0205,.0131],
  };
  let near=0;
  for(const fixture of fixtures.filter(x=>x.solver==='pu-platen')){
    const raw=source.fixtures.find(r=>fixture.id.startsWith('CAST-'+r.id+'-'));
    const [force,oc,oe,ic,ie]=raw.rows.find(row=>fixture.id.endsWith('-'+row[0]));
    assert.equal(fixture.input.P,(force-source.baselineLoad_lbf)*4.4482216152605);
    assert.equal(fixture.references[0].value,(oc+oe)*25.4);
    assert.equal(fixture.references[1].value,(ic+ie)*25.4);
    fixture.references.forEach(({value},i)=>assert.ok(Math.abs(value-25.4*printed[fixture.id][i])<1e-12));
    assert.ok(fixture.source.endsWith('#page='+(raw.id==='A'?105:106)));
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
  const files=['core/engineering-tabs-extension.js',support+'annulus-elasticity.js',...['catalog.mjs','comparison.mjs','cl-installation-cases.mjs','cl-slip-cases.mjs','slip-worker.mjs','slip-result.mjs','slip-figure.mjs','cl-structure-cases.mjs','structure-worker.mjs','structure-figure.mjs','structure-result.mjs','installation-result.mjs','installation-figure.mjs','installation-worker.mjs','model-diagram.mjs','platen-worker.js','pressure-worker.mjs','runner.mjs','tab.css','tab.mjs'].map(x=>dir+x)];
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

test('signed slip paths re-solve the exact catalog closure and obey one Coulomb cap',()=>{
  const by={};
  for(const f of fixtures.filter(x=>x.installationCase)){
    const installation=fixtures.find(x=>x.id===f.installationCase);
    for(const [key,v] of Object.entries(installation.input))if(key!=='integration')assert.equal(f.input[key],v,key);
    const baseline=solveContact(installation.input);
    const r=(f.solver==='cl-combined'?solveVector:solveFriction)(f.input);
    const adapted=slipResult(r,f.solver);
    by[f.id]=adapted;
    assert.deepEqual(r.base.bolts.map(b=>b.force),baseline.bolts.map(b=>b.force));
    assert.deepEqual(r.base.contact.map(p=>p.force),baseline.contact.map(p=>p.force));
    const completed=r.steps.filter(s=>s.accepted);
    if(f.id.endsWith('-OPEN')){
      assert.equal(completed.length,0);assert.ok(adapted.warning);
      assert.equal(adapted.values.peakTorque,null);assert.equal(adapted.values.openTraction,null);
      continue;
    }
    if(f.id.endsWith('LOW-CLOSURE')){
      assert.equal(r.converged,false);
      assert.ok(completed.length>0 && completed.length<f.input.history.length);
      assert.equal(adapted.history.at(-1).accepted,false);
      assert.equal(adapted.history.at(-1).torque,null);
    }else assert.equal(r.converged,true,f.id);
    let previous=-1e-8;
    for(const s of completed){
      assert.ok(s.cumulativeDissipation>=previous-1e-7);
      previous=s.cumulativeDissipation;
      assert.ok(Math.abs(s.torque+s.driveMoment)<.3);
      if(f.solver==='cl-combined')assert.ok(Math.abs(s.axialDrive+s.axialClampReaction)<.05);
      for(const p of s.traction){
        const magnitude=Array.isArray(p.force)?Math.hypot(...p.force):Math.abs(p.force);
        assert.ok(magnitude<=f.input.mu*p.normal+.002);
        if(p.gap>=0||p.normal===0)assert.ok(magnitude<=1e-9,f.id);
      }
    }
    if(f.id.endsWith('PARTIAL'))assert.ok(adapted.diagnostics.openSamples>0 && adapted.values.openTraction===0);
    if(f.id.endsWith('ZERO-MU'))assert.equal(adapted.values.peakTorque+adapted.values.dissipation,0);
  }
  const rotation=by['CL-ROT-REVERSE'].history;
  assert.ok(rotation[2].torque*rotation[4].torque<0,'reversal changes torque sign');
  const combinedRotation=by['CL-COMB-ROTATION'].history;
  assert.equal(rotation.length,combinedRotation.length);
  for(let i=0;i<rotation.length;i++)assert.ok(Math.abs(rotation[i].torque-combinedRotation[i].torque)<.001);
  assert.ok(by['CL-COMB-AXIAL'].values.peakTorque<.01);
  assert.ok(by['CL-COMB-MIXED'].values.peakAxial>0&&by['CL-COMB-MIXED'].values.peakTorque>0);
});

test('local and joint cases close signed balances and independent deflections',()=>{
  let displacements=0;
  const cases=fixtures.filter(f=>f.module==='local'||f.module==='joint');
  assert.equal(cases.length,10);
  for(const f of cases){
    const c=f.input,local=f.module==='local',r=(local?solveLocal:solveJoint)(c);
    const a=structureResult(r,f.solver,c);
    assert.equal(a.shape.elements.length,a.shape.stress.length);
    assert.equal(a.shape.nodes.length*2,a.shape.u.length);
    assert.ok(a.shape.stress.every(Number.isFinite));
    const radialPressure=c.model==='hole'?c.bearingPressure*c.holeRadius*c.width:0;
    const angle=(c.bearingAngle??0)*Math.PI/180;
    // Integrate the full positive-pressure half arc independently of face loads and the catalog.
    let bx=0,by=0;const n=8192,da=Math.PI/n;
    for(let i=0;i<n&&radialPressure;i++){
      const offset=-Math.PI/2+(i+.5)*da;
      const p=radialPressure*Math.cos(offset)*da;
      bx+=p*Math.cos(angle+offset);by+=p*Math.sin(angle+offset);
    }
    const x=c.length+(c.model==='fillet'?c.baseThickness:0);
    const mz=c.M+x*c.Fy+(c.holeX??0)*by-(c.holeY??0)*bx;
    assert.ok(Math.abs(a.values.rx+c.Fx+bx)<.001,f.id);
    assert.ok(Math.abs(a.values.ry+c.Fy+by)<.001,f.id);
    assert.ok(Math.abs(a.values.mz+mz)<.01,f.id);
    assert.ok(Math.abs(2*r.energy-r.work)<1e-5*Math.max(1,Math.abs(r.work)),f.id);
    for(const row of compareRows(f,a.values)){
      if(['ux','uy'].includes(row.key)&&row.value!==0&&row.value!==null){
        displacements++;assert.ok(Math.abs(row.percent)<5,f.id+': '+row.percent);
      }
    }
    if(c.model==='gusset'){
      // Independent midpoint unit-load work; catalog uses Simpson integration.
      let u=0,dx=c.length/n;
      for(let i=0;i<n;i++){
        const xx=(i+.5)*dx,h=c.depth+(c.tipDepth-c.depth)*xx/c.length,l=c.length-xx;
        u+=(c.Fy*l+c.M)*l*dx/(c.E*c.width*h**3/12);
      }
      assert.ok(Math.abs(a.values.uy-u)<.05*Math.abs(u));
    }
  }
  assert.equal(displacements,8);
});
test('local applicability falsifiers: bad geometry, no physical peak-stress oracle',()=>{
  const hole=fixtures.find(x=>x.id==='CL-JOINT-2');
  const strip=fixtures.find(x=>x.id==='CL-LOCAL-1');
  assert.throws(()=>solveJoint({...hole.input,holeRadius:100}));
  assert.throws(()=>solveLocal({...strip.input,depth:0}));
  const p=compareRows(hole,{peak:12}).find(r=>r.key==='peak');
  assert.equal(p.value,null);assert.equal(p.delta,null);assert.equal(p.withinTarget,null);
});

test('analysis setup separates required fields, explicit zero and catalog custody',()=>{
  const blank=newRingCase();
  assert.ok(ringIssues(blank).od && ringIssues(blank).mesh);
  assert.throws(()=>ringRequest(blank));
  const [catalog]=bundledOd();
  const input=applyOd(blank,catalog);
  assert.equal(input.input.od,114.3);
  assert.equal(input.input.wall,null);
  assert.equal(input.input.E,null);
  assert.match(ringFieldSource(input,'od'),/catalog/);
  input.input.od=120;
  assert.match(ringFieldSource(input,'od'),/override/);
  Object.assign(input.input,{loadType:'pressure',wall:6,E:210000,nu:.3,pi:0,po:3,mode:'stress',mesh:'standard'});
  const reopened=parseRingCase(JSON.parse(JSON.stringify(input)));
  const req=ringRequest(reopened);
  assert.deepEqual(req.input,{ri:54,ro:60,E:210000,nu:.3,nt:96,nr:12,pi:0,po:3,mode:'stress'});
  const r=pressure(req.input), out=pressureResult(r,req.input);
  assert.equal(out.radialProfile.length,12);
  assert.equal(out.shape.elements.length,96*12);
  assert.ok(out.values.inner<0 && out.values.outer<0);
  reopened.input.pi=null;assert.throws(()=>ringRequest(reopened),/Not applied/);
});
test('design pull transfers explicit measurements without using a service pressure or torque',()=>{
  const raw={schema:'CL-A1.R02',bands:[{geometry:{radius:60,pipeThickness:6,pipeE:190000,pipeNu:.29},empirical:{pmax:9},installation:{torque:70}}]};
  const f=pullRingDesign(readDesign(raw),0);
  assert.deepEqual(f.fields,{od:120,wall:6,E:190000,nu:.29});
  const c=applyRingPull(newRingCase(),f);
  assert.equal(c.input.pi,null);assert.equal(c.input.po,null);
  c.input.wall=7; assert.match(ringFieldSource(c,'wall'),/override/);
  const d=applyRingPull(c,{fields:{od:130},band:2});
  assert.equal(d.input.wall,null,'wall from a different diameter cannot silently carry over');
  assert.equal(d.input.E,null,'unavailable previous imported material cannot silently carry over');
});
test('benchmark copy produces a normal editable case with no verdict or saved result',()=>{
  for(const f of [fixtures[0],fixtures[1]]){
    const d=copyRingBenchmark(f), r=ringRequest(d);
    assert.equal(d.origin.benchmark,f.id);
    assert.equal(r.kind,f.solver);
    assert.ok(Math.abs(r.input.ri-f.input.ri)<1e-12);
    assert.equal(parseRingCase({...d,result:{peak:1},verification:'pass'}).result,undefined);
  }
});
test('editable analysis sources, UI and worker remain in Pages parity',async()=>{
  for(const n of ['workbench.mjs','dimension-canvas.mjs','ring-setup-drawing.mjs','clamp-case.mjs','clamp-setup-drawing.mjs','clamp-analysis-tab.mjs','clamp-analysis-inputs.mjs','clamp-analysis-output.mjs','rotation-case.mjs','rotation-analysis-tab.mjs','rotation-output.mjs','operating-comparison.mjs','operating-comparison-view.mjs','local-case.mjs','local-drawing.mjs','local-analysis-tab.mjs','local-inputs.mjs','local-output.mjs','joint-case.mjs','joint-drawing.mjs','joint-view.mjs','joint-analysis-tab.mjs','evidence-coverage.mjs','evidence-view.mjs','structure-figure.mjs','structure-result.mjs','slip-figure.mjs','installation-result.mjs','ring-case.mjs','ring-sources.mjs','ring-input-view.mjs','ring-file-controls.mjs','ring-analysis-tab.mjs','ring-output-view.mjs','ring-pressure-result.mjs','pressure-worker.mjs','platen-worker.js','runner.mjs','tab.css']){
    const p='converters/engineering-calculations/fea-benchmarks/'+n;assert.deepEqual(await asset(p),await asset('docs/'+p),n);
  }
  const nav=String(await asset('core/engineering-tabs-extension.js'));
  assert.match(nav,/label: 'FEA Workbench'/);
  assert.match(nav,/renderFEAWorkbenchTab/);
});


import {newClampCase,readClampCase,clampFixture,clampRequest,radialGap,clampCatalog,clampDesign} from '../converters/engineering-calculations/fea-benchmarks/clamp-case.mjs';
import {installationCases as clampFixtures} from '../converters/engineering-calculations/fea-benchmarks/cl-installation-cases.mjs';

test('editable clamp cases use the exact prescribed inputs of all eight installation fixtures',()=>{
  for(const fixture of clampFixtures()){
    const c=readClampCase(clampFixture(fixture.module,fixture),fixture.module);
    assert.deepEqual(clampRequest(c),{kind:fixture.solver,input:fixture.input},fixture.id);
  }
  for(const module of ['split','normal'])assert.throws(()=>clampRequest(newClampCase(module)),/Required/);
});
test('radial gap, free split and closures have independent semantics',()=>{
  const c=clampFixture('normal',clampFixtures().find(f=>f.id==='CL-NORMAL-UNEQUAL'));
  assert.ok(Math.abs(radialGap(c)-.15)<1e-10);
  c.input.closeLeft=-.4;
  c.input.splitGap=1;
  assert.ok(Math.abs(radialGap(c)-.15)<1e-10);assert.equal(clampRequest(c).input.closeLeft,-.4);
  c.input.pipeRo=85;
  assert.ok(Math.abs(radialGap(c)+.7)<1e-10);
  c.input.splitGap=0;
  assert.throws(()=>clampRequest(c),/Free split clearance/);
});
test('catalog does not invent pipe wall; CL-A1 transfer keeps missing installation properties missing',()=>{
  const c=newClampCase('normal');
  c.input.pipeRi=50;
  const fromDb=clampCatalog(c,{record:'NPS 4',revision:'validated',value:114.3});
  assert.equal(fromDb.input.pipeRo,57.15);assert.equal(fromDb.input.pipeRi,undefined);
  const d={bands:[{geometry:{radius:57.15,pipeThickness:5,bandThickness:12,width:65,bandE:210000},actualFit:{clampID:116},installation:{gap:2},feaShared:{splitGap:3,closeLeft:1.1,closeRight:.8}}]};
  const applied=clampDesign(fromDb,d,0);
  const x=applied.case.input;
  assert.equal(x.ri,58);assert.equal(x.splitGap,3);assert.equal(x.closeLeft,1.1);assert.equal(x.closeRight,.8);
  assert.equal(x.kn,undefined);assert.equal(x.pipePi,undefined);assert.equal(x.kLeft,undefined);
  assert.ok(Math.abs(radialGap(applied.case)-.85)<1e-10);
  assert.ok(applied.warnings.some(s=>s.includes('disagree')));
});


import {installationSnapshot,newRotationCase,rotationRequest,readRotationCase,checkRebuiltInstallation,signedHistory,slipSummary,pairedHistory,combinedFrictionUse,COMBINED_SCHEMA} from '../converters/engineering-calculations/fea-benchmarks/rotation-case.mjs';
function rotationReceipt(integration='nodal'){
  const c=clampFixture('normal',clampFixtures().find(f=>f.id==='CL-NORMAL-SYMMETRIC'));
  c.input.integration=integration;
  const {kind,input}=clampRequest(c);
  return {schema:'fea-workbench.clamp-result/1',resolution:'calculated',kind,case:c,input,diagnostics:{converged:true,integration},values:{normal:100,left:50,right:60}};
}
test('rotation accepts only resolved, positive nodal installation receipts with identical inputs',()=>{
  const ref=rotationReceipt();
  const snapshot=installationSnapshot(ref);
  assert.deepEqual(snapshot.input,ref.input);
  assert.throws(()=>installationSnapshot(rotationReceipt('segment')),/requires nodal/);
  assert.throws(()=>installationSnapshot({...ref,resolution:'diagnostic-only'}),/resolved/);
  assert.throws(()=>installationSnapshot({...ref,values:{...ref.values,normal:0}}),/positive contact/);
  assert.throws(()=>installationSnapshot({...ref,input:{...ref.input,closeLeft:2}}),/does not match/);
  const c=newRotationCase(snapshot);
  assert.throws(()=>rotationRequest(c),/history/);
  const req=rotationRequest({...c,mu:0,kt:100,capTolerance:1e-6,history:'0, .001, -0.001\n0'});
  assert.deepEqual(req.input.history,[0,.001,-.001,0]);
  assert.equal(req.input.mu,0);
  assert.throws(()=>signedHistory('0,,0.01'),/signed numbers/);
  assert.throws(()=>readRotationCase({...c,installation:{...snapshot,input:{...snapshot.input,kn:1}}}),/does not match/);
});
test('rebuilt normal must match total and both independent bolts; failed increments do not enter the prefix',()=>{
  const values={normal:100,left:50,right:60};
  const data={values:{installed:100},diagnostics:{installationConverged:true,installationSprings:[{name:'Left',force:50},{name:'Right',force:60}]}};
  assert.equal(checkRebuiltInstallation(values,data).matched,true);
  data.diagnostics.installationSprings[0].force+=1;
  assert.equal(checkRebuiltInstallation(values,data).matched,false);
  const history=[{accepted:true,sliding:0},{accepted:true,sliding:2},{accepted:false},{accepted:true,sliding:5}];
  const result=slipSummary({history,warning:'incomplete'});
  assert.deepEqual(result.accepted,history.slice(0,2));
  assert.equal(result.firstSliding.index,1);assert.equal(result.stopped,true);
});


test('Combined Slip preserves signed, ordered pairs and does not accept rotation-only case files',()=>{
  const source=installationSnapshot(rotationReceipt());
  const c=newRotationCase(source,true);
  assert.equal(c.schema,COMBINED_SCHEMA);
  assert.throws(()=>readRotationCase(c),/Rotational Slip/);
  assert.throws(()=>readRotationCase(newRotationCase(source),true),/Combined Slip/);
  const history='0,0\n.001, .02\n-.001\t-.04';
  const req=rotationRequest({...c,mu:.3,kt:100,capTolerance:1e-6,history},true);
  assert.deepEqual(req.input.path,[[0,0],[.001,.02],[-.001,-.04]]);
  assert.equal(req.input.history,undefined);
  assert.throws(()=>pairedHistory('0,0\n.001'),/exactly two/);
  assert.throws(()=>pairedHistory('0,NaN'),/exactly two/);
  assert.throws(()=>rotationRequest({...req.case,history:'0,2'},true),/small motion/);
});
test('Combined Slip measures the resultant against one local cap, including the zero-friction case',()=>{
  assert.deepEqual(combinedFrictionUse([{traction:[{force:[3,4],cap:5}]}]),{peak:1,excess:0});
  const pair=combinedFrictionUse([{traction:[{force:[4,4],cap:5}]}]);
  assert.ok(pair.peak>1&&pair.excess>0,'two individually under-cap components exceed one shared cap');
  assert.deepEqual(combinedFrictionUse([{traction:[{force:[0,0],cap:0}]}]),{peak:null,excess:0});
});

import {normalComparison,serviceComparison,compareOperatingCases,matchingTwistCase} from '../converters/engineering-calculations/fea-benchmarks/operating-comparison.mjs';
function operatingState(){
  const normal=normalComparison(rotationReceipt());
  const build=(combined)=>{
    const history=combined?'0,0\n.001,.02\n-.001,-.02':'0,.001,-.001';
    const req=rotationRequest({...newRotationCase(normal.installation,combined),history,mu:.3,kt:100,capTolerance:1e-6},combined);
    const data={history:[0,1,2].map(i=>({accepted:true,sliding:i===1?1:0,
      rotation:[0,.001,-.001][i],torque:[0,-2500,2700][i],axialForce:combined?[0,-350,333][i]:undefined}))};
    return {...req,data,verification:{matched:true}};
  };
  const r=build(false),c=build(true);
  return {state:{normal,rotation:serviceComparison(r,false),combined:serviceComparison(c,true)},r,c};
}
test('one-joint comparison aligns signed motion in order and copies twist explicitly',()=>{
  const {state}=operatingState();
  const {rows}=compareOperatingCases(state);
  assert.deepEqual(rows[1],{twist:.001,axial:.02,rotationTorque:-2.5,combinedTorque:-2.5,axialForce:-350});
  assert.equal(rows[2].combinedTorque,2.7);
  assert.equal(state.combined.torque,2.7);
  assert.equal(state.combined.axial,350);
  assert.equal(matchingTwistCase(state.combined).history,'0\n0.001\n-0.001');
  assert.deepEqual(matchingTwistCase(state.combined).installation,state.normal.installation);
});
test('one-joint comparison rejects unrelated installation, friction, history, mismatch and partial results',()=>{
  const {state,c,r}=operatingState();
  const withCombined=combined=>compareOperatingCases({...state,combined});
  for(const changes of [{input:{...r.case.installation.input,closeLeft:2}},
    {reference:{...r.case.installation.reference,right:1}}]){
    assert.match(withCombined({...state.combined,installation:{...c.case.installation,...changes}}).reason,/Different installations/);
  }
  for(const [key,value] of [['mu',.2],['kt',1],['capTolerance',1e-5]]){
    assert.match(withCombined({...state.combined,settings:{...state.combined.settings,[key]:value}}).reason,/Different friction/);
  }
  assert.match(withCombined({...state.combined,motion:[c.input.path[0],c.input.path[2],c.input.path[1]]}).reason,/Different twist/);
  const partial=serviceComparison({...c,data:{history:[c.data.history[0],{...c.data.history[1],accepted:false},c.data.history[2]]}},true);
  assert.equal(partial.accepted,1);assert.equal(partial.torque,0);assert.equal(partial.firstSliding,null);
  assert.match(withCombined(partial).reason,/completion/);
  assert.equal(matchingTwistCase(partial),null);
  assert.match(withCombined(serviceComparison({...c,verification:{matched:false}},true)).reason,/completion/);
  assert.match(compareOperatingCases({...state,normal:normalComparison(rotationReceipt('segment'))}).reason,/completion/);
  assert.match(compareOperatingCases({...state,rotation:{status:'unavailable'}}).reason,/completion/);
});
test('production solver control: with zero axial motion both service modes agree at each twist',()=>{
  const {input}=rotationReceipt();
  const params={...input,mu:.3,kt:100,capTolerance:1e-6};
  const history=[0,.0002,.0006,0,-.0005,0];
  const a=solveFriction({...params,history});
  const b=solveVector({...params,path:history.map(twist=>[twist,0])});
  assert.ok(a.converged&&b.converged);
  assert.equal(a.steps.length,history.length);assert.equal(b.steps.length,history.length);
  for(const [i,s] of a.steps.entries()){
    const t=b.steps[i];
    assert.ok(s.accepted&&t.accepted);
    assert.equal(s.sliding,t.sliding);
    assert.ok(Math.abs(t.torque-s.torque)<.1,'torque mismatch exceeds 0.0001 N·m');
    assert.ok(Math.abs(t.axialForce)<1e-6,'zero axial motion produced an axial reaction');
  }
});

import {newLocalCase,localRequest,localExample,localExamples,readLocalCase,localDesign} from '../converters/engineering-calculations/fea-benchmarks/local-case.mjs';
import {localChecks} from '../converters/engineering-calculations/fea-benchmarks/local-output.mjs';
test('local cases have no defaults; explicit zero, direction, active source and save/reopen survive',()=>{
  const blank=newLocalCase('ear');
  assert.equal(blank.input.Fy,null);
  assert.throws(()=>localRequest(blank),/required/);
  const c=localExample('CL-LOCAL-4');
  const req=localRequest(c);
  assert.equal(req.input.Fx,0);assert.equal(req.input.Fy,-1000);assert.equal(req.input.M,-20000);
  const reopened=readLocalCase(JSON.parse(JSON.stringify(c)));
  assert.deepEqual(reopened,c);
  assert.equal(reopened.sources.Fy.kind,'Example');
  assert.equal(localExamples().length,4);
  assert.throws(()=>localExample('CL-LOCAL-3'),/ear or web/);
  for(const [key,value] of [['nx',3],['ny',2.25],['depth',0],['nu',.5],['Fx',null]]){
    assert.throws(()=>localRequest({...c,input:{...c.input,[key]:value}}),/required/);
  }
  assert.throws(()=>readLocalCase({...c,input:{...c.input,region:'weld'}}),/region/);
  assert.throws(()=>localRequest({...c,input:{...c.input,width:1e300,depth:1e300}}),/range/);
});
test('CL-A1 transfer maps actual strip dimensions by region without borrowing global or other-region loads',()=>{
  const design={bands:[{geometry:{},lugs:[{lever:80,rootWidth:55,thickness:12,earE:200000,allow:120},{}]}],
    loads:{Fx:8888,Fy:9999,Mz:7777},empiricalPlate:{allow:125,plates:[{width:90,depth:14}]}};
  const ear=newLocalCase('ear');ear.input.Fy=-123;
  const a=localDesign(ear,design,{band:0,split:0,axes:'XY'}).case;
  assert.deepEqual([a.input.length,a.input.depth,a.input.width,a.input.E],[80,12,55,200000]);
  assert.equal(a.input.Fx,null);assert.equal(a.input.Fy,-123);assert.equal(a.input.M,null);assert.equal(a.input.limit,undefined);
  assert.match(a.sources.length.label,/bolt line/);
  const changed={...a,input:{...a.input,depth:13}};
  const b=localDesign(changed,design,{band:0,split:1}).case;
  assert.equal(b.input.length,null);assert.equal(b.input.E,null);assert.equal(b.input.depth,13);assert.equal(b.input.Fy,-123);
  const web=localDesign(newLocalCase('web'),design,{band:0,plate:0}).case;
  assert.deepEqual([web.input.length,web.input.depth,web.input.width,web.input.E,web.input.nu],[null,90,14,null,null]);
  assert.throws(()=>localDesign(newLocalCase('web'),design,{band:0,plate:1}),/plate/);
});
test('ear and web production solves satisfy signed equilibrium and independent beam estimates',()=>{
  for(const f of localExamples()){
    const {input}=localRequest(localExample(f.id));
    const r=solveLocal(input),{Fx,Fy,M,length:L,width:b,depth:h,E}=input;
    const I=b*h*h*h/12;
    const expected=[-Fx,-Fy,-(M+Fy*L)];
    for(let i=0;i<3;i++)assert.ok(Math.abs(r.reactions[i]-expected[i])<.02);
    const axial=Fx*L/(b*h*E),tip=(Fy*L*L*L/3+M*L*L/2)/(E*I);
    assert.ok(Math.abs(r.tipMean[0]-axial)<Math.max(.00001,Math.abs(axial)*.04));
    assert.ok(Math.abs(r.tipMean[1]-tip)<Math.max(.00001,Math.abs(tip)*.1));
    assert.ok(Math.abs(r.energy*2-r.work)<Math.abs(r.work)*1e-6);
    assert.equal(localChecks({...input,mode:'strain'}).uy,null);
  }
});
test('local strip falsifiers: reverse end wrench, double width, zero load and refine displacement',()=>{
  const c=localRequest(localExample('CL-LOCAL-5')).input;
  const a=solveLocal(c),r=solveLocal({...c,Fx:-c.Fx,Fy:-c.Fy,M:-c.M});
  const w=solveLocal({...c,width:c.width*2}),z=solveLocal({...c,Fx:0,Fy:0,M:0});
  const coarse=solveLocal({...c,nx:40,ny:8});
  for(let i=0;i<2;i++){
    assert.ok(Math.abs(a.tipMean[i]+r.tipMean[i])<1e-9);
    assert.ok(Math.abs(a.tipMean[i]-2*w.tipMean[i])<1e-9);
    assert.equal(z.tipMean[i],0);
    assert.ok(Math.abs(a.tipMean[i]-coarse.tipMean[i])<Math.abs(a.tipMean[i])*.035);
  }
  assert.ok(Math.abs(a.peakVM-r.peakVM)<1e-6);
  assert.ok(Math.abs(a.peakVM-2*w.peakVM)<1e-6);
  assert.equal(z.peakVM,0);
});

import {jointDesign,jointExample,jointExamples,jointReference,jointRequest,newJointCase,readJointCase} from '../converters/engineering-calculations/fea-benchmarks/joint-case.mjs';
test('joint modes preserve only active inputs and do not apply pressure to an elastic pin',()=>{
  assert.throws(()=>jointRequest(newJointCase('hole')),/Choose geometry/);
  const hole=jointExample('CL-JOINT-2');
  assert.deepEqual(readJointCase(JSON.parse(JSON.stringify(hole))),hole);
  assert.throws(()=>jointRequest({...hole,input:{...hole.input,holeX:1}}),/fully within/);
  assert.equal(jointExamples().length,4);
  const pin=jointPin(.15,64);
  assert.equal(pin.bearingPressure,0);assert.equal(pin.pinControl,'travel');
  assert.equal(jointReference(pin),null);
  const gusset=jointRequest(jointExample('CL-JOINT-3')).input;
  assert.equal(gusset.bearingIntegration,undefined);assert.equal(gusset.holeRadius,undefined);
});
function jointPin(pinTravel,pinMaxUpdates){
  const c=jointExample('CL-JOINT-1');
  return jointRequest({...c,input:{...c.input,mesh:4,bearingIntegration:'elastic-pin',
    clearance:.05,pinTravel,pinCoreFraction:.3,pinE:210000,pinNu:.3,pinMesh:3,pinMaxUpdates,
    pinGapTol:1e-7,pinWorkTol:1e-4}}).input;
}
test('eccentric circular bearing matches an independent integrated wrench; gusset tip response follows the load sign',()=>{
  const c=jointRequest(jointExample('CL-JOINT-2')).input;
  const f=Math.PI*20*5*12/2,fx=f*Math.sqrt(3)/2,fy=f/2;
  const expected=[-fx,-fy,-(35*fy-3*fx)];
  const a=solveJoint(c);
  for(const [i,actual] of a.reactions.entries())assert.ok(Math.abs(actual-expected[i])<.02);
  assert.ok(Math.abs(jointReference(c).mz-expected[2])<.001);
  assert.equal(a.pinContact,undefined);
  for(const [id,sign] of [['CL-JOINT-3',1],['CL-JOINT-4',-1]]){
    const f=jointExamples().find(f=>f.id===id),input=jointRequest(jointExample(id)).input;
    const r=solveJoint(input),hand=f.references.find(x=>x.key==='uy').value;
    assert.equal(Math.sign(r.tipMean[1]),sign);
    assert.ok(Math.abs(r.tipMean[1]-hand)<Math.abs(hand)*.1);
    assert.ok(r.balance.every(x=>Math.abs(x)<.02));
  }
});
test('elastic pin gap controls contact and an unresolved solve never returns an accepted plate field',()=>{
  const separated=solveJoint(jointPin(.02,64));
  assert.ok(separated.pinContact.converged);assert.equal(separated.pinContact.active,0);
  assert.deepEqual(separated.bearingWrench,[0,0,0]);
  const p=jointPin(.15,64),seated=solveJoint(p),result=structureResult(seated,'cl-joint',p);
  assert.ok(result.diagnostics.pinContact.active>0);assert.ok(result.values.bearingX>0);
  assert.ok(Math.abs(result.values.bearingY)<1e-5);assert.ok(seated.balance.every(x=>Math.abs(x)<.02));
  const q=jointPin(.15,1),unresolved=structureResult(solveJoint(q),'cl-joint',q);
  assert.equal(unresolved.diagnostics.pinContact.converged,false);assert.equal(unresolved.shape,null);
  assert.match(unresolved.warning,/unresolved/i);
});
test('joint design transfer preserves traceable hole and web dimensions without receiving assembly loads',()=>{
  const design={bands:[{geometry:{},lugs:[{lever:40,rootWidth:35,thickness:12,earE:205000,holeDiameter:16}]}],
    empiricalPlate:{plates:[{width:88,depth:11}]},loads:{Fx:9000,Fy:8000}};
  const h=jointDesign(newJointCase('hole'),design,{band:0,split:0}).case;
  assert.deepEqual([h.input.depth,h.input.width,h.input.holeX,h.input.holeRadius,h.input.E],[35,12,40,8,205000]);
  assert.deepEqual([h.input.length,h.input.holeY,h.input.Fx,h.input.Fy],[null,null,null,null]);
  const g=jointDesign(newJointCase('gusset'),design,{band:0,plate:0}).case;
  assert.deepEqual([g.input.depth,g.input.width,g.input.length,g.input.tipDepth],[88,11,null,null]);
});

import {evidenceCoverage} from '../converters/engineering-calculations/fea-benchmarks/evidence-coverage.mjs';
test('evidence inventory covers every editable check without promoting test counts or source leads',()=>{
  const x=evidenceCoverage();
  assert.deepEqual(x.map(e=>e.key),['ring','split','normal','rotation','combined','local','joint']);
  const all=x.flatMap(e=>e.cases);
  assert.equal(all.length,35);
  assert.equal(new Set(all.map(e=>e.id)).size,35);
  assert.equal(all.filter(e=>e.basis.startsWith('Analytical')).length,13);
  assert.equal(all.filter(e=>e.basis.startsWith('Controlled')).length,16);
  assert.equal(all.filter(e=>e.basis==='Conditional physical comparison').length,6);
  const measured=x.flatMap(e=>e.paths).filter(p=>p.basis.includes('measured'));
  assert.deepEqual(measured.map(p=>p.name),['Diametral loading']);
  assert.ok(x.every(e=>e.paths.every(p=>p.missing&&p.verified)));
});


test('FEA standalone shell and extension-owned navigation stay in root and Pages parity',async()=>{
  for(const name of ['app.js','app-standalone-runtime.js','engineering-tabs-extension.js']){
    assert.deepEqual(await asset('core/'+name),await asset('docs/core/'+name));
  }
});
