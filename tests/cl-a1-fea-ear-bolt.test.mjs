import assert from 'node:assert/strict';
import {test} from 'node:test';
const dir='../converters/engineering-calculations/supports/cl-a1/';
const {earBoltForce,earBoltInputs,drawingBolt,boltMinorArea,missingEarInputs}=await import(dir+'fea-master-ear-bolt.mjs');
const {earGeometry}=await import(dir+'fea-master-ear.mjs');

// Invented round inputs; the bolt and hole come from clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02.
const X=Object.freeze({od:200,width:60,installPressure:2,servicePressure:1,count:1,limit:400,nutFactor:.25});
const NPS=[0.5,0.75,1,1.5,2,3,4,6,8,10,12,14,16,18,20,24,30,36,42,48];

test('force on one ear is half of D x b x p, and the bolt is the drawing bolt',()=>{
 const b=earBoltForce(6,14,X);
 assert.equal(b.force.value,200*60*2/2);assert.equal(b.perBolt.value,12000);
 assert.equal(b.bolt.size,12);assert.equal(b.bolt.length,45);assert.match(b.bolt.source,/-0022 Rev 02, clamp table, BOLTS DIA x Lg row 8/);
 assert.match(b.force.source,/half of D × b × p = 200 × 60 × 2 MPa on both splits, 1 bolt\(s\) in each \(Design tab, Installation, your entries\)/);
 assert.equal(b.limit.torque,Number((.25*12000*12/1000).toFixed(1)));
 const two=earBoltForce(6,14,{...X,count:2});
 assert.equal(two.force.value,12000);assert.equal(two.perBolt.value,6000);
});

test('bolt stress uses the ISO 724 thread minor area',()=>{
 const d3=12-1.22687*1.75,area=Math.PI/4*d3*d3;
 assert.ok(Math.abs(boltMinorArea(12)-area)<1e-9);assert.equal(boltMinorArea(13),null);
 assert.ok(Math.abs(earBoltForce(6,14,X).stress.value-12000/area)<.05);
});

test('the drawing bolt passes its own hole G at every size the drawing lists',()=>{
 for(const nps of NPS){
  const e=earGeometry(nps),d=drawingBolt(nps);
  assert.ok(2*e.holeRadius.value>d.size,'NPS '+nps);
  assert.equal(earBoltForce(nps,2*e.holeRadius.value,X).fitsHole,true,'NPS '+nps);
 }
 assert.match(earBoltForce(6,11,X).warning,/does not pass the 11 mm hole/);
});

test('a force above the typed limit is capped at limit x minor area, and the strip check follows',()=>{
 const cap=100*boltMinorArea(12),fail=earBoltForce(6,14,{...X,limit:100}),strip=2*cap/(200*60);
 assert.equal(fail.limit.limited,true);assert.equal(fail.perBolt.value,Number(cap.toFixed(1)));
 assert.equal(fail.limit.stripStress,Number(strip.toFixed(3)));
 assert.equal(fail.limit.status,strip>=1?'PASS':'FAIL');
 const low=earBoltForce(6,14,{...X,limit:50});
 assert.equal(low.limit.status,'FAIL');assert.deepEqual(low.notes.map(n=>n[0]),['boltLimited','stripStress']);
 assert.match(low.notes[1][1],/NPS 6 FAILS: .* below the 1 MPa largest service pressure you typed/);
 const ok=earBoltForce(6,14,{...X,limit:120});
 assert.equal(ok.limit.status,'PASS');assert.deepEqual(ok.notes.map(n=>n[0]),['boltLimited']);
 assert.deepEqual(earBoltForce(6,14,X).notes,[]);
});

test('a check whose value is not typed is reported as not run, never as a pass',()=>{
 const noLimit=earBoltForce(6,14,{...X,limit:null});
 assert.equal(noLimit.limit.status,'NOT_RUN');assert.equal(noLimit.limit.limited,false);assert.equal(noLimit.limit.capacityFraction,null);
 assert.match(noLimit.warning,/Bolt stress check not run/);
 const noService=earBoltForce(6,14,{...X,servicePressure:null});
 assert.equal(noService.limit.status,'NOT_RUN');assert.match(noService.warning,/Clamp strip check not run/);
 assert.equal(earBoltForce(6,14,{...X,nutFactor:null}).limit.torque,null);
});

test('no force without the installation pressure or a drawing row',()=>{
 assert.equal(earBoltForce(6,14,{...X,installPressure:null}),null);
 assert.deepEqual(missingEarInputs({...X,installPressure:null,count:null}),['installation pressure target','fasteners in split 1']);
 assert.equal(earBoltForce(6,14,earBoltInputs({})),null);
 for(const nps of [5,22,28,32])assert.equal(earBoltForce(nps,14,X),null,'NPS '+nps);
});
