import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {convertPsi116ToUxml} from '../converters/xml-to-uxml/convert.js';
import {geometryReview} from '../converters/xml-to-uxml/review.js';
import {proposeRepairs} from '../converters/xml-to-uxml/repair-candidates.js';
import {auditRepairTopology} from '../converters/xml-to-uxml/repair-topology.js';
import {previewRepairs,applyRepairs} from '../converters/xml-to-uxml/repair-transaction.js';
import {toUxmlXml} from '../converters/uxml-cii/uxml-writer.js';
import {fromUxmlXml} from '../vendor/from-uxml-xml.js';

const tags=fields=>Object.entries(fields).map(([k,v])=>'<'+k+'>'+v+'</'+k+'>').join('');
function branch(name,start,end,n,wall=6.02){
  const node=(p,i)=>'<Node>'+tags({NodeNumber:n+i,ComponentType:'BRAN',Endpoint:i+1,Position:p.join(' '),
    ComponentRefNo:name+i,ConnectionType:'OPEN',OutsideDiameter:114.3,WallThickness:wall,Weight:0})+'</Node>';
  return '<Branch><Branchname>'+name+'</Branchname><MaterialNumber>1</MaterialNumber>'+node(start,0)+node(end,1)+'</Branch>';
}
function makeXml(branches){
  return '<PipeStressExport xmlns="http://aveva.com/pipeStress116.xsd"><Units>'+tags({DistanceUnits:'mm',BoreUnits:'mm',WallThicknessUnits:'mm',PressureUnits:'pascal',TemperatureUnits:'degC',WeightUnits:'kg',ForceUnits:'newton',FluidDensityUnits:'kg/m3'})+'</Units><Pipe>'+branches.join('')+'</Pipe></PipeStressExport>';
}
const branches=(delta=5,b=[2000,0,0],wall=6.02)=>[branch('RUN-A',[0,0,0],[1000,0,0],10),branch('RUN-B',[1000+delta,0,0],b,20,wall)];
function convert(xml){
  const result=convertPsi116ToUxml(xml,{sourceName:'repair.xml',sha256:createHash('sha256').update(xml).digest('hex')});
  assert.equal(result.releaseBlocked,false,JSON.stringify(result.diagnostics));return result.doc;
}
const doc=()=>convert(makeXml(branches()));
const selected=(d,tol=5)=>proposeRepairs(d,tol).candidates.filter(c=>c.eligible).map(c=>c.id);

