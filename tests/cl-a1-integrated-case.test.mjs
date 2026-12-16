import test from 'node:test';
import assert from 'node:assert/strict';
import {createCaseAuthority} from '../converters/engineering-calculations/supports/cl-a1/case-authority.mjs';
import {releaseBenchmarkInputs,markManual} from '../converters/engineering-calculations/supports/cl-a1/linked-inputs.mjs';
import {solveAnnulus} from '../converters/engineering-calculations/supports/cl-a1/continuum-fea.mjs';
import {extractResultFrames,elementField,pointInside} from '../converters/engineering-calculations/supports/cl-a1/benchmark-field-view.mjs';
// State-contract adversarial checks; the numerical input is the actual FEA01 public analytical verification family.
const input={ri:25,ro:30,pi:8,po:0,mode:'stress',E:200000,nu:.3,nt:32,nr:2};
const f={id:'annulus-public-1',module:'annulus',input,workbook:{width:65,mu:.3}};
test('C1 collision-safe selection, related source identity and explicit load',()=>{let picked=null;const a=createCaseAuthority();a.replace('workbook',[{id:'annulus-public-1',label:'Source case'}],{load:id=>{picked=id}});a.replace('fea',[{id:f.id,label:'Actual annulus',workbookId:'annulus-public-1'},{id:'other',label:'Other'}],{load:id=>{picked=id}});assert.equal(a.select('workbook',f.id),true);assert.equal(a.related().length,1);assert.equal(a.related()[0].family,'fea');assert.equal(picked,null);a.activate();assert.equal(picked,f.id);assert.equal(a.select('fea','other'),true);assert.equal(a.related().length,0);assert.equal(a.select('fea','absent'),false)});
test('C2 imported evidence revision rejects late results and stale restoration',()=>{const a=createCaseAuthority(),rows=[{id:f.id,label:'Actual annulus'}],port={load(){}};a.replace('fea',rows,port);a.select('fea',f.id);const v=a.token('fea',f.id);a.mark('fea',f.id,'old',v);a.replace('fea',rows,port);assert.equal(a.mark('fea',f.id,'stale',v),false);assert.equal(a.snapshot().state,'Selected — not loaded');a.mark('fea',f.id,'new');a.clear('fea',f.id,v);assert.equal(a.snapshot().state,'new')});
test('C3 source-specific geometry release preserves actual owner edits and unaffected pressure-only geometry',()=>{const b={geometry:{radius:30,width:65},actualFit:{},empirical:{groups:[{},{}]},benchmarkInputs:{}};for(const [p,v] of [['geometry.radius',30],['geometry.width',65],['empirical.pmin',5]]){markManual(b,p,v);b.benchmarkInputs[p]={value:v,origin:'FEA01 trial state'}}markManual(b,'geometry.width',70);releaseBenchmarkInputs(b,'profileId');assert.equal(b.geometry.radius,30);assert.equal(b.empirical.pmin,null);releaseBenchmarkInputs(b,'nps');assert.equal(b.geometry.radius,null);assert.equal(b.geometry.width,70);assert.equal(b.linkedInputs.manual['geometry.width'],true)});
test('C4 actual annular fields match production mesh and probe quantities',()=>{const raw=solveAnnulus(input),frames=extractResultFrames(f,raw);assert.equal(frames.length,1);const x=frames[0];assert.equal(x.elements.length,64);assert.deepEqual(x.stress,raw.cellStress);assert.deepEqual(x.u,raw.u);const vals=elementField(x,'displacement');assert.equal(vals.length,64);assert.ok(vals.every(Number.isFinite));assert.equal(elementField(x,'axial'),null);const ids=x.elements[0],poly=ids.map(i=>x.nodes[i]),centroid=poly.reduce((a,p)=>[a[0]+p[0]/poly.length,a[1]+p[1]/poly.length],[0,0]);assert.equal(pointInside(centroid,poly),true);assert.equal(pointInside([1e6,1e6],poly),false)});
test('C5 no stress inferred from missing field or mismatched result dimensions',()=>{const raw=solveAnnulus(input);assert.equal(extractResultFrames(f,{...raw,u:[0] }).length,0);const x=extractResultFrames(f,{...raw,cellStress:null})[0];assert.equal(elementField(x,'stress'),null);assert.equal(elementField(x,'displacement').length,64);assert.equal(extractResultFrames(f,{records:[]}).length,0)});
test('G1 source replacement and selection clear preserve unrelated family',()=>{const a=createCaseAuthority();a.replace('workbook',[{id:'w',label:'Workbook'}],{load(){}});a.replace('fea',[{id:f.id,label:'Annulus'}],{load(){}});a.select('fea',f.id);a.replace('fea',[],{load(){}});assert.equal(a.snapshot().selected,null);assert.equal(a.snapshot().entries.length,1);a.select('workbook','w');a.clearSelection();assert.equal(a.snapshot().entries.length,1)});
test('G2 immutable production result survives field extraction and actual scale',()=>{const raw=solveAnnulus(input),original=JSON.stringify(raw);const x=extractResultFrames(f,raw)[0];elementField(x,'displacement');assert.equal(JSON.stringify(raw),original);assert.equal(x.nodes.length,raw.nodes.length);assert.ok(raw.residual<1e-8)});

