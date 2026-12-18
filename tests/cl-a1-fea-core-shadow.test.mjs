import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const ROOT=new URL('../',import.meta.url);
const dir='../converters/engineering-calculations/supports/cl-a1/';
const S=await import(dir+'fea-core-shadow.mjs');
const {setupFeaCoreShadow}=await import(dir+'fea-core-shadow-view.mjs');
const {CHECKS}=await import(dir+'fea-master-fields.mjs');
const {solveLocal}=await import(dir+'local-continuum.mjs');
const {FeaCoreClA1,ENGINE_FOLDER}=await import(dir+'fea-core-shadow-engine.mjs');
const text=p=>readFile(new URL(p,ROOT),'utf8');
const pin=JSON.parse(await text('converters/engineering-calculations/supports/fea-core/pin-cl-a1.json'));
const html=await text('converters/engineering-calculations/supports/cl-a1/index.html');
const report=JSON.parse(html.match(/id="embedded-empirical-fea-report">([\s\S]*?)<\/script>/)[1]);
const strip=report.cases.find(f=>f.module==='local').input;

test('the engine is the pinned fea-core CL-A1 bundle, byte for byte as its manifest says',async()=>{
 assert.equal(ENGINE_FOLDER,pin.bundleFolder);
 const manifest=JSON.parse(await text(pin.bundleFolder+'/manifest-cl-a1.json'));
 const bundle=await text(pin.bundleFolder+'/fea-core-cl-a1.mjs');
 assert.equal(createHash('sha256').update(bundle).digest('hex'),manifest.outputs.esm.sha256);
 assert.equal(manifest.source.commit,pin.commit);assert.equal(FeaCoreClA1.BUNDLE.commit,pin.commit);
 assert.deepEqual([...FeaCoreClA1.CL_A1_SOLVERS].sort(),Object.values(S.FEA_CORE_SOLVER).sort());
 assert.deepEqual(Object.keys(S.FEA_CORE_SOLVER),CHECKS.map(c=>c[0]),'every All inputs check has a fea-core solver');
});
test('the comparison names a real difference and passes round-off only',()=>{
 const a={converged:true,steps:[{u:[1,2,3],innerCount:4,label:'stick'}],peak:250};
 assert.equal(S.compareResults(a,structuredClone(a)).verdict,'IDENTICAL');
 assert.equal(S.compareResults(a,{...a,peak:250*(1+1e-12)}).verdict,'PASS');
 assert.equal(S.compareResults(a,{...a,peak:250*(1+1e-5)}).verdict,'FAIL');
 assert.equal(S.compareResults(a,{...a,converged:false}).verdict,'NOT_CONVERGED');
 assert.equal(S.compareResults(a,{...a,steps:[{...a.steps[0],label:'slip'}]}).verdict,'FAIL');
 assert.equal(S.compareResults(a,{converged:true,steps:a.steps}).verdict,'FAIL');
 assert.equal(S.compareResults(a,{...a,extra:1}).verdict,'FAIL');
 assert.equal(S.compareResults(a,{...a,steps:[{...a.steps[0],innerCount:6}]}).verdict,'PASS');
 const path=S.compareResults(a,{...a,steps:[{...a.steps[0],innerCount:7}]});
 assert.equal(path.verdict,'PATH_DIFFERS');assert.equal(path.mismatches,0);assert.equal(path.pathDifferences,1);
 assert.match(S.verdictText(path),/Newton path differs/);
});
test('a quantity that is zero in both codes may differ in round-off, and is reported as NEAR_ZERO',()=>{
 const a={force:28000,steps:[{moment:[5e-5,-7e-6,2e-6]}]};
 const z=S.compareResults(a,{force:28000,steps:[{moment:[5e-5,-2.8e-5,6.7e-6]}]});
 assert.equal(z.verdict,'NEAR_ZERO');assert.equal(z.mismatches,0);assert.equal(z.nearZero,2);
 assert.match(S.verdictText(z),/zero in both codes/);
 assert.equal(S.compareResults(a,{force:28000,steps:[{moment:[5e-5,-7e-6,0.5]}]}).verdict,'FAIL','a real value is never called zero');
 assert.equal(S.compareResults({force:1,m:[1e-5]},{force:1,m:[3e-5]}).verdict,'FAIL','the zero band scales with the case');
});
test('a solve that stops is reported as NOT_CONVERGED, never as a result',()=>{
 const step=(ok,n)=>({accepted:ok,innerCount:n,u:[1]});
 const both=S.compareResults({converged:false,steps:[step(true,3),step(false,60)]},{converged:false,steps:[step(true,3),step(false,60)]});
 assert.equal(both.verdict,'NOT_CONVERGED');assert.match(S.verdictText(both),/Neither code converged.*1 of 2 steps.*agrees/);
 const one=S.compareResults({converged:false,steps:[step(true,3),step(false,60)]},{converged:true,steps:[step(true,3),step(true,4),step(true,4)]});
 assert.equal(one.verdict,'NOT_CONVERGED');assert.match(S.verdictText(one),/Only fea-core converged; CL-A1 stopped \(1 of 2 steps accepted\)\. The results differ/);
});
test('a real CL-A1 strip agrees with fea-core, and a perturbed fea-core result is caught',()=>{
 const own=solveLocal(structuredClone(strip)),fea=FeaCoreClA1.runClA1('cl-local',structuredClone(strip));
 assert.equal(S.shadowRecord('local',strip,own,fea,FeaCoreClA1.BUNDLE).verdict,'IDENTICAL');
 const bad=structuredClone(fea),i=bad.u.reduce((m,v,k)=>Math.abs(v)>Math.abs(bad.u[m])?k:m,0);bad.u[i]*=1+1e-5;
 const r=S.shadowRecord('local',strip,own,bad,FeaCoreClA1.BUNDLE);
 assert.equal(r.verdict,'FAIL');assert.equal(r.listed[0].path,`u[${i}]`);
 assert.equal(S.shadowRecord('local',strip,own,{error:'refused'}).verdict,'FEA_CORE_ERROR');
});

