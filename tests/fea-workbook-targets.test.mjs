import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {workbookTargets,workbookTargetContext} from '../converters/engineering-calculations/fea-benchmarks/workbook-targets.mjs';

function fixture(){
  // Schema/parser control only. Private R50 is exercised independently in the real browser.
  const cells=Object.fromEntries(Object.entries({10:150,11:168.3,18:65,20:2,21:6,22:2,29:.3,36:4,38:240,39:16,46:200})
    .map(([i,value])=>[i,{cell:'H'+i,value}]));
  return {schema:'CL-A1.xlsx-benchmarks.v1',basis:{nutFactor:.2,stressCriterion:225,torqueRounding:5,stressRounding:10},
    sources:[{id:'control',fileName:'schema control, not evidence',revision:'01',sha256:'a'.repeat(64)}],
    records:[{id:'control-case',sourceId:'control',kind:'torque',nps:6,lookupNps:6,dn:150,lookupOd:168.3,sheet:'Sample',cells},
      {id:'other',sourceId:'control',kind:'structure',nps:6,cells:{}}]};
}
test('reuse workbook reader; original cells and provenance remain distinct from computed torque',()=>{
  const d=fixture();const r=workbookTargets(d);assert.equal(r.excluded,1);assert.equal(r.rejected.length,0);
  const [x]=r.rows;assert.equal(x.role,'target');assert.equal(x.source.sha256,d.sources[0].sha256);
  assert.deepEqual(x.targets.map(t=>[t.cell,t.value,t.unit]),[['H22',2,'MPa'],['H36',4,'MPa']]);
  assert.equal(x.targets.length,2);assert.equal(d.records[0].cells['22'].value,2);
});
test('wrong geometry, no run and limit of like-for-like target context',()=>{
  const [x]=workbookTargets(fixture()).rows;
  assert.equal(workbookTargetContext(x,null).status,'awaiting-fea');
  const actual={kind:'pressure',basis:{pipeRo:84.15,width:65},value:2};
  const match=workbookTargetContext(x,actual);
  assert.equal(match.status,'geometry-only');assert.ok(!('percent' in match)&&!('within' in match));
  assert.deepEqual(workbookTargetContext(x,{...actual,basis:{pipeRo:80,width:60}}).mismatches,['pipe OD','band width']);
  assert.equal(workbookTargetContext(x,{...actual,kind:'rotation'}).status,'awaiting-fea');
});
test('missing or changed workbook fields cannot become verified target rows',()=>{
  for(const mutate of [d=>delete d.records[0].cells['22'],d=>d.records[0].lookupOd=999,d=>d.records[0].cells['36'].cell=null]){
    const d=fixture();mutate(d);const r=workbookTargets(d);
    assert.equal(r.rows.length,0);assert.equal(r.rejected.length,1);
  }
  const d=fixture();d.sources[0].sha256='not-a-hash';assert.throws(()=>workbookTargets(d),/source/);
  const e=fixture();e.records.push(e.records[0]);assert.throws(()=>workbookTargets(e),/Duplicate/);
});
test('root and Pages contain identical target source adapters',async()=>{
  for(const f of ['workbook-targets.mjs','workbook-target-view.mjs','empirical-comparison-view.mjs','clamp-analysis-tab.mjs']){
    const path='converters/engineering-calculations/fea-benchmarks/'+f;
    assert.deepEqual(await readFile(new URL('../'+path,import.meta.url)),await readFile(new URL('../docs/'+path,import.meta.url)));
  }
});