test('exact template renders current receipt then invalidates immediately when evidence changes',async()=>{
 const {registerBenchmarkTemplate,loadBenchmarkTemplate,restoreBenchmarkTemplate,invalidateReplacedTemplates}=await import('../converters/engineering-calculations/supports/cl-a1/benchmark-template-links.mjs');
 const {compareCase}=await import('../converters/engineering-calculations/supports/cl-a1/empirical-fea-report.mjs');
 const {caseAuthority}=await import('../converters/engineering-calculations/supports/cl-a1/case-authority.mjs');
 // Small explicit DOM port double. Numerical data are produced by the real annulus solver.
 const doc={querySelector:()=>null,createElement(tag){
  return {ownerDocument:doc,tagName:tag.toUpperCase(),children:[],dataset:{},style:{},textContent:'',
   append(...nodes){this.children.push(...nodes)},prepend(...nodes){this.children.unshift(...nodes)},
   replaceChildren(...nodes){this.children=nodes},scrollIntoView(){},setAttribute(){},getContext(){return null}};
 }};
 let current={ri:10};const original=structuredClone(current),host=doc.createElement('section'),raw=solveAnnulus(input);
 const port={host,getCase:()=>current,result:()=>raw,snapshot:()=>current,apply:v=>{current=v},restore:v=>{current=v}};
 const authority=caseAuthority(doc),rows=[{id:f.id,label:'Actual annulus'}];
 authority.replace('fea',rows,{});
 registerBenchmarkTemplate(doc,'annulus',port);
 const baseline=compareCase(f,raw);
 loadBenchmarkTemplate(doc,f,baseline,1e-8,{solve:false});
 assert.match(port.ui.status.textContent,/^MATCH/);
 assert.ok(port.ui.out.children.some(node=>node.dataset.actualResultFields===f.id));
 const applied=structuredClone(current);
 authority.replace('fea',rows,{});
 invalidateReplacedTemplates(doc);
 assert.match(port.ui.status.textContent,/evidence was replaced/);
 assert.equal(port.ui.out.children.length,0);
 assert.deepEqual(current,applied);
 restoreBenchmarkTemplate(doc,'annulus');
 assert.deepEqual(current,original);
 assert.equal(port.ui.root.hidden,true);
});

test('all nine case-integration assets match the published Pages copies',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const name of ['analytical-benchmark-check','benchmark-field-view','benchmark-template-links','case-authority','empirical-fea-benchmark-view','linked-input-view','linked-inputs','workspace','xlsx-benchmark-view']){
  const path='converters/engineering-calculations/supports/cl-a1/'+name+'.mjs';
  assert.deepEqual(await readFile(new URL('../'+path,import.meta.url)),await readFile(new URL('../docs/'+path,import.meta.url)));
 }
});
