// Real consumer modules, not mocks. Set the root of each exact checkout to run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { convertPsi116ToUxml } from '../converters/xml-to-uxml/convert.js';
import { geometryReview } from '../converters/xml-to-uxml/review.js';
import { toUxmlXml } from '../converters/uxml-cii/uxml-writer.js';

const xml=readFileSync(new URL('./fixtures/uxml-golden-30/golden-30.xml',import.meta.url),'utf8');
const model=convertPsi116ToUxml(xml,{sourceName:'golden-30.xml',sha256:createHash('sha256').update(xml).digest('hex')});
assert.equal(model.releaseBlocked,false);
const out=toUxmlXml(model.doc);
const imp=(root,path)=>import(pathToFileURL(resolve(root,path)).href);
const sa=process.env.SIMPLIFIED_ANALYSIS_ROOT,pcd=process.env.PIPE_COMPONENT_DATA_ROOT;
test('Simplified_Analysis actual 3D Calc UXML intake: nodes, spans, all three source tangent pairs', {skip:!sa&&'Set SIMPLIFIED_ANALYSIS_ROOT'},async()=>{
  const {prepareSourceImport}=await imp(sa,'src/core/geometry/adapters/prepareSourceImport.js');
  const result=prepareSourceImport('uxml',out);
  assert.equal(Object.keys(result.nodes).length,60);
  assert.equal(result.segments.length,58);
  const bends=Object.values(result.nodes).flatMap(n=>n.meta?.uxmlElbows??[]);
  assert.equal(bends.length,3);
  assert.deepEqual(bends[0].tangents,[[7695,0,0],[8000,0,305]]);
  assert.ok(bends.every(b=>b.corner.every(Number.isFinite)&&b.tangents.length===2));
  assert.equal(bends[0].process.pressure_MPa,1.5);
  assert.match(JSON.stringify(result.diagnostics),/guide lateral gap/);
  console.log('SA import:',Object.keys(result.nodes).length,result.segments.length,bends.length,'source elbow pairs');
});
test('PipeComponentData actual 3D ISO Draw UXML intake: anchors, spans, three formed arcs', {skip:!pcd&&'Set PIPE_COMPONENT_DATA_ROOT'},async()=>{
  const {fromIsoUxmlXml}=await imp(pcd,'src/iso3d/isoUxmlParser.js');
  const result=fromIsoUxmlXml(out);
  assert.equal(result.nodes.length,63);
  assert.equal(result.segments.length,61);
  const bends=result.segments.filter(s=>s.type==='ELBOW');
  assert.equal(bends.length,3);
  assert.ok(bends.every(s=>s.meta.arc&&Math.abs(s.meta.arc.sweepRad-Math.PI/2)<1e-8));
  assert.equal(result.segments.find(s=>s.type==='OLET').diameter,60.3);
  assert.match(JSON.stringify(result.importWarnings),/explicit mapping|not applied/);
  console.log('PCD import:',result.nodes.length,result.segments.length,bends.length,'formed arcs');
});

