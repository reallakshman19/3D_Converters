import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {areaFor,feaQuestions,feaTabLabels,workspaceAreas} from '../converters/engineering-calculations/supports/cl-a1/workspace-navigation.mjs';
import {DESIGN_INPUT_TABS,designInputTab,missingDesignFields} from '../converters/engineering-calculations/supports/cl-a1/design-path.mjs';
import {SERVICE_METHODS} from '../converters/engineering-calculations/supports/cl-a1/service-method-view.mjs';
import {renderClA1Workspace} from '../tabs/engineering-cla1-workspace.js';
import {bindEngineeringInput} from '../converters/engineering-calculations/supports/cl-a1/input-readiness.mjs';

test('all existing calculation and reference panels retain a unique route',async()=>{
 const path='../converters/engineering-calculations/supports/cl-a1/index.html';
 const html=await readFile(new URL(path,import.meta.url),'utf8');
 const tabs=[...html.matchAll(/data-workspace-tab="([^"]+)"/g)].map(x=>x[1]);
 const ids=workspaceAreas.flatMap(a=>a.tabs);
 assert.deepEqual(workspaceAreas.map(a=>a.label),['Design','Results','FEA Checks','Reference & Data']);
 assert.equal(ids.length,new Set(ids).size);
 assert.deepEqual([...ids].sort(),tabs.sort());
 for(const a of workspaceAreas)assert.equal(areaFor(a.home),a);
 assert.ok(Object.values(feaQuestions).every(q=>q.endsWith('?')));
 assert.equal(areaFor('benchmark').id,'reference');
 const fea=workspaceAreas.find(a=>a.id==='fea');
 assert.equal(fea.home,'fea-master');
 assert.deepEqual(Object.keys(feaTabLabels),fea.tabs);
 assert.equal(feaTabLabels['fea-master'],'All inputs');
});
test('missing-input cues use existing classification, respect selected band, and never count explicit zero as missing',()=>{
 const state={serviceModel:'empirical',loads:{Fx:0},bands:[{geometry:{radius:85,width:null}},{geometry:{radius:null}}]};
 const field=(value,label)=>({value,getAttribute:()=>label,closest:()=>null});
 const first=field('','Band width');
 const duplicate=field('','Band width');
 const other=field('','Other band radius');
 const knownZero=field('0','Axial force');
 bindEngineeringInput(first,state.bands[0].geometry,'width');
 bindEngineeringInput(duplicate,state.bands[0].geometry,'width');
 bindEngineeringInput(other,state.bands[1].geometry,'radius');
 bindEngineeringInput(knownZero,state.loads,'Fx');
 const doc={getElementById:()=>({querySelectorAll:()=>[first,duplicate,other,knownZero]})};
 assert.deepEqual(missingDesignFields(doc,state,0).map(x=>x.label),['Band width']);
 assert.deepEqual(missingDesignFields(doc,state,1).map(x=>x.label),['Other band radius']);
 assert.equal(state.bands[0].geometry.width,null);
});
test('root and Pages navigation, design path and safe replay are synchronized',async()=>{
 for(const f of ['index.html','workspace-ui.mjs','workspace-navigation.mjs','design-path.mjs','workspace.mjs','linked-input-view.mjs','case-authority.mjs','diagram-interaction.mjs','methodology-view.mjs','historical-preset.mjs']){
  const path='converters/engineering-calculations/supports/cl-a1/'+f;
  assert.deepEqual(await readFile(new URL('../'+path,import.meta.url)),await readFile(new URL('../docs/'+path,import.meta.url)));
 }
});

test('group routing follows physical ownership, not where the shared band DOM is mounted',()=>{
 const inGroup=(...selectors)=>({closest:s=>selectors.includes(s)?{}:null});
 assert.deepEqual(DESIGN_INPUT_TABS.map(([k])=>k),['geometry','installation','service','structure']);
 assert.equal(designInputTab(inGroup('[data-design-installation]','#bands')),'installation');
 assert.equal(designInputTab(inGroup('[data-design-grip]','#bands')),'service');
 assert.equal(designInputTab(inGroup('#bands')),'geometry');
 const shoe={closest:s=>s==='[data-design-page]'?{dataset:{designPage:'structure'}}:null};
 assert.equal(designInputTab(shoe),'structure');
});

