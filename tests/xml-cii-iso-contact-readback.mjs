// Run with PipeComponentData checkout, staged FirstpassXML CII, restraint audit and UXML paths.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {buildIsoDrawDownload} from '../v045/tabs/xml-cii-2019-standalone/xml-cii-iso-download.js';

const [root,cii,audit,uxml]=process.argv.slice(2);
const {fromIsoUxmlXml,parseIsoUxmlGraph}=await import(pathToFileURL(resolve(root,'src/iso3d/isoUxmlParser.js')));
const read=f=>readFileSync(f,'utf8');
const records=JSON.parse(read(audit)).records;
const ciiText=read(cii), raw=read(uxml);
const graph=parseIsoUxmlGraph(raw), doc=fromIsoUxmlXml(raw);
assert.deepEqual(doc.importWarnings??[],[]);
const contacts=(d,tag)=>d.nodes.filter(n=>n.meta?.isoSupport?.supportLabel===tag);
for(const tag of ['PS-12171','PS-12166']){
  const nodes=contacts(doc,tag);
  assert.equal(nodes.length,1);
  const {isoSupport,contacts:rows}=nodes[0].meta;
  const stop=tag==='PS-12166';
  assert.equal(isoSupport.preset,stop?'REST_STOP':'REST');
  assert.equal(rows.length,stop?3:1);
  const vertical=rows.filter(r=>r.axis==='z');
  assert.equal(vertical.length,1);
  const [rest]=vertical;
  assert.equal(rest.sign,1);
  assert.equal(rest.frictionCoefficient,0.3);
  const sources=graph.components.find(c=>c.id===tag).rawAttributes['XML-RIGID-CONTACT-SOURCES'];
  const gaps=sources.filter(r=>r.slot.kind==='REST').map(r=>r.gapMm);
  assert.deepEqual(gaps,[0,10]);
  // Feasible rigid motion only. No inference about post-contact spring forces.
  for(const dz of [-11,-10,-1,0,1,10]){
    assert.equal(gaps.every(g=>dz>=-g),dz>=-rest.gapMm);
  }
  if(stop){
    const axial=rows.filter(r=>r.axis==='x');
    assert.deepEqual(axial.map(r=>r.sign).sort(),[-1,1]);
    for(const dx of [-11,-10,0,10,11])assert.equal(axial.every(r=>dx*r.sign>=-r.gapMm),Math.abs(dx)<=10);
  }
  console.log(tag,isoSupport.preset,'PASS',JSON.stringify(rows));
  for(const [reason,change] of Object.entries({
    status:r=>r.status='FAILED', axis:r=>r.observed.direction[1]=-1, gap:r=>r.observed.gap=0,
    stiffness:r=>r.observed.stiffness=5, friction:r=>r.observed.friction=0,
    owner:r=>r.source.member.fields.OWNER+='x', position:r=>r.source.member.fields.POS.x++,
    host:r=>r.observed.elements[0].index++, missing:r=>delete r.source.member.fields.REF,
    shoe:r=>r.source.member.fields.CMPSUPTYPE='REST', duplicate:(r,list)=>list.push(r)
  })){
    const list=structuredClone(records.filter(r=>r.target.nodeName===tag));
    const shoe=list.find(r=>r.observed?.typeCode===14&&r.observed.gap===10);
    change(shoe,list);
    const file=buildIsoDrawDownload({ciiText,isoWeightScale:10,restraintAudit:{records:list}});
    assert.ok(file.axes>0 && file.warnings.some(w=>w.code==='ISO_MULTIPLE_RESTS'&&w.message.startsWith(tag)));
    assert.equal(parseIsoUxmlGraph(file.text).components.find(c=>c.id===tag).rawAttributes['XML-RIGID-CONTACT-SOURCES'],undefined);
    console.log(tag,reason,'retained both with warning');
  }
}
const elbows=graph.components.filter(c=>c.type==='ELBOW'&&c.rawAttributes['XML-STAGED-ELBOW']?.section);
for (const c of elbows)assert.equal(c.derived.engineeringGeometry.wallThicknessMm,c.rawAttributes['XML-STAGED-ELBOW'].section.elbowMm);
const transition=elbows.find(c=>c.rawAttributes['CII-TO-NODE']===1430);
assert.equal(transition.derived.engineeringGeometry.wallThicknessMm,10.97);
assert.equal(transition.rawAttributes['XML-STAGED-ELBOW'].section.pipeMm,7.11);
console.log('PASS section transition',transition.id);
