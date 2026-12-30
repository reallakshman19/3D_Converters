import test from 'node:test';import assert from 'node:assert/strict';
import {auditNativeReferences,auditTopologyFootprint} from '../tabs/model-converters/history/native-reference-inventory.js';
const row=(...v)=>'  '+v.map(x=>String(x).padStart(13,' ')).join('');
const zeros=(n=6)=>row(...Array(n).fill(0));
const rows=(n)=>Array(n).fill(zeros());
const section=(k,r=[])=>['#$ '+k,...r];
function fixture(version=14,{negative=0,forceNode=20,pointer=1,meta=-1,share=false,unknown=false}={}){
  const e=(from,to,ps,metadata=-1)=>[row(from,to,0,100,0,114),...rows(8),'TEXT','LINE',row(-1,metadata),row(...ps.slice(0,6)),row(...ps.slice(6,12)),row(...ps.slice(12))];
  const b=[row(76,1,45,19,0,0),row(90,21,0,0,0,0),zeros()];
  const r=rows(24);r[0]=row(20,14,100,0,0,78);r[4]=row(negative,0,0,0,0,0);
  const sf=rows(version===14?14:10);sf[0]=row(20,3,0,0,0,0);sf[sf.length/2]=row(31,5,0,0,0,0);
  const disp=rows(20);disp[0]=row(30);disp[10]=row(9999.99);
  const force=rows(20);force[0]=row(forceNode);force[10]=row(0);
  const a=[1,0,0,pointer,1,1,0,0,0,0,1,1,0,0,0];
  const d=[0,1,0,share?1:0,0,0,0,0,0,1,0,0,1,0,0];
  return [...section('VERSION',['    5.00000      '+version+'.0000        1234']),
    ...section('CONTROL',[row(2,0,1,1,1,0),row(1,1,0,1,1,1),row(0,0,0,1,1,0),row(0)]),
    ...section('ELEMENTS',[...e(10,20,a,meta),...e(20,30,d)]),...section('AUX_DATA'),
    ...section('NODENAME',['  '+'FROM'.padEnd(26)+'TO'.padEnd(25)]),...section('BEND',b),...section('RIGID',[row(10,0)]),
    ...section('RESTRANT',r),...section('DISPLMNT',disp),...section('FORCMNT',force),...section('ALLOWBLS',rows(version===14?28:26)),
    ...section('SIF&TEES',sf),...section('REDUCERS',rows(version===14?2:1)),
    ...section('MISCEL_1',[row(106,107),zeros(),zeros(),row(30),zeros(),zeros(),'TAG','GUID',row(90,91,0,0),row(1),row(0),row(1),row(77),...rows(4)]),
    ...section('UNITS',['METRIC']),...section('COORDS',[row(1),row(10,1,2,3)]),...(unknown?section('FUTURE_DATA',[row(20)]):[])].join('\r\n')+'\r\n';
}
for(const version of [11,14])test('native '+version+' complete exact node/owner inventory and second SIF slot',()=>{
  const a=auditNativeReferences(fixture(version));assert.equal(a.ok,true,JSON.stringify(a.errors));assert.equal(a.opaque.length,0);assert.equal(a.elements.length,2);
  const refs=role=>a.references.filter(x=>x.role===role).map(x=>x.node).sort((a,b)=>a-b);
  assert.deepEqual(refs('BEND_AUX_NODE'),[19,21]);assert.deepEqual(refs('TEE_NODE'),[20,31]);assert.deepEqual(refs('CNODE'),[78]);assert.deepEqual(refs('HANGER_CNODE'),[77]);
  assert.deepEqual(refs('FREE_ANCHOR_1'),[90]);assert.deepEqual(refs('FREE_ANCHOR_2'),[91]);
  assert.deepEqual(refs('DISPLACEMENT_NODE'),[30]);assert.deepEqual(refs('FORCE_MOMENT_NODE'),[20]);
  assert.equal(a.nonpositiveSlots.filter(x=>x.status==='KNOWN_LOAD_UNSET_9999.99').length,1);
  assert.ok(a.nonpositiveSlots.some(x=>x.status==='ZERO_NO_POSITIVE_NODE'));
  assert.deepEqual(a.elements.map(x=>x.materialOwner.value),[106,107]);
  assert.equal(a.owners.filter(x=>x.family==='RIGID')[0].element,2);assert.equal(a.owners.filter(x=>x.family==='REDUCERS')[0].element,2);
  for(const node of [19,21,31,77,78,90,91])assert.equal(auditTopologyFootprint(a,{newNodes:[node]}).status,'HOLD');
  assert.equal(auditTopologyFootprint(a,{movedNodes:[20]}).status,'HOLD');
  assert.equal(auditTopologyFootprint(a,{removedElements:[1]}).status,'HOLD');
  assert.equal(auditTopologyFootprint(a,{newNodes:[199,199]}).status,'HOLD');
  assert.equal(auditTopologyFootprint(a,{newNodes:[199]}).status,'REFERENCE_REVIEW_REQUIRED');assert.equal(auditTopologyFootprint(a,{newNodes:[199]}).writeAuthority,'NONE');
});
test('unknown negative raw value retained, not silently accepted or mapped',()=>{
  const a=auditNativeReferences(fixture(14,{negative:-2}));
  assert(a.ok);assert.equal(a.topologyAuthority,'HOLD');
  assert(a.nonpositiveSlots.some(x=>x.raw==='-2'&&x.status==='OPAQUE_NEGATIVE_NODE_VALUE'));
  assert(a.references.some(x=>x.role==='HANGER_CNODE'));assert(!a.reservedNodeIds.includes(-2));
});
test('fractional node fails but other witnesses still captured',()=>{
  const a=auditNativeReferences(fixture(14,{forceNode:20.5}));
  assert.equal(a.ok,false);assert(a.errors.some(x=>x.code==='NODE_SLOT_INVALID'));
  assert(a.nonpositiveSlots.some(x=>x.raw==='20.5'&&x.status==='INVALID_NONINTEGER_NODE'));assert(a.references.some(x=>x.role==='HANGER_CNODE'));
});
test('shared owner retained; unknown source section and non-default metadata opaque',()=>{
  const a=auditNativeReferences(fixture(14,{share:true,meta:100,unknown:true}));
  assert(a.ok);assert.equal(a.topologyAuthority,'HOLD');
  assert(a.opaque.some(x=>x.family==='RESTRANT'));assert(a.opaque.some(x=>x.family==='ELEMENTS_NODE_REFERENCE'));assert(a.opaque.some(x=>x.family==='FUTURE_DATA'));
  assert.deepEqual(a.records.find(x=>x.family==='RESTRANT').ownerRecords,[1,2]);
  assert.equal(auditTopologyFootprint(a,{newNodes:[777]}).status,'HOLD');
});
test('bad IEL, duplicate section, malformed row fail closed',()=>{
  assert.equal(auditNativeReferences(fixture(14,{pointer:2})).ok,false);
  assert.equal(auditNativeReferences(fixture(14)+'#$ CONTROL\r\n').ok,false);
  assert.equal(auditNativeReferences(fixture(14).replace(row(10,20,0,100,0,114),'  10 20')).ok,false);
});