test('CL-A1 launches as a full page and keeps the existing calculation mode values',()=>{
 const launch=renderClA1Workspace();
 assert.match(launch,/href="[^"]+cl-a1\/index\.html" target="_blank" rel="noopener"/);
 assert.doesNotMatch(launch,/<iframe\b/);
 assert.deepEqual(SERVICE_METHODS.map(x=>x[0]),['empirical','independent','coupled']);
 assert.equal(new Set(SERVICE_METHODS.map(x=>x[2])).size,3);
});

test('workspace bootstrap keeps case-authority bindings and Workbench handoff together',async()=>{
 for(const prefix of ['../','../docs/']){
  const src=await readFile(new URL(prefix+'converters/engineering-calculations/supports/cl-a1/workspace.mjs',import.meta.url),'utf8');
  const namedImports=(file)=>{
   const line=src.split('\n').find(value=>value.startsWith('import {')&&value.includes("'./"+file+"'"));
   return line?.match(/\{([^}]+)\}/)?.[1].split(',').map(value=>value.trim())??[];
  };
  for(const binding of ['caseAuthority','mountCaseAuthority','registerEvidenceImporter']){
   assert.ok(namedImports('case-authority.mjs').includes(binding),prefix+binding+' must be bound before bootstrap');
  }
  assert.ok(namedImports('workbench-handoff-view.mjs').includes('mountWorkbenchHandoff'));
  assert.match(src,/mountCaseAuthority\(document(?:,|\))/);
  assert.match(src,/mountWorkbenchHandoff\(document,/);
  assert.match(src,/Benchmark-derived design — source-specific values released/);
 }
});

test('public default reads only the nominal size column of the existing master',async()=>{
 const {readNominalSizes,loadNominalSizes}=await import('../converters/engineering-calculations/supports/cl-a1/default-catalogue.mjs');
 const root=await readFile(new URL('../docs/Masters/NPS_OD_BORE_SCHEDULE_MASTER.tsv',import.meta.url),'utf8');
 const pages=await readFile(new URL('../docs/docs/Masters/NPS_OD_BORE_SCHEDULE_MASTER.tsv',import.meta.url),'utf8');
 assert.equal(root,pages);
 const sizes=readNominalSizes(root);
 assert.equal(sizes.length,42);
 assert.deepEqual([sizes[0],sizes.at(-1)],[0.5,80]);
 assert.ok(sizes.includes(4)&&sizes.includes(10));
 assert.ok(!sizes.includes(114)&&!sizes.includes(273));
 const changedOd=root.replace('4.00\t114\t','4.00\t9999\t');
 assert.deepEqual(readNominalSizes(changedOd),sizes);
 assert.throws(()=>readNominalSizes(root+'\n4.00\t9999'),/Invalid nominal size master/);
 let called=false;
 assert.deepEqual(await loadNominalSizes(async url=>{
  called=true;
  assert.match(url.pathname,/\/docs\/Masters\/NPS_OD_BORE_SCHEDULE_MASTER.tsv$/);
  return {ok:true,text:async()=>root};
 }),sizes);assert.ok(called);
 await assert.rejects(loadNominalSizes(async()=>({ok:false})),/unavailable/);
});

test('private default requires explicit browser save, validates on restore and can be forgotten',async()=>{
 const {saveDefaultLibrary,loadDefaultLibrary,forgetDefaultLibrary,DEFAULT_LIBRARY_KEY}=await import('../converters/engineering-calculations/supports/cl-a1/default-catalogue.mjs');
 const {parseSource}=await import('../converters/engineering-calculations/supports/cl-a1/source-data.mjs');
 const m=new Map(), browser={getItem:key=>m.get(key),setItem:(key,value)=>m.set(key,value),removeItem:key=>m.delete(key)};
 assert.equal(loadDefaultLibrary(browser,parseSource),null);
 const minimal=parseSource('{"drawing":[],"historical":[],"legacy":[]}');
 saveDefaultLibrary(browser,minimal);assert.deepEqual(loadDefaultLibrary(browser,parseSource),minimal);
 m.set(DEFAULT_LIBRARY_KEY,'not a catalogue');assert.throws(()=>loadDefaultLibrary(browser,parseSource));
 forgetDefaultLibrary(browser);
 assert.equal(loadDefaultLibrary(browser,parseSource),null);
});

test('default and workflow modules ship identically in both workspace copies',async()=>{
 for(const f of ['default-catalogue.mjs','design-path.mjs','workspace.mjs','workspace-ui.mjs']){
  const path='converters/engineering-calculations/supports/cl-a1/'+f;
  assert.deepEqual(await readFile(new URL('../'+path,import.meta.url)),await readFile(new URL('../docs/'+path,import.meta.url)));
 }
});