test('exact 5 mm gap: scan and preview are immutable; apply joins reciprocal ports and preserves original source',()=>{
  const d=doc(),before=structuredClone(d);
  assert.equal(proposeRepairs(d,4.999).candidates.length,0);
  const plan=proposeRepairs(d,5);assert.deepEqual([plan.before.networkCount,plan.before.freeEnds,plan.candidates.length],[2,4,1]);
  const c=plan.candidates[0];assert.equal(c.eligible,true,c.reason);assert.equal(c.distanceMm,5);
  const p=previewRepairs(d,5,[c.id]);assert.deepEqual([p.after.networkCount,p.after.freeEnds,p.after.routeNodes],[1,2,3]);
  assert.deepEqual(d,before);
  const a=applyRepairs(d,5,[c.id]),parsed=fromUxmlXml(toUxmlXml(a.doc));
  assert.equal(parsed.header.analysisRelease,'BLOCKED');assert.equal(parsed.sources[0].sourceText,before.sources[0].sourceText);
  assert.deepEqual(parsed.segments.map(s=>s.length),[1000,1000]);
  assert.deepEqual(parsed.anchors.find(x=>x.id===c.moveAnchorId).repairOriginalPoint,{x:1005,y:0,z:0});
  assert.equal(parsed.ports.find(x=>x.id===c.movePortId).connectsTo,c.keepPortId);
  assert.equal(parsed.ports.find(x=>x.id===c.keepPortId).connectsTo,c.movePortId);
  assert.equal(parsed.components[1].rawAttributes['PSI116-REVIEW-SOURCE-SECTION'].wallThicknessMm,6.02);
  assert.ok(parsed.components.every(c=>c.derived.engineeringGeometry.wallThicknessMm===0));
  assert.deepEqual(d,before);
});
test('no stale, malformed, empty or duplicate selections; tolerance range preserved',()=>{
  const d=doc(),id=selected(d)[0];
  for(const bad of ['',null,-1,501,Infinity,'a'])assert.throws(()=>proposeRepairs(d,bad),/0 to 500/);
  for(const ids of [[],['forged'],[id,id]])assert.throws(()=>applyRepairs(d,5,ids));
  assert.throws(()=>applyRepairs(d,4,[id]),/no longer eligible/);
});
test('non-collinear, incompatible section, source gap, supported span and ambiguous candidates cannot be selected',()=>{
  const bent=convert(makeXml(branches(5,[2000,200,0])));
  assert.match(proposeRepairs(bent,5).candidates[0].reason,/collinear/);
  const wrong=convert(makeXml(branches(5,[2000,0,0],8)));
  assert.match(proposeRepairs(wrong,5).candidates[0].reason,/section/);
  const source=doc();source.diagnostics.push({severity:'error',code:'CARRIER_ROUTE_GAP',sourceRecords:[source.anchors[1].sourceRecordKey]});
  assert.match(proposeRepairs(source,5).candidates[0].reason,/source route/);
  const supported=doc();supported.supports.push({componentId:'s',hostCandidates:[{segmentId:supported.segments[1].id}]});
  assert.match(proposeRepairs(supported,5).candidates[0].reason,/supported span/);
  const ambiguous=convert(makeXml([...branches(),branch('RUN-C',[1000,4,0],[1000,1000,0],30)]));
  assert.ok(proposeRepairs(ambiguous,5).candidates.every(c=>!c.eligible&&/ambiguous/.test(c.reason)));
});
test('real 1885, WSW and GOLDEN topology census: no speculative repairs at 500 mm',()=>{
  for(const [path,networks,free] of [['Benchmarks/1885Sjson/FirstpassXML',22,44],['Benchmarks/WSW-2-RE-AFC.xml',1,9],['tests/fixtures/uxml-golden-30/golden-30.xml',2,7]]){
    const xml=readFileSync(new URL('../'+path,import.meta.url),'utf8');
    const r=convertPsi116ToUxml(xml,{sha256:createHash('sha256').update(xml).digest('hex')});
    const d=r.releaseBlocked?geometryReview(r):r.doc,a=auditRepairTopology(d);
    assert.deepEqual([a.networkCount,a.freeEnds,a.orphanComponents.length],[networks,free,0]);
    assert.equal(selected(d,500).length,0);
  }
});
test('actual downstream importers: one repaired network, two spans, source dimensions withheld', {skip:!process.env.SIMPLIFIED_ANALYSIS_ROOT||!process.env.PIPE_COMPONENT_DATA_ROOT},async()=>{
  const d=doc(),data=toUxmlXml(applyRepairs(d,5,selected(d)).doc);
  const load=(root,path)=>import(pathToFileURL(resolve(root,path)).href);
  const {prepareSourceImport}=await load(process.env.SIMPLIFIED_ANALYSIS_ROOT,'src/core/geometry/adapters/prepareSourceImport.js');
  const {fromIsoUxmlXml}=await load(process.env.PIPE_COMPONENT_DATA_ROOT,'src/iso3d/isoUxmlParser.js');
  const a=prepareSourceImport('uxml',data),b=fromIsoUxmlXml(data);
  assert.deepEqual([Object.keys(a.nodes).length,a.segments.length,b.nodes.length,b.segments.length],[3,2,3,2]);
  assert.equal(new Set(a.segments.flatMap(s=>[s.startNode,s.endNode])).size,3);
  assert.equal(new Set(b.segments.flatMap(s=>[s.startNodeId,s.endNodeId])).size,3);
  assert.ok(a.segments.every(s=>!(s.properties.wall_mm>0)));
  assert.ok(b.segments.every(s=>!(s.thickness>0)));
});
test('published root/docs repair runtime mirror is exact',()=>{
  for(const p of ['converters/xml-to-uxml/repair-topology.js','converters/xml-to-uxml/repair-candidates.js','converters/xml-to-uxml/repair-transaction.js',
    'tabs/model-converters/converters/uxml-repair-popup.js','tabs/model-converters/converters/uxml-repair-style.js','tabs/model-converters/converters/xml-to-uxml.js'])
    assert.equal(readFileSync(new URL('../'+p,import.meta.url),'utf8'),readFileSync(new URL('../docs/'+p,import.meta.url),'utf8'),p);
});
test('20 independent gap pairs: 40 networks to 20, no new orphan or missing references',()=>{
  const many=[];
  for(let i=0;i<20;i++){
    const x=10000*i;
    many.push(branch('RUN-A'+i,[x,0,0],[x+1000,0,0],100*i+10),branch('RUN-B'+i,[x+1005,0,0],[x+2000,0,0],100*i+20));
  }
  const d=convert(makeXml(many)),ids=selected(d);
  assert.equal(ids.length,20);
  const p=applyRepairs(d,5,ids);
  assert.deepEqual([p.before.networkCount,p.before.freeEnds,p.after.networkCount,p.after.freeEnds,p.after.routeNodes],[40,80,20,40,60]);
  assert.deepEqual([p.after.orphanComponents,p.after.missingEndpoints,p.after.selfLoops],[[],[],[]]);
});
test('one network cannot take part in two simultaneous selected repairs',()=>{
  const d=convert(makeXml([...branches(),branch('RUN-C',[2005,0,0],[3000,0,0],30)]));
  const ids=selected(d);assert.equal(ids.length,2);
  assert.throws(()=>previewRepairs(d,5,ids),/at most one connection per existing network/);
});
