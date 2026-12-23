// Independent source-record witnesses for the 1885 condensed stream.
// The companion XML files are test oracles, never runtime dependencies.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {convertPsi116ToUxml} from '../converters/xml-to-uxml/convert.js';
import {geometryReview} from '../converters/xml-to-uxml/review.js';
import {auditRepairTopology} from '../converters/xml-to-uxml/repair-topology.js';
import {readSource,distance,num,same} from '../converters/xml-to-uxml/source.js';
import {carrierPair} from '../converters/xml-to-uxml/carriers.js';

const file=name=>readFileSync(new URL('../Benchmarks/1885Sjson/'+name,import.meta.url),'utf8');
const source=file('FirstpassXML'),original=readSource(source);
const companion=readSource(file('EnrichedSjsonbasedXML')).branches.flatMap(b=>b.rows);
const expected=readSource(file('ExpectedXML')).branches.flatMap(b=>b.rows);
const convert=x=>convertPsi116ToUxml(x,{sha256:createHash('sha256').update(x).digest('hex')});
const r=convert(source),doc=geometryReview(r);
const rows=original.branches.flatMap(b=>b.rows);
const coords=a=>[a.point.x,a.point.y,a.point.z];
const anchors=c=>c.anchorIds.map(id=>doc.anchors.find(a=>a.id===id));
const at=(c,role)=>coords(anchors(c).find(a=>a.role===role));
const vector=(a,b)=>b.map((v,i)=>v-a[i]);

