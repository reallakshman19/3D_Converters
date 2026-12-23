import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {installWeightBasisXmlDom} from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import {originalRigidSpans, withPlainPipe} from '../v045/tabs/xml-cii-2019-standalone/xml-cii-plain-pipe.js';
import {runWeightEnds} from '../v045/converters/xml-cii2019-core/run-weight-ends.js';

installWeightBasisXmlDom(globalThis);
const input = name => readFileSync(new URL('../Benchmarks/'+name, import.meta.url),'utf8');
const original = input('1885Sjson/FirstpassXML');
const protectedPairs = [[130,160,51234],[640,670,51282],[1900,1930,51462],[2070,2100,51472]];
const read = (n,k) => n.getElementsByTagName(k)[0]?.textContent?.trim() || '';
const number = n => Number(read(n,'NodeNumber'));

test('unprepared FirstpassXML retains all four original flange and gasket references',()=>{
  const spans = originalRigidSpans(original);
  for (const [a,b,part] of protectedPairs) {
    const found = spans.filter(s=>s.start===a && s.end===b);
    assert.equal(found.length,1);
    assert.ok(found[0].parts.includes('FLAN 1006649732/'+part));
    assert.match(found[0].parts,/GASK/);
    assert.equal(found[0].from.length,3);
    assert.equal(found[0].to.length,3);
    assert.equal(Object.hasOwn(found[0],'weight'),false);
  }
});

test('review does not suppress these four spans as plain pipe',()=>{
  const doc = new DOMParser().parseFromString(original,'application/xml');
  const occupied = [], plain = [];
  for(const b of doc.getElementsByTagName('Branch')){
    const review = runWeightEnds(b.getElementsByTagName('Node'),read);
    occupied.push(...review.occupied.map(s=>s.end.number));
    plain.push(...[...review.plain].map(number));
  }
  for (const [,end] of protectedPairs) {
    assert.ok(occupied.includes(end));
    assert.ok(!plain.includes(end));
  }
});

test('EF-05 genuine gaps do not acquire original component evidence',()=>{
  const spans=originalRigidSpans(input('EF-05-PRO.TEST.xml'));
  for(const start of [30,1040,1630,2240,2840,3380,3480,3590,3880,4220,4890,5480,6120,6780,7150,7830])
    assert.ok(!spans.some(s=>s.start===start),String(start));
});

test('a switched-off Run is untouched and an enabled Run replaces stale evidence',()=>{
  const job={supportConfigJson:JSON.stringify({originalRigidSpans:[{parts:'stale'}]})};
  assert.equal(withPlainPipe(job,original,original,{plainPipeAsPipe:false}),job);
  const result=withPlainPipe(job,original,original,{plainPipeAsPipe:true});
  const spans=JSON.parse(result.supportConfigJson).originalRigidSpans;
  assert.deepEqual(spans,originalRigidSpans(original));
});

test('flat PSI export is wrapped once without changing any original node',async()=>{
  const {normalizePsiSpelling}=await import('../v045/tabs/xml-cii-2019-standalone/xml-cii-input-variants.js');
  const flat=readFileSync(new URL('./fixtures/xml-cii-p2810042-c02-witness.xml',import.meta.url),'utf8');
  const fixed=normalizePsiSpelling(flat);
  assert.match(fixed.changes.join(),/missing Pipe container for 5 branches/);
  const values=text=>[...new DOMParser().parseFromString(text,'application/xml').getElementsByTagName('Node')]
    .map(n=>[number(n),read(n,'ComponentRefNo'),read(n,'Position'),read(n,'Weight')]);
  assert.deepEqual(values(fixed.source),values(flat));
  assert.deepEqual(normalizePsiSpelling(fixed.source).changes,[]);
});

test('combined PSI compares each repeated branch to its own node and rejects a wrong node',async()=>{
  const {createStandaloneRunParityEvidence}=await import('../v045/tabs/xml-cii-2019-standalone/xml-cii-run-parity-evidence.js');
  const xmlText=readFileSync(new URL('../agents/evidence/WIP-781-OUTPUT-CUSTODY-20261001/mode-b-combined.xml',import.meta.url),'utf8');
  const branches=[...new DOMParser().parseFromString(xmlText,'application/xml').getElementsByTagName('Branch')];
  const branchName=read(branches[0],'Branchname');
  const copies=branches.filter(b=>read(b,'Branchname')===branchName);
  assert.equal(copies.length,2);
  const entries=copies.map((branch,branchOccurrence)=>{
    const nodes=[...branch.getElementsByTagName('Node')];
    const nodeOrdinal=nodes.findIndex(n=>number(n)>0);
    const node=nodes[nodeOrdinal];
    return {scope:'node',branchName,branchOccurrence,nodeOrdinal,nodeNumber:read(node,'NodeNumber'),
      field:'position',path:['Position'],expected:read(node,'Position')};
  });
  assert.notEqual(entries[0].nodeNumber,entries[1].nodeNumber);
  const check=()=>createStandaloneRunParityEvidence({xmlText,expectedEntries:entries});
  assert.equal(check().ok,true);
  entries[1].nodeNumber=entries[0].nodeNumber;
  assert.equal(check().ok,false);
});
