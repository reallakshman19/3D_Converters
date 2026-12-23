import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {run} from '../tabs/model-converters/converters/xml-to-uxml.js';
import {fromUxmlXml} from '../vendor/from-uxml-xml.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const c04=read('tests/fixtures/xml-cii-p2810042-c04-rigid-weight.xml');
const convert=(xml,missingLengthUnit='mm')=>run({
  inputFiles:[{role:'primary',name:'source.xml',bytes:Buffer.from(xml)}],options:{missingLengthUnit}
});
async function review(xml,unit){
  const r=await convert(xml,unit);
  assert.equal(r.ok,true);
  assert.equal(r.blocked,false);
  assert.ok(r.outputs.some(o=>o.name.endsWith('.audit.json')));
  const g=fromUxmlXml(r.outputs.find(o=>o.name.endsWith('.geometry-review.uxml')).text);
  assert.equal(g.sources[0].sourceText,xml.replace(/^\uFEFF/,''));
  assert.ok(g.diagnostics.every(d=>d.severity!=='error'));
  const ids=new Set(g.components.map(c=>c.id)),ports=new Set(g.ports.map(p=>p.id));
  assert.ok(g.segments.every(s=>ids.has(s.componentId)));
  assert.ok(g.ports.every(p=>p.connectsTo==='ENDPOINT'||ports.has(p.connectsTo)));
  return g;
}
test('Launcher keeps both FBLI point records without inventing spans',async()=>{
  const g=await review(read('Benchmarks/Launcher_XML.xml'));
  assert.equal(g.segments.length,244);
  assert.equal(g.lossContract.length,0);
  const markers=g.components.filter(c=>c.rawAttributes['PSI116-POINT-RECORD']);
  assert.equal(markers.length,2);
  assert.ok(markers.every(c=>!c.segmentIds.length && c.anchorIds.length===2));
});
test('Short source pipes and supports keep distinct station ownership',async()=>{
  const g=await review(read('Benchmarks/XML to CII 2019/GLRD-1000-PI-01.xml'));
  const short=g.segments.filter(s=>s.length<=1);
  assert.equal(short.length,10);
  const key=id=>g.anchors.find(a=>a.id===id).meta.psiStationId;
  for(const s of short){
    assert.ok(s.length>0.001);
    assert.notEqual(key(s.startAnchorId),key(s.endAnchorId));
  }
  const attached=g.supports.filter(r=>short.some(s=>s.id===r.hostCandidates[0].segmentId));
  assert.equal(attached.length,10);
  for(const r of attached){
    const h=r.hostCandidates[0],s=short.find(s=>s.id===h.segmentId);
    assert.equal(key(r.supportAnchorId),key(h.stationMm===0?s.startAnchorId:s.endAnchorId));
  }
});
test('Only matching source ODs qualify for a review span',async()=>{
  const g=await review(read('Benchmarks/XMLwithseveralOrigins'));
  const c=g.components.find(c=>c.id==='PSI:B9:C158');
  assert.equal(c.confidence,'DERIVED');
  assert.equal(c.bore,114.3);
  assert.equal(c.rawAttributes['PSI116-ORIGINAL-OD'],0);
  assert.equal(c.derived.engineeringGeometry.wallThicknessMm,0);
  assert.equal(c.rawAttributes['PSI116-UNCONFIRMED-SPAN-TYPE'],true);
  assert.deepEqual(c.rawAttributes['PSI116-BRACKETING-OD'].sourceRecords,['B9:N1198:S24','B9:N1200:S26']);
});
test('C04 missing units use the selected length scale',async()=>{
  const mm=await review(c04),cm=await review(c04,'cm');
  assert.equal(mm.segments.length,8);
  assert.ok(Math.abs(cm.segments[0].length-10*mm.segments[0].length)<1e-6);
});
test('C02 direct Branch retains the witnessed route',async()=>{
  assert.equal((await review(read('tests/fixtures/xml-cii-p2810042-c02-witness.xml'))).segments.length,15);
});
test('Missing units recovery never overrides foreign namespaces or explicit invalid distance units',async()=>{
  for(const xml of [c04.replace('aveva.com','invalid.example'),c04.replace('<Pipe>','<Units><DistanceUnits>bad</DistanceUnits></Units><Pipe>')]){
    const r=await convert(xml);
    assert.ok(!r.outputs.some(o=>o.name.endsWith('.uxml')));
  }
});
