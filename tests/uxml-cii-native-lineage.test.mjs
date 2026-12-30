import test from 'node:test';
import assert from 'node:assert/strict';
import {initialNativeLineage,nextNativeLineage,loadNativeLineage} from '../tabs/model-converters/history/native-lineage.js';
const project='a'.repeat(64),e=(record,from,to,pointers={})=>({record,from,to,pointers});
const a=[e(1,10,20,{RESTRANT:1}),e(2,20,30),e(3,30,40,{NODENAME:1})];
test('scalar changes and reviewed vectors keep stable physical IDs rather than current ordinal or display ID',()=>{
 const r0=initialNativeLineage(project,a);
 const r1=nextNativeLineage(r0,a,structuredClone(a),'R1',{changes:[{kind:'wall',record:2}]});
 assert.deepEqual(r1.records,r0.records);assert.deepEqual(r1.nodes,r0.nodes);
 assert.deepEqual(r1.tombstones,[]);
});
test('split partitions literal native pointers, assigns distinct children, and inverse merge restores ancestor identity',()=>{
 const r0=initialNativeLineage(project,a);
 const after=[a[0],e(2,20,99),e(3,99,30),e(4,30,40,{NODENAME:1})];
 const r1=nextNativeLineage(r0,a,after,'R1',{changes:[{kind:'split',record:2,newNode:99}]});
 assert.equal(r1.records[0].uid,r0.records[0].uid);assert.equal(r1.records[3].uid,r0.records[2].uid);
 assert.notEqual(r1.records[1].uid,r1.records[2].uid);assert.deepEqual(r1.records[1].parents,[r0.records[1].uid]);
 assert.deepEqual(r1.tombstones,[r0.records[1].uid]);assert.equal(r1.nodes.find(n=>n.node===99).uid,project+':N99@R1');
 const r2=nextNativeLineage(r1,after,a,'R2',{changes:[{kind:'merge'}]},{ancestor:r0,ancestorElements:a});
 assert.deepEqual(r2.records,r0.records);assert.deepEqual(r2.nodes,r0.nodes);assert.ok(r2.everNodeNumbers.includes(99));
});
test('explicit join preserves two native parents and deletion preserves remaining record UID',()=>{
 const r0=initialNativeLineage(project,a);
 const after=[e(1,10,30,{RESTRANT:1}),e(2,30,40,{NODENAME:1})];
 const r1=nextNativeLineage(r0,a,after,'R1',{join:{record:1,node:20,from:10,to:30},changes:[{kind:'remove',record:2}]});
 assert.deepEqual(r1.records[0].parents,[r0.records[0].uid,r0.records[1].uid]);
 assert.equal(r1.records[1].uid,r0.records[2].uid);
 const del=nextNativeLineage(r0,a,[a[0],e(2,30,40,{NODENAME:1})],'R1',{changes:[{kind:'remove',record:2}]});
 assert.equal(del.records[1].uid,r0.records[2].uid);
});
test('unexplained renumber, new record, changed pointer, duplicate split pointer, wrong ancestor fail closed',()=>{
 const r0=initialNativeLineage(project,a);
 assert.throws(()=>nextNativeLineage(r0,a,[e(1,11,20,{RESTRANT:1}),a[1],a[2]],'R1',{changes:[]}));
 assert.throws(()=>nextNativeLineage(r0,a,[...a,e(4,40,50)],'R1',{changes:[]}));
 assert.throws(()=>nextNativeLineage(r0,a,[e(1,10,20,{RESTRANT:2}),a[1],a[2]],'R1',{changes:[]}));
 assert.throws(()=>nextNativeLineage(r0,a,[e(1,10,99,{RESTRANT:1}),e(2,99,20,{RESTRANT:1}),e(3,20,30),e(4,30,40,{NODENAME:1})],'R1',{changes:[{kind:'split',record:1,newNode:99}]}));
 assert.throws(()=>nextNativeLineage(r0,a,a,'R1',{changes:[{kind:'merge'}]}));
});

test('legacy archives reconstruct ordinal lineage; a fabricated saved UID is refused',()=>{
 const bytes=v=>new TextEncoder().encode(JSON.stringify(v)),files=new Map([
  ['R0/elements.json',bytes({elements:a})],
  ['R1/elements.json',bytes({elements:a})],
  ['R1/revision.json',bytes({rev:'R1',parent:'R0',report:{changes:[{kind:'wall',record:1}]}})]
 ]);
 const {current}=loadNativeLineage(files,project,'R1');
 assert.equal(current.lineage.records[0].uid,initialNativeLineage(project,a).records[0].uid);
 const bad=structuredClone(current.lineage);bad.records[0].uid='fabricated';
 files.set('R1/native-lineage.json',bytes(bad));
 assert.throws(()=>loadNativeLineage(files,project,'R1'),/Archived native lineage differs/);
});
