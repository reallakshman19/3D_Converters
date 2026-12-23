// Run against an actual PipeComponentData checkout and paired Run downloads.
// node tests/xml-cii-iso-draw-readback.mjs /path/to/PipeComponentData file.cii file.uxml 10
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readCii} from '../converters/uxml-cii/cii-reader.js';

const [root,cii,uxml,scaleArg]=process.argv.slice(2);
const scale=Number(scaleArg);
assert.ok(root && cii && uxml && [1,10].includes(scale),'Supply checkout, CII, UXML and run scale (1 or 10).');
const load=name=>import(pathToFileURL(resolve(root,'src/iso3d',name)).href);
const {fromIsoUxmlXml,parseIsoUxmlGraph}=await load('isoUxmlParser.js');
const {resolveIsoSourceRigids}=await load('isoSourceRigid.js');
const model=readCii(readFileSync(cii,'utf8')), raw=readFileSync(uxml,'utf8');
const graph=parseIsoUxmlGraph(raw),doc=fromIsoUxmlXml(raw);
const segments=resolveIsoSourceRigids(doc);
const nodes=new Map(doc.nodes.map(n=>[n.id,n]));
assert.ok(segments.length>0 && nodes.size>1);
assert.equal(graph.header.axes.stored.up,'+Z');
assert.equal(graph.units.coordinates,'MM');
for(const s of segments){
  assert.ok(nodes.has(s.startNodeId)&&nodes.has(s.endNodeId)&&s.startNodeId!==s.endNodeId);
}
const close=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-6,`${a} vs ${b}`);
const components=graph.components.filter(c=>c.rawAttributes['CII-ELEMENT-TYPE']==='RIGID');
assert.equal(components.length,model.rigids.length);
let restored=0;
const seen=new Set();
for(const c of components){
  const attrs=c.rawAttributes,edge=model.elements[attrs['CII-ELEMENT']-1];
  const index=edge.ptr.rigid-1;
  assert.ok(index>=0&&!seen.has(index));
  seen.add(index);
  const row=model.rigids[index];
  close(attrs['CII-ORIGINAL-RIGID-FIELD'],row.weightN);
  const imported=segments.filter(s=>s.meta?.sourceComponentId===c.id);
  assert.equal(imported.length,1);
  close(imported[0].meta.massKg,row.weightN/scale);
  const boundary=attrs['XML-RESTORED-BOUNDARY'];
  if(boundary){
    const node=nodes.get(imported[0].endNodeId);
    assert.equal(boundary.number,edge.to);
    assert.ok(Math.hypot(...[node.x,node.y,node.z].map((v,i)=>v-boundary.position[i]))<=0.02);
    restored++;
  }
}
const kg=segments.reduce((sum,s)=>sum+(s.meta?.massKg||0),0);
close(kg,model.rigids.reduce((sum,r)=>sum+r.weightN/scale,0));
console.log(uxml, 'PASS',nodes.size,'nodes',segments.length,'segments',kg,'kg',restored,'faces',doc.importWarnings?.length||0,'warnings');
