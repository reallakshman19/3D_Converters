import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {convertCiiTextToUxml} from '../converters/uxml-cii/cii-to-uxml.js';
import {proposeRepairs} from '../converters/xml-to-uxml/repair-candidates.js';
import {applyRepairs} from '../converters/xml-to-uxml/repair-transaction.js';
import {toUxmlXml} from '../converters/uxml-cii/uxml-writer.js';
import {fromUxmlXml} from '../vendor/from-uxml-xml.js';

function load(name) {
  const text=readFileSync(new URL('./fixtures/uxml-cii/'+name,import.meta.url),'latin1');
  const result=convertCiiTextToUxml(text,{isoDrawReview:true});
  assert.equal(result.releaseBlocked,false);
  return result.doc;
}

test('BM2 540→550 expands. Large-first port is 550, source direction survives',()=>{
  const doc=load('BM2.step10.cii');
  const c=doc.components.find(c=>c.type==='REDUCER' && c.rawAttributes['CII-FROM-NODE']===540);
  assert.equal(c.rawAttributes['CII-TO-NODE'],550);
  const ids=doc.anchors.filter(a=>a.componentId===c.id).map(a=>a.meta.ciiStationId);
  assert.deepEqual(ids,['550','540']);
  const graph=fromUxmlXml(toUxmlXml(doc));
  const anchors=new Map(graph.anchors.map(a=>[a.id,a]));
  const ports=new Map(graph.ports.map(p=>[p.id,p]));
  for (const p of graph.ports) {
    const peer=ports.get(p.connectsTo);
    if (peer) assert.equal(anchors.get(p.anchorId).meta.ciiStationId,anchors.get(peer.anchorId).meta.ciiStationId,p.id);
  }
});

test('7 mm gap is inclusive, reviewed, reversible and independent of the CII IDs',()=>{
  const doc=load('facing-7mm.cii'),original=toUxmlXml(doc);
  assert.equal(proposeRepairs(doc,6.99).candidates.length,0);
  const plan=proposeRepairs(doc,7);
  assert.equal(plan.before.networkCount,2);
  const [pair]=plan.candidates;
  assert.equal(pair.eligible,true);
  const moved=applyRepairs(doc,7,[pair.id]);
  assert.equal(moved.after.networkCount,1);
  assert.equal(toUxmlXml(doc),original);
  const anchor=moved.doc.anchors.find(a=>a.id===pair.moveAnchorId);
  assert.notEqual(anchor.meta.originalCiiStationId,anchor.meta.ciiStationId);
  assert.equal(moved.doc.header.reviewKind,'USER_REPAIR');
  doc.components[1].rawAttributes['CII-MATERIAL-NUMBER']=99;
  assert.equal(proposeRepairs(doc,7).candidates[0].eligible,false);
});
