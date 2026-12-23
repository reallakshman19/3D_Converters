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

const plantCases=[
  {path:'Benchmarks/WSW-2-RE-AFC.xml',saNodes:138,saSegments:137,pcNodes:137,pcSegments:136,bends:5},
  {path:'Benchmarks/1885Sjson/FirstpassXML',saNodes:117,saSegments:95,pcNodes:106,pcSegments:84,bends:11},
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
  });
  test('PipeComponentData actual intake: '+fixture.path+' geometry review, all qualified arcs',{skip:!pcd&&'Set PIPE_COMPONENT_DATA_ROOT'},async()=>{
    const {fromIsoUxmlXml}=await imp(pcd,'src/iso3d/isoUxmlParser.js');const x=fromIsoUxmlXml(uxml);
    const bends=x.segments.filter(s=>s.type==='ELBOW');
    assert.deepEqual([x.nodes.length,x.segments.length,bends.length],[fixture.pcNodes,fixture.pcSegments,fixture.bends]);
    assert.ok(bends.every(s=>s.meta.arc&&Number.isFinite(s.meta.arc.sweepRad)));
    assert.ok(x.segments.every(s=>!(s.thickness>0)));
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
