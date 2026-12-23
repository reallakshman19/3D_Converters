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
test('Launcher retains omitted components in review with no broken port references',async()=>{
  const g=await review(read('Benchmarks/Launcher_XML.xml'));
  assert.equal(g.segments.length,244);
  assert.equal(g.lossContract.filter(x=>x.kind==='unprojected-component').length,2);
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
