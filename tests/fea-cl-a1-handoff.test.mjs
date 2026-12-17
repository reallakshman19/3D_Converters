import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createHandoff,designHash,handoffId,handoffKey,linkableCombined,loadHandoff,resultContext,saveHandoff} from '../converters/engineering-calculations/fea-benchmarks/clamp-handoff.mjs';
import {liveDesignTransfer} from '../converters/engineering-calculations/supports/cl-a1/fea-live-design.mjs';
const sourceId='32564f0f-37c7-49f0-acaf-6f7c000effc0';
const id='20499bcc-ea8b-4b0e-8cd7-507429e3fe2d';
const hash='1'.repeat(64);
const selected={sourceId,sourceHash:hash,band:1,mu:.3,input:{width:65,pipeRo:84.15,closeLeft:1},
  rows:[{field:'width',value:65,source:'bands[1].geometry.width'},{field:'pipeRo',value:84.15,source:'bands[1].geometry.radius'},
    {field:'closeLeft',value:1,source:'bands[1].feaShared.closeLeft'}]};
test('strict selected-band custody: no entire design, source library, load, torque or bolt-force substitution',()=>{
 const record=createHandoff(id,{...selected,input:{...selected.input,force:100,torque:7},sourceLibrary:{private:true}});
 assert.equal(record.source.band,1);assert.deepEqual(record.source.input,selected.input);
 assert.ok(!JSON.stringify(record).includes('sourceLibrary'));
 assert.throws(()=>createHandoff(id,{...selected,band:-1}),/Invalid/);
 assert.throws(()=>createHandoff(id,{...selected,rows:[]}),/Missing source/);
 const b={geometry:{radius:84.15,width:65},installation:{mode:'torque',gap:.15},
   splits:[[{k:100,torque:7,delta:1,loss:0}],[{k:100,torque:7,delta:1,loss:0}]],mu:.3};
 const result=liveDesignTransfer({serviceModel:'independent',bands:[{},b],loads:{Fx:999,Mx:200}},'fea-contact',{band:1});
 assert.equal(result.patch.closeLeft,null);assert.equal(result.patch.closeRight,null);
 assert.ok(!('Fx' in result.patch)&&!('Mx' in result.patch)&&!('kn' in result.patch));
});
test('draft URL exposes only an identifier; saved records do not depend on active navigation',()=>{
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 const record=createHandoff(id,selected);saveHandoff(storage,record);
 assert.deepEqual(loadHandoff(storage,id),record);
 assert.equal(handoffId('https://example.invalid/?feaDraft='+id),id);
 assert.equal(handoffId('https://example.invalid/?feaDraft=foreign'),null);
 m.set(handoffKey(id),JSON.stringify({...record,id:sourceId}));assert.equal(loadHandoff(storage,id),null);
});
test('linked result is tied to resolved current installation, original band and revision',()=>{
 const record=createHandoff(id,selected);
 const normal={...selected.input,width:66};
 const result={status:'complete',installation:{input:normal,reference:{normal:400,left:20,right:20}},
   settings:{mu:.31,kt:200},motion:[[0,0]],steps:[{torque:1,axial:-2}],accepted:1,torque:1,axial:2};
 assert.equal(linkableCombined(record,{...result,status:'partial'},normal),null);
 assert.equal(linkableCombined(record,result,{...normal,width:67}),null);
 const receipt=linkableCombined(record,result,normal);
 assert.deepEqual(receipt.overrides,['width','mu']);
 const stored={...record,result:receipt};
 assert.equal(resultContext(selected,stored).current,true);
 assert.equal(resultContext({...selected,sourceId:id},stored).current,false);
 assert.equal(resultContext({...selected,sourceHash:'2'.repeat(64)},stored).current,false);
 assert.equal(resultContext({...selected,band:0},stored).current,false);
});
test('hash changes with actual source edits and never includes private library bytes',async()=>{
 const a={schema:'CL-A1.R02',bands:[{width:65}],sourceLibrary:{data:1}};
 assert.equal(await designHash(a,webcrypto),await designHash({...a,sourceLibrary:{data:999}},webcrypto));
 assert.notEqual(await designHash(a,webcrypto),await designHash({...a,bands:[{width:66}]},webcrypto));
});
test('root and Pages use identical route, protocol, host and workbench sources',async()=>{
 for(const name of ['core/app.js','core/app-standalone-runtime.js','core/engineering-tabs-extension.js','core/cl-a1-handoff-host.mjs',
  'converters/engineering-calculations/supports/cl-a1/workbench-handoff-view.mjs',
  'converters/engineering-calculations/supports/cl-a1/workspace.mjs',
  ...['clamp-handoff','handoff-workbench-view','workbench','clamp-analysis-tab','rotation-analysis-tab'].map(n=>'converters/engineering-calculations/fea-benchmarks/'+n+'.mjs')]){
  assert.deepEqual(await readFile(new URL('../'+name,import.meta.url)),await readFile(new URL('../docs/'+name,import.meta.url)));
 }
});

test('real coupled calculation preserves signed kernel forces and moments in the link',async()=>{
 const d='../converters/engineering-calculations/';
 const {installationCases}=await import(d+'fea-benchmarks/cl-installation-cases.mjs');
 const {clampRequest,clampFixture}=await import(d+'fea-benchmarks/clamp-case.mjs');
 const {normalResult}=await import(d+'fea-benchmarks/installation-result.mjs');
 const {slipResult}=await import(d+'fea-benchmarks/slip-result.mjs');
 const {checkRebuiltInstallation}=await import(d+'fea-benchmarks/rotation-case.mjs');
 const {serviceComparison}=await import(d+'fea-benchmarks/operating-comparison.mjs');
 const {solveContact}=await import(d+'supports/cl-a1/contact-continuum.mjs');
 const {solveVector}=await import(d+'supports/cl-a1/vector-friction.mjs');
 const normal=clampRequest(clampFixture('normal',installationCases().find(x=>x.id==='CL-NORMAL-SYMMETRIC'))).input;
 const {normal:force,left,right}=normalResult(solveContact(normal)).values;
 const reference={normal:force,left,right},installation={input:normal,reference};
 const input={...normal,mu:.3,kt:100,capTolerance:1e-6,path:[[0,0],[.0002,.02],[.001,.1]]};
 const independent=solveVector(input),data=slipResult(independent,'cl-combined');
 const verification=checkRebuiltInstallation(reference,data);
 const outcome=serviceComparison({input,case:{installation},data,verification},true);
 const linked=linkableCombined(createHandoff(id,selected),outcome,normal);
 assert.equal(linked.accepted,3);
 assert.deepEqual(linked.steps,independent.steps.map(s=>({torque:s.torque/1000,axial:s.axialForce})));
 assert.notEqual(linked.steps[2].axial,0);
 assert.notEqual(linked.steps[2].torque,0);
});
