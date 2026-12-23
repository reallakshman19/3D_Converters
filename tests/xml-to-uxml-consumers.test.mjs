// Real consumer modules, not mocks. Set the root of each exact checkout to run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { convertPsi116ToUxml } from '../converters/xml-to-uxml/convert.js';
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
