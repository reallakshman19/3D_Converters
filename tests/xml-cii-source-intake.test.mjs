import assert from 'node:assert/strict';
import test from 'node:test';
import { repairSourceXml, sourceRows, useSourceMassKg } from '../tabs/xml-cii-2019-standalone/xml-cii-source-intake.js';

test('literal ampersands in attributes and text retain original positions',()=>{
  const r=repairSourceXml('<r a="A&B">\r\n S&2</r>');
  assert.equal(r.text,'<r a="A&amp;B">\r\n S&amp;2</r>');
  assert.deepEqual(r.changes.map(c=>[c.line,c.column]),[[1,8],[2,3]]);
  assert.deepEqual(repairSourceXml(r.text).changes,[]);
});
for(const [name,text] of [
  ['predefined and numeric references','<r>&amp;&gt;&lt;&apos;&quot;&#38;&#x26;</r>'],
  ['literal regions','<?p a&b?><r><!--A&B--><![CDATA[A&B]]></r>'],
  ['entity declarations','<!DOCTYPE r [<!ENTITY q "ok">]><r>&q;</r>'],
  ['no fabricated closing tags','<r><x></r>'],
])test(name,()=>assert.deepEqual(repairSourceXml(text),{text,changes:[]}));
test('illegal controls never concatenate numeric fragments',()=>{
  assert.equal(repairSourceXml('<r>12\x003\t4</r>').text,'<r>12 3\t4</r>');
});
test('preamble removal preserves source coordinates',()=>{
  const r=repairSourceXml('log\n<?xml version="1.0"?>\n<r>A&B</r>');
  assert.ok(r.text.startsWith('<?xml'));
  assert.equal(r.changes[1].line,3);
});
test('empty batch entry cannot discard another valid source',async()=>{
  const file=new File(['<PSI116/>'],'a.xml');
  const {rows,rejected}=await sourceRows([new File([],'empty.xml'),file],{});
  assert.equal(rows[0].sourceFile,file);
  assert.equal(rejected.length,1);
});
test('only independently matched mass and original field bypass force conversion',()=>{
  const rawAttributes={'PIPETOOLS-COMPONENT-MASS-KG':38,'CII-ORIGINAL-RIGID-FIELD':380,'CII-ORIGINAL-WEIGHT-SCALE':10};
  assert.equal(useSourceMassKg({rawAttributes},38),true);
  assert.ok(useSourceMassKg({rawAttributes:{...rawAttributes,"PIPETOOLS-COMPONENT-MASS-KG":38.00000000000001}},38));
  assert.equal(useSourceMassKg({rawAttributes},37),false);
  assert.equal(useSourceMassKg({},38),false);
  rawAttributes['CII-ORIGINAL-WEIGHT-SCALE']=1;
  assert.equal(useSourceMassKg({rawAttributes},38),false);
});
