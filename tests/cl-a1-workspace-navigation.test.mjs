import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {areaFor,feaQuestions,workspaceAreas} from '../converters/engineering-calculations/supports/cl-a1/workspace-navigation.mjs';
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
 for(const f of ['index.html','workspace-ui.mjs','workspace-navigation.mjs','design-path.mjs','workspace.mjs','linked-input-view.mjs','case-authority.mjs','diagram-interaction.mjs','methodology-view.mjs']){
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
  assert.match(src,/mountCaseAuthority\(document\)/);
  assert.match(src,/mountWorkbenchHandoff\(document,/);
  assert.match(src,/Benchmark-derived design — source-specific values released/);
 }
});
