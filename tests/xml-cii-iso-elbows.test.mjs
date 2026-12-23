import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installWeightBasisXmlDom} from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import {elbowWitnesses} from '../v045/tabs/xml-cii-2019-standalone/xml-cii-iso-elbows.js';
import {indexReferences} from '../v045/tabs/xml-cii-2019-standalone/xml-cii-omission-review.js';

installWeightBasisXmlDom(globalThis);
const read=name=>readFileSync(new URL('../Benchmarks/1885Sjson/'+name,import.meta.url),'utf8');
const xml=read('FirstpassXML'), staged=read('Sjson.json');
const proofs=elbowWitnesses(xml,staged);
test('FirstpassXML and Sjson agree at eleven right angles',()=>{
  assert.deepEqual(proofs.map(p=>p.node),[880,940,1050,1200,1240,1280,1320,1430,1470,1610,1750]);
  assert.deepEqual(proofs.map(p=>p.radius),[...Array(9).fill(229),305,381]);
  assert.equal(proofs.filter(p=>p.stations.length).length,5);
});
test('missing staging leaves CII geometry intact',()=>assert.deepEqual(elbowWitnesses(xml,''),[]));
const ref=proofs[0].reference;
const original=indexReferences(staged,new Set([ref])).get(ref);
for (const [name,alter] of Object.entries({
  duplicate:(a,rows)=>rows.push({attributes:a}),
  owner:a=>a.OWNER+='/other',
  angle:a=>a.ANGL='45degree',
  arrival:a=>a.APOS.x+=0.001,
  corner:a=>a.POS.z+=1,
  departure:a=>delete a.LPOS,
  radius:a=>a.RADI='1mm',
  type:a=>a.TYPE='PIPE'
})) test('reject divergent '+name,()=>{
  const a=structuredClone(original), rows=[{attributes:a}];
  alter(a,rows);
  const input=JSON.stringify(rows);
  // Preserve every station and other branch record from the actual staged tree.
  const changed=staged.replace(/"REF"\s*:\s*"[^"]+"/g,m=>m.includes('"'+ref+'"')?'"REF":"discarded"':m);
  const apply=extra=>elbowWitnesses(xml,'['+changed+','+extra+']').some(p=>p.reference===ref);
  assert.ok(apply(JSON.stringify([{attributes:original}])));
  assert.equal(apply(input),false);
});