function fakeDoc(){
 class El{constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.listeners={};this.hidden=false;this.textContent='';}
  append(...k){for(const c of k)if(typeof c!=='string')this.children.push(c);}
  replaceChildren(){this.children=[];}setAttribute(){}
  addEventListener(t,f){this.listeners[t]=f;}}
 return {createElement:t=>new El(t),host:new El('div'),find(pred,n=this.host){if(pred(n))return n;for(const c of n.children){const f=this.find(pred,c);if(f)return f;}return null;}};
}
test('switched off, the shadow check reads no result and solves nothing; on, it compares each new result once',async()=>{
 const doc=fakeDoc(),calls=[],reads={n:0},own=solveLocal(structuredClone(strip));let result=null;
 const port=(d,id)=>id==='local'?{getCase:()=>structuredClone(strip),result:()=>{reads.n++;return result;}}:null;
 const solve=async(solver,input)=>{calls.push([solver,input]);return {result:FeaCoreClA1.runClA1(solver,input),bundle:FeaCoreClA1.BUNDLE,execution:'test'};};
 const h=setupFeaCoreShadow(doc,{host:doc.host,solve,port});
 const toggle=doc.find(n=>'feaCoreShadowToggle' in n.dataset);
 result=own;await new Promise(r=>setTimeout(r,20));
 assert.equal(h.enabled(),false);assert.equal(reads.n,0);assert.equal(calls.length,0);
 toggle.checked=true;toggle.listeners.change();await new Promise(r=>setTimeout(r,50));
 assert.equal(calls.length,1);assert.deepEqual(calls[0],['cl-local',strip]);
 assert.equal(h.records().get('local').verdict,'IDENTICAL');
 h.poll();await new Promise(r=>setTimeout(r,20));assert.equal(calls.length,1,'the same result is not compared twice');
 toggle.checked=false;toggle.listeners.change();const before=reads.n;
 await new Promise(r=>setTimeout(r,20));assert.equal(reads.n,before);assert.equal(h.records().size,0);
});
test('the bundle loads only when the check is switched on, and both workspace copies ship the same files',async()=>{
 const view=await text('converters/engineering-calculations/supports/cl-a1/fea-core-shadow-view.mjs');
 assert.ok(!/^import[^\n]*fea-core-shadow-engine/m.test(view),'no static import of the engine');
 assert.match(await text('converters/engineering-calculations/supports/cl-a1/workspace.mjs'),/setupFeaCoreShadow\(document\);/);
 const files=['cl-a1/fea-core-shadow.mjs','cl-a1/fea-core-shadow-view.mjs','cl-a1/fea-core-shadow-worker.mjs','cl-a1/fea-core-shadow-engine.mjs','cl-a1/workspace.mjs','fea-core/0.5.1-af90dc0/fea-core-cl-a1.mjs','fea-core/0.5.1-af90dc0/manifest-cl-a1.json'];
 for(const f of files){const p='converters/engineering-calculations/supports/'+f;assert.equal(await text('docs/'+p),await text(p),f);}
});
test('quick parity corpus matches its committed receipt',{timeout:300000},()=>{
 const out=execFileSync(process.execPath,['converters/engineering-calculations/supports/cl-a1-fea-core/parity-check.mjs','--quick','--check'],{cwd:new URL('.',ROOT),encoding:'utf8'});
 assert.match(out,/receipt matches .* 0 case\(s\) not/);
});
