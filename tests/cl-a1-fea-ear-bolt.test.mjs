import assert from 'node:assert/strict';
import {test} from 'node:test';
const dir='../converters/engineering-calculations/supports/cl-a1/';
const {earBoltForce,earBoltRow,drawingBolt,boltMinorArea}=await import(dir+'fea-master-ear-bolt.mjs');
const {earGeometry}=await import(dir+'fea-master-ear.mjs');

// Values read from workbook STD-00-000000-CX-1206-00001-0014, sheet Clamped Shoe p1&2, on 23 Dec 2026,
// and from clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02, clamp table, BOLTS DIA x Lg.
test('DN150: U41 = 159 × 50 × 3 = 23,850 N on both bolts, 11,925 N on one ear, drawing bolt M12 x 45',()=>{
 const b=earBoltForce(6,14);
 assert.equal(b.row.force,23850);assert.equal(b.force.value,11925);assert.equal(b.perBolt.value,11925);
 assert.equal(b.row.col,'U');assert.equal(b.row.size,16);assert.equal(b.row.count,2);assert.equal(b.row.torque,80);
 assert.equal(b.bolt.size,12);assert.equal(b.bolt.length,45);assert.match(b.bolt.source,/-0022 Rev 02, clamp table, BOLTS DIA x Lg row 8/);
 assert.match(b.force.source,/Force on one ear = U41 \/ 2 = 11925 N\. U41 = U11 × U18 × U36 = 159 × 50 × 3 MPa = 23850 N/);
 assert.match(b.force.source,/U38 = one bolt's minor area × U20/);
});

test('every listed force equals OD × clamp width × 3 MPa, as row 41 computes it',()=>{
 for(const nps of [1,1.5,2,3,4,6,8,10,12,14,16,18,20,24,28,32,42,48]){
  const r=earBoltRow(nps);assert.ok(r,'NPS '+nps);
  assert.equal(Math.round(r.od*r.width*3*1000)/1000,r.force,'NPS '+nps);
 }
});

test('row 38 is one bolt minor area times the bolt count: 0014 row 42 stress is reproduced per bolt',()=>{
 // Sheet row 42 values (MPa) for DN25, DN100, DN150, DN200 and DN350, which use the ISO 724 minor areas.
 const sheet={1:54.81,4:44.96,6:82.74,8:114.02,14:245.15};
 for(const [nps,v] of Object.entries(sheet)){
  const b=earBoltForce(Number(nps),99);
  assert.ok(Math.abs(b.sheetStress.value-v)<0.1,`NPS ${nps}: ${b.sheetStress.value} vs ${v}`);
 }
 assert.ok(Math.abs(boltMinorArea(16)*2-288.24)<0.01);assert.ok(Math.abs(boltMinorArea(8)*2-65.68)<0.01);
});

test('the drawing bolt passes its own hole G at every size the drawing lists',()=>{
 for(const nps of [0.5,0.75,1,1.5,2,3,4,6,8,10,12,14,16,18,20,24,30,36,42,48]){
  const e=earGeometry(nps),d=drawingBolt(nps);
  assert.ok(2*e.holeRadius.value>d.size,'NPS '+nps);
 }
});

test('NPS 10, 12 and 14 are capped at 225 MPa in the drawing bolt, as 0014 does for DN300 (note B52)',()=>{
 const limited=[];
 for(const nps of [1,1.5,2,3,4,6,8,10,12,14,16,18,20,24,42,48]){
  const e=earGeometry(nps),b=earBoltForce(nps,2*e.holeRadius.value);
  assert.equal(b.fitsHole,true,'NPS '+nps);
  assert.ok(b.stress.value<=225,'NPS '+nps);
  if(b.limit.limited)limited.push(nps);
 }
 assert.deepEqual(limited,[10,12,14]);
 const b12=earBoltForce(12,14);
 // 225 MPa x M12 minor area 76.25 mm2 = 17,155.7 N per bolt; one bolt per ear below NPS 16.
 assert.equal(b12.perBolt.value,17155.7);assert.equal(b12.force.value,17155.7);assert.equal(b12.limit.torque,41.2);
 assert.match(b12.force.source,/capped at 225 MPa in each bolt \(0014 G50, note B52\)/);
});

test('strip stress at the bolt limit: NPS 10 and 14 reach 0014\'s 1.5 MPa, NPS 12 does not',()=>{
 const b10=earBoltForce(10,14),b12=earBoltForce(12,14),b14=earBoltForce(14,22);
 // 2 x 17,155.7 N / (267 x 80) = 1.606 MPa; 2 x 17,155.7 / (323.9 x 80) = 1.324 MPa; 2 x 50,667.7 / (368 x 100) = 2.754 MPa
 assert.equal(b10.limit.stripStress,1.606);assert.equal(b10.limit.status,'PASS');
 assert.equal(b12.limit.stripStress,1.324);assert.equal(b12.limit.status,'FAIL');assert.equal(b12.limit.capacityFraction,0.883);
 assert.equal(b14.limit.stripStress,2.754);assert.equal(b14.limit.status,'PASS');
 assert.deepEqual(b12.notes.map(n=>n[0]),['boltLimited','stripStress']);
 assert.match(b12.notes[1][1],/NPS 12 FAILS: .* 1\.324 MPa, below the 1\.5 MPa/);
 assert.deepEqual(b10.notes.map(n=>n[0]),['boltLimited']);
 for(const nps of [1,4,8,16,48])assert.deepEqual(earBoltForce(nps,99).notes,[],'NPS '+nps);
});

test('sizes missing from 0014 or from the drawing return null instead of a guess',()=>{
 for(const nps of [0.5,0.75,5,22,28,30,32,36])assert.equal(earBoltForce(nps,14),null,'NPS '+nps);
});
