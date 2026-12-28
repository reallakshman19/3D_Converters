import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
const dir='../converters/engineering-calculations/supports/cl-a1/';
const F=await import(dir+'fea-master-fields.mjs');
const {r50Master,SOURCE}=await import(dir+'fea-master-r50.mjs');
const {applyAllHistory}=await import(dir+'historical-preset.mjs');
const {parseSource}=await import(dir+'source-data.mjs');
const {compareCase}=await import(dir+'empirical-fea-report.mjs');
const {checkReceipt}=await import(dir+'benchmark-template-links.mjs');
const {checkStatus}=await import(dir+'fea-master-view.mjs');
const html=await readFile(new URL(dir+'index.html',import.meta.url),'utf8');
const report=JSON.parse(html.match(/id="embedded-empirical-fea-report">([\s\S]*?)<\/script>/)[1]);
const db=parseSource(html.match(/id="embedded-source-library">([\s\S]*?)<\/script>/)[1]);
const solvers={
 annulus:(await import(dir+'continuum-fea.mjs')).solveAnnulus,split:(await import(dir+'split-continuum.mjs')).solveSplit,
 normal:(await import(dir+'contact-continuum.mjs')).solveContact,friction:(await import(dir+'friction-continuum.mjs')).solveFriction,
 vector:(await import(dir+'vector-friction.mjs')).solveVector,local:(await import(dir+'local-continuum.mjs')).solveLocal,
 joint:(await import(dir+'joint-continuum.mjs')).solveJoint
};
const throughMaster=f=>F.caseFromMaster(f.module,F.masterFromCase(f.module,f.input));
const r50Design=nps=>{
 const blankBand=()=>({sourcePopulationPending:true,geometry:{},installation:{mode:'closure'},mu:null,splits:[[{}],[{}]]});
 const s={schema:'CL-A1.R02',serviceModel:'empirical',inputPopulationMode:'trial',assemblyBasis:'drawing',source:{},bands:[blankBand()],loads:{},offset:[null,null,null],section:{},welds:[],weldAllow:null};
 assert.equal(applyAllHistory(s,db,{nps,blankBand}).ok,true);return s;
};
test('every R50 benchmark case of the seven checks passes through All inputs unchanged',()=>{
 const cases=report.cases.filter(f=>F.CHECK_MAPS[f.module]);
 assert.equal(cases.length,153);
 for(const f of cases)assert.deepEqual(throughMaster(f),f.input,f.id);
 const fields=new Set(F.MASTER_FIELDS.map(f=>f[0]));
 assert.equal(fields.size,F.MASTER_FIELDS.length);
 for(const map of Object.values(F.CHECK_MAPS))for(const key of Object.values(map))assert.ok(fields.has(key),key);
});
test('results through All inputs equal the check\'s own solve and the stored R50 receipt numbers',()=>{
 const receipt=id=>report.receipts.find(r=>r.id===id);
 const pick=report.cases.filter(f=>F.CHECK_MAPS[f.module]&&(f.module!=='joint'||['hole','gusset','fillet'].includes(f.input.model)));
 const seen={};
 for(const f of pick){
  const key=f.module+(f.input.model??'');if((seen[key]=(seen[key]??0)+1)>2)continue;
  const r=solvers[f.module](throughMaster(f)),check=checkReceipt(f,receipt(f.id),compareCase(f,r),1e-9);
  assert.ok(check.numericalMatch,f.id+' differs from its stored receipt');
  assert.deepEqual(r,solvers[f.module](structuredClone(f.input)),f.id);
 }
 assert.deepEqual(Object.keys(seen).sort(),['annulus','friction','jointfillet','jointgusset','jointhole','local','normal','split','vector']);
});
test('a check receives only the inputs its own choices use',()=>{
 const m={clampRi:110,pipeRi:98,pipeE:2e5,profile:'uniform',betaLeft:1,pipeMode:'free-fit',jointModel:'gusset',holeRadius:7,tipDepth:20,leg:6};
 const split=F.caseFromMaster('split',m);
 assert.equal(split.ri,110);assert.ok(!('pipeRi' in split)&&!('betaLeft' in split));
 assert.equal(F.caseFromMaster('split',{...m,pipeMode:'explicit-pipe'}).pipeRi,98);
 const joint=F.caseFromMaster('joint',m);
 assert.equal(joint.tipDepth,20);assert.ok(!('holeRadius' in joint)&&!('leg' in joint));
 assert.deepEqual(F.checksUsing('pipeRo'),['Pipe wall','Clamp ring','Bolt seating','Twist slip','Shift and twist slip']);
});
test('R50 fill gives the pipe ring check every input, each with its source',()=>{
 for(const [nps,wall,row] of [[6,7.112,27],[8,8.1788,28]]){
  const r=r50Master(r50Design(nps)),ann=F.caseFromMaster('annulus',r.values);
  assert.equal(r.ok,true);assert.deepEqual(Object.keys(ann).sort(),['E','mode','nr','nt','nu','pi','po','ri','ro']);
  assert.equal(r.sources.pipeRo,SOURCE.drawing);assert.match(r.sources.pipeRi,new RegExp(`'Pipe Sch'!M${row}: STD wall`));
  assert.ok(Math.abs(ann.ri-(ann.ro-wall))<1e-9);assert.equal(ann.po,.75);assert.equal(r.sources.pipePo,SOURCE.pressure);
  for(const id of F.CHECKS.map(c=>c[0]))assert.equal(checkStatus(id,r.values).ready,true,id+' NPS '+nps);
  assert.equal(r.values.localLength,100);assert.equal(r.values.jointLength,100);assert.match(r.sources.localLength,/Shoe height E = 100 mm/);
  assert.equal(r.values.tipDepth,r.values.jointDepth);assert.match(r.sources.tipDepth,/^Shoe drawings CL-S1 and CL-S2 Rev 01: .*no taper, so tip depth = root depth$/);
  assert.deepEqual(r.gaps.map(g=>g[0]),nps>=6&&nps<=24?['ear','stiffener']:['ear']); // D-15: stiffener thickness is typed. R10.12: tip depth now comes from CL-S1/CL-S2 Rev 01, so it is no longer a gap
  assert.equal(r.values.kn,3000);assert.match(r.sources.kn,/Steel-on-steel joint stiffness/);
 }
 const big=r50Master(r50Design(42));
 assert.equal(big.ok,true);assert.ok(Math.abs(big.values.pipeRi-(big.values.pipeRo-9.525))<1e-9);assert.match(big.sources.pipeRi,/^ASME B36.10M STD wall 0.375 in/);
 assert.ok(!big.gaps.some(g=>g[0]==='pipeRi'));
 const r=r50Master(r50Design(8));
 assert.equal(r.values.pipeRo,109.55);assert.equal(r.values.clampRi,110.3);assert.equal(r.values.localLimit,245);assert.equal(r.sources.localLimit,SOURCE.limit);
 assert.equal(r50Master({bands:[{}]}).ok,false);
});
test('the R50-filled cases solve with the unchanged solvers',()=>{
 const m=r50Master(r50Design(8)).values;
 for(const id of ['annulus','split','normal','friction','vector']){const r=solvers[id](F.caseFromMaster(id,m));assert.ok(r&&typeof r==='object',id);}
 const ann=solvers.annulus(F.caseFromMaster('annulus',m));assert.ok(ann.peakVM>0&&ann.residual<1e-8);
});
test('All inputs and its modules ship identically in both workspace copies',async()=>{
 for(const f of ['fea-master-fields.mjs','fea-master-r50.mjs','fea-master-sourced.mjs','fea-master-ear.mjs','fea-master-ear-bolt.mjs','fea-master-view.mjs','benchmark-template-links.mjs','continuum-fea-view.mjs','split-continuum-view.mjs','contact-continuum-view.mjs']){
  const path='converters/engineering-calculations/supports/cl-a1/'+f;
  assert.deepEqual(await readFile(new URL('../'+path,import.meta.url)),await readFile(new URL('../docs/'+path,import.meta.url)),f);
 }
});
