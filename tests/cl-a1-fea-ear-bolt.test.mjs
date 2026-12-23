import assert from 'node:assert/strict';
import {test} from 'node:test';
const dir='../converters/engineering-calculations/supports/cl-a1/';
const {earBoltForce,earBoltRow}=await import(dir+'fea-master-ear-bolt.mjs');
const {earGeometry}=await import(dir+'fea-master-ear.mjs');

// Values read from workbook STD-00-000000-CX-1206-00001-0014, sheet Clamped Shoe p1&2, on 23 Dec 2026.
test('DN150 matches the sheet: column U, OD 159 × width 50 × 3 MPa = 23,850 N, M16, 2 bolts, 80 Nm',()=>{
 const b=earBoltForce(6,14);
 assert.equal(b.force.value,23850);assert.equal(b.row.col,'U');assert.equal(b.row.size,16);assert.equal(b.row.count,2);assert.equal(b.row.torque,80);
 assert.match(b.force.source,/U41 = U11 × U18 × U36 = 159 × 50 × 3 MPa/);
 assert.match(b.force.source,/force in each bolt, owner's choice 23 Dec 2026/);
});

test('every listed force equals OD × clamp width × 3 MPa, as row 41 computes it',()=>{
 for(const nps of [1,1.5,2,3,4,6,8,10,12,14,16,18,20,24,28,32,42,48]){
  const r=earBoltRow(nps);assert.ok(r,'NPS '+nps);
  assert.equal(Math.round(r.od*r.width*3*1000)/1000,r.force,'NPS '+nps);
 }
});

test('sizes with no workbook column return null instead of a guess',()=>{
 for(const nps of [0.5,0.75,5,22,30,36])assert.equal(earBoltForce(nps,14),null,'NPS '+nps);
});

test('the 0014 bolt is larger than the drawing -0022 hole for NPS 4 to 12, and fits elsewhere',()=>{
 const misfit=[];
 for(const nps of [1,1.5,2,3,4,6,8,10,12,14,16,18,20,24,42,48]){
  const e=earGeometry(nps),b=earBoltForce(nps,2*e.holeRadius.value);
  if(b.fitsHole===false){misfit.push(nps);assert.match(b.warning,/larger than the 14 mm hole/);}
 }
 assert.deepEqual(misfit,[4,6,8,10,12]);
});