test('1885 is one connected tree; every paired source carrier remains covered without duplicate spans',()=>{
  assert.ok(doc);
  assert.deepEqual(auditRepairTopology(doc),{networkCount:1,routeNodes:160,freeEnds:7,orphanComponents:[],missingEndpoints:[],selfLoops:[]});
  assert.equal(doc.header.analysisRelease,'BLOCKED');
  assert.equal(doc.sources[0].sourceText,source);
  let count=0;
  for(const branch of original.branches)for(let i=0;i<branch.rows.length;i++){
    if(!carrierPair(branch.rows,i))continue;
    const a=branch.rows[i],b=branch.rows[i+1];
    const owners=doc.components.filter(c=>c.rawAttributes['PSI116-EXPLICIT-CARRIER']===a.ref||
      c.type==='VALVE'&&[a.key,b.key].every(k=>c.rawAttributes['PSI116-RECORD-KEYS'].includes(k)));
    assert.ok(owners.length,a.ref);
    const spans=doc.segments.filter(s=>owners.some(c=>s.componentId===c.id));
    assert.ok(Math.abs(spans.reduce((n,s)=>n+s.length,0)-distance(a.p,b.p))<1e-6,a.ref);
    count++;
  }
  assert.equal(count,43);
  assert.ok(!r.diagnostics.some(d=>['FINITE_SPAN_OVERLAP','UNWITNESSED_INTERIOR_CONNECTION','UNWITNESSED_NEAR_NODES','PORT_DEGREE_UNSUPPORTED'].includes(d.code)));
});
test('all 14 elbow and four reducer face pairs agree with independent staged XML port records',()=>{
  for(const [type,short,count] of [['ELBOW','ELBO',14],['REDUCER','REDU',4]]){
    const components=doc.components.filter(c=>c.type===type);
    assert.equal(components.length,count);
    for(const c of components){
      const p=companion.filter(x=>x.ref===c.refNo&&x.type===short);
      assert.equal(p.length,2,c.refNo);
      const actual=['EP1','EP2'].map(role=>at(c,role));
      assert.ok(p.every(row=>actual.some(q=>distance(row.p,q)<1e-6)),c.refNo);
      if(type==='ELBOW'){
        const cp=at(c,'CP'),radius=c.rawAttributes['BEND-RADIUS-MM'];
        assert.ok(actual.every(q=>Math.abs(distance(q,cp)-radius)<1e-6),c.refNo);
      }
    }
  }
});
test('tee and olet geometry independently agrees with original port evidence, including shifted expected-coordinate frame',()=>{
  const tees=doc.components.filter(c=>c.type==='TEE');assert.equal(tees.length,3);
  for(const c of tees){
    const p=companion.filter(x=>x.ref===c.refNo&&x.type==='TEE');
    assert.equal(p.length,2,c.refNo);
    const actual=['EP1','EP2','BP'].map(role=>at(c,role)),cp=at(c,'CP');
    assert.ok(p.every(row=>actual.some(q=>same(q,row.p))),c.refNo);
    const radii=actual.map(q=>distance(cp,q));
    assert.ok(radii.every(d=>Math.abs(d-radii[0])<1e-6));
    const oracle=expected.filter(x=>x.ref===c.refNo&&['TEE','RIGID'].includes(x.type));
    if(oracle.length){
      const zero=oracle.find(x=>x.endpoint===0),ends=oracle.filter(x=>[1,2,3].includes(x.endpoint));
      assert.equal(ends.length,3,c.refNo);
      // The companion traversal sometimes labels a turn as the main run.
      // Compare all physical arms, not the old traversal's BP label.
      assert.ok(ends.every(end=>actual.some(q=>distance(vector(cp,q),vector(zero.p,end.p))<0.01)),c.refNo);
    }
  }
  const olets=doc.components.filter(c=>c.type==='OLET');assert.equal(olets.length,2);
  for(const c of olets){
    // Component ref may be the witnessed smaller branch; original header
    // occurrence is always preserved in source record keys.
    const ref=rows.find(x=>x.type==='OLET'&&c.rawAttributes['PSI116-RECORD-KEYS'].includes(x.key)).ref;
    const oracle=expected.filter(x=>x.ref===ref&&x.type==='OLET');
    assert.ok(distance(vector(at(c,'CP'),at(c,'EP2')),vector(oracle.find(x=>x.endpoint===0).p,oracle.find(x=>x.endpoint===3).p))<0.01,ref);
  }
});
test('recovered inline mass belongs only to the original fitting, terminal omissions stay flagged',()=>{
  const inline=doc.components.filter(c=>c.rawAttributes['PSI116-CONDENSED-MASS-OWNER']);
  assert.equal(inline.length,50);
  for(const c of inline){
    const owner=rows.find(x=>x.key===c.rawAttributes['PSI116-CONDENSED-MASS-OWNER']);
    assert.equal(c.refNo,owner.ref);
    assert.equal(c.rawAttributes.WEIGHT,num(owner.node,'Weight'));
  }
  assert.equal(r.diagnostics.filter(d=>d.code==='INCOMPLETE_COMPONENT_PORTS').length,7);
  assert.equal(r.diagnostics.filter(d=>d.code==='CONDENSED_OLET_HEADER_ONLY').length,8);
  assert.equal(r.diagnostics.filter(d=>d.code==='CONDENSED_ANGLE_VALVE_CHORD').length,1);
});
test('a changed terminal radius cannot force a source connection; no proximity repair of an unsupported elbow',()=>{
  const bad=source.replace(/(<NodeNumber>1550<\/NodeNumber>[\s\S]*?<BendRadius>)229(<\/BendRadius>)/,(m,a,b)=>a+'230'+b);
  assert.notEqual(bad,source);
  const invalid=convert(bad);
  assert.equal(invalid.releaseBlocked,true);
  assert.equal(invalid.summary.elbows,13);
  assert.ok(invalid.diagnostics.some(d=>d.code==='INCOMPLETE_COMPONENT_PORTS'&&d.sourceRecords.some(k=>k.includes(':N1550:'))));
  assert.ok(auditRepairTopology(invalid.doc).networkCount>1);
});
test('published runtime mirror uses the identical condensed geometry and support logic',()=>{
  for(const name of ['condensed.js','condensed-fittings.js','condensed-junctions.js','convert.js','graph.js','review.js','repair-support-locations.js']){
    const read=prefix=>readFileSync(new URL('../'+prefix+'converters/xml-to-uxml/'+name,import.meta.url),'utf8');
    assert.equal(read(''),read('docs/'),name);
  }
});