// Independent connected-component traversal of the actual consumer's node IDs.
function graphCensus(nodes,segments,start,end){
  const adj=new Map(nodes.map(id=>[String(id),new Set()]));
  for(const s of segments){
    const a=String(start(s)),b=String(end(s));
    assert.ok(adj.has(a)&&adj.has(b)&&a!==b,'Every imported span must have two valid endpoints');
    adj.get(a).add(b);adj.get(b).add(a);
  }
  const visited=new Set();let networks=0;
  for(const id of adj.keys()){
    if(visited.has(id))continue;
    networks++;const queue=[id];visited.add(id);
    for(let i=0;i<queue.length;i++)for(const next of adj.get(queue[i]))if(!visited.has(next)){visited.add(next);queue.push(next);}
  }
  return {networks,orphans:[...adj.values()].filter(n=>!n.size).length,freeEnds:[...adj.values()].filter(n=>n.size===1).length};
}
const plantCases=[
  {path:'Benchmarks/WSW-2-RE-AFC.xml',saNodes:138,saSegments:137,pcNodes:137,pcSegments:136,bends:5},
  {path:'Benchmarks/1885Sjson/FirstpassXML',saNodes:160,saSegments:159,pcNodes:146,pcSegments:145,bends:14},
];
for(const fixture of plantCases){
  const source=readFileSync(new URL('../'+fixture.path,import.meta.url),'utf8');
  const result=convertPsi116ToUxml(source,{sourceName:fixture.path,sha256:createHash('sha256').update(source).digest('hex')});
  assert.equal(result.releaseBlocked,true);
  const review=geometryReview(result);assert.ok(review);
  const uxml=toUxmlXml(review);
  test('Simplified_Analysis actual intake: '+fixture.path+' geometry review, no positive working wall',{skip:!sa&&'Set SIMPLIFIED_ANALYSIS_ROOT'},async()=>{
    const {prepareSourceImport}=await imp(sa,'src/core/geometry/adapters/prepareSourceImport.js');
    const x=prepareSourceImport('uxml',uxml),bends=Object.values(x.nodes).flatMap(n=>n.meta?.uxmlElbows??[]);
    assert.deepEqual([Object.keys(x.nodes).length,x.segments.length,bends.length],[fixture.saNodes,fixture.saSegments,fixture.bends]);
    assert.ok(x.segments.every(s=>!(s.properties.wall_mm>0)));
    if(fixture.path.includes('1885'))assert.deepEqual(graphCensus(Object.keys(x.nodes),x.segments,s=>s.startNode,s=>s.endNode),{networks:1,orphans:0,freeEnds:7});
  });
  test('PipeComponentData actual intake: '+fixture.path+' geometry review, all qualified arcs',{skip:!pcd&&'Set PIPE_COMPONENT_DATA_ROOT'},async()=>{
    const {fromIsoUxmlXml}=await imp(pcd,'src/iso3d/isoUxmlParser.js');const x=fromIsoUxmlXml(uxml);
    const bends=x.segments.filter(s=>s.type==='ELBOW');
    assert.deepEqual([x.nodes.length,x.segments.length,bends.length],[fixture.pcNodes,fixture.pcSegments,fixture.bends]);
    assert.ok(bends.every(s=>s.meta.arc&&Number.isFinite(s.meta.arc.sweepRad)));
    assert.ok(x.segments.every(s=>!(s.thickness>0)));
    if(fixture.path.includes('1885'))assert.deepEqual(graphCensus(x.nodes.map(n=>n.id),x.segments,s=>s.startNodeId,s=>s.endNodeId),{networks:1,orphans:0,freeEnds:7});
  });
}
// A larger complete synthetic benchmark, many independent instances of the
// independently checked GOLDEN-30 geometry. No plant-qualification claim.
test('scaled GOLDEN-30: 20 disjoint complete instances retain 60 elbows in both actual importers',{skip:(!sa||!pcd)&&'Set both consumer roots'},async()=>{
  const match=xml.match(/<Pipe>[\s\S]*?<\/Pipe>/),copies=[];
  for(let i=0;i<20;i++)copies.push(match[0].replace(/<NodeNumber>(\d+)<\/NodeNumber>/g,(_,n)=>'<NodeNumber>'+(Number(n)+10000*i)+'</NodeNumber>').replace(/<Position>([^<]+)<\/Position>/g,(_,p)=>{const a=p.trim().split(/\s+/).map(Number);a[0]+=50000*i;return '<Position>'+a.join(' ')+'</Position>';}).replace(/<Branchname>([^<]+)/g,(_,v)=>'<Branchname>'+v+'-COPY-'+i));
  const source=xml.replace(match[0],copies.join('\n'));
  const r=convertPsi116ToUxml(source,{sha256:createHash('sha256').update(source).digest('hex')});assert.equal(r.releaseBlocked,false,JSON.stringify(r.diagnostics.filter(d=>d.severity==='error')));
  assert.deepEqual([r.summary.components,r.summary.anchors,r.summary.segments,r.summary.elbows],[1180,2500,1120,60]);
  const data=toUxmlXml(r.doc);const {prepareSourceImport}=await imp(sa,'src/core/geometry/adapters/prepareSourceImport.js');
  const {fromIsoUxmlXml}=await imp(pcd,'src/iso3d/isoUxmlParser.js');const a=prepareSourceImport('uxml',data),b=fromIsoUxmlXml(data);
  assert.deepEqual([Object.keys(a.nodes).length,a.segments.length,Object.values(a.nodes).flatMap(n=>n.meta?.uxmlElbows??[]).length],[1200,1160,60]);
  assert.deepEqual([b.nodes.length,b.segments.length,b.segments.filter(s=>s.type==='ELBOW'&&s.meta.arc).length],[1260,1220,60]);
});
