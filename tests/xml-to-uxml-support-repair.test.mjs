import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {convertPsi116ToUxml} from '../converters/xml-to-uxml/convert.js';
import {geometryReview} from '../converters/xml-to-uxml/review.js';
import {proposeSupportLocations,LOCATION_HINT} from '../converters/xml-to-uxml/repair-support-locations.js';
import {previewRepairs,applyRepairs} from '../converters/xml-to-uxml/repair-transaction.js';
import {toUxmlXml} from '../converters/uxml-cii/uxml-writer.js';
import {fromUxmlXml} from '../vendor/from-uxml-xml.js';
import {run} from '../tabs/model-converters/converters/xml-to-uxml.js';

const tags=fields=>Object.entries(fields).map(([k,v])=>'<'+k+'>'+v+'</'+k+'>').join('');
const node=(n,type,ep,p,ref,extra={},rest='')=>'<Node>'+tags({NodeNumber:n,ComponentType:type,Endpoint:ep,Position:p.join(' '),ComponentRefNo:ref,
  OutsideDiameter:114.3,WallThickness:6.02,Weight:0,...extra})+rest+'</Node>';
const rest='<Restraint><Type>+Y</Type><Gap>0</Gap><Stiffness>0</Stiffness><Friction>0</Friction></Restraint>';
const carrier=(n,a,b,ref)=>[node(n,'PIPE',1,a,ref),node(n+1,'PIPE',2,b,ref)];
const attachment=(n,p,r=rest,extra={})=>node(n,'ATTA',1,p,'support'+n,{ConnectionType:'SUPPORT',...extra},r);
const branch=(name,rows)=>'<Branch><Branchname>'+name+'</Branchname><MaterialNumber>1</MaterialNumber>'+rows.join('')+'</Branch>';
const xml=branches=>'<PipeStressExport xmlns="http://aveva.com/pipeStress116.xsd"><Units>'+tags({DistanceUnits:'mm',BoreUnits:'mm',WallThicknessUnits:'mm',PressureUnits:'pascal',TemperatureUnits:'degC',WeightUnits:'kg',ForceUnits:'newton',FluidDensityUnits:'kg/m3'})+'</Units><Pipe>'+branches.join('')+'</Pipe></PipeStressExport>';
const make=(p=[400,3,0],r=rest,extra={})=>xml([branch('RUN',[...carrier(10,[0,0,0],[1000,0,0],'pipe1'),attachment(30,p,r,extra)])]);
const convert=source=>{
  const r=convertPsi116ToUxml(source,{sha256:createHash('sha256').update(source).digest('hex')});
  const d=r.releaseBlocked?geometryReview(r):r.doc;assert.ok(d,JSON.stringify(r.diagnostics));return d;
};
const pick=(d,tol=5)=>proposeSupportLocations(d,tol).candidates.filter(c=>c.eligible).map(c=>c.id);
const apply=(d,tol=5)=>applyRepairs(d,5,[],{ids:pick(d,tol),toleranceMm:tol});
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('3 mm support offset: explicit selection projects to finite host and preserves all real source restraint inputs',()=>{
  const source=make(),d=convert(source),snapshot=structuredClone(d);
  assert.equal(d.supports.length,0);assert.equal(pick(d,2.99).length,0);
  const p=proposeSupportLocations(d,3),c=p.candidates[0];assert.equal(c.status,'restraint');assert.equal(c.distanceMm,3);
  assert.deepEqual(c.targetPoint,[400,0,0]);assert.equal(c.stationMm,400);
  const preview=previewRepairs(d,5,[],{ids:[c.id],toleranceMm:3});
  assert.equal(preview.supportRepair.after.activeSupports,1);assert.deepEqual(d,snapshot);
  assert.deepEqual(preview.before,preview.after);
  const result=fromUxmlXml(toUxmlXml(apply(d,3).doc)),s=result.supports[0],a=result.anchors.find(x=>x.id===s.supportAnchorId);
  assert.deepEqual(a.point,{x:400,y:0,z:0});assert.deepEqual(a.repairOriginalPoint,{x:400,y:3,z:0});
  assert.equal(s.restraint.kind,'REST');assert.equal(s.restraint.gap,0);assert.equal(s.restraint.stiffness,null);
  assert.equal(s.restraint.frictionCoefficient,0);assert.equal(s.hostCandidates[0].stationMm,400);assert.equal(s.hostCandidates[0].distanceMm,0);
  assert.equal(result.sources[0].sourceText,source);assert.equal(result.header.analysisRelease,'BLOCKED');assert.deepEqual(d,snapshot);
  assert.equal(proposeSupportLocations(result,5).summary.located,1);
});
test('unresolved restraint properties produce location-only hint, no support component or active restraint',()=>{
  const d=convert(make([400,3,0],'<Restraint><Type>+Y</Type></Restraint>')),c=proposeSupportLocations(d,5).candidates[0];
  assert.equal(c.status,'location-only');assert.equal(c.eligible,true);
  const result=fromUxmlXml(toUxmlXml(apply(d).doc));
  assert.equal(result.supports.length,0);assert.equal(result.components.length,d.components.length);
  const h=result.topologyHints.find(h=>h.type===LOCATION_HINT);
  assert.deepEqual(h.originalPoint,{x:400,y:3,z:0});assert.deepEqual(h.point,{x:400,y:0,z:0});assert.equal(h.restraintStatus,'UNRESOLVED_NO_ACTIVE_RESTRAINT');
  assert.equal(proposeSupportLocations(result,5).summary.retainedLocationOnly,1);
  assert.equal(proposeSupportLocations(result,5).candidates[0].eligible,false);
});
test('near endpoint, far location, competing routes, and mismatched section: fail closed where necessary',()=>{
  const near=convert(make([999.5,0,0])),c=proposeSupportLocations(near,1).candidates[0];
  assert.equal(c.eligible,true,c.reason);assert.deepEqual(c.targetPoint,[1000,0,0]);assert.equal(c.distanceMm,0.5);
  assert.equal(proposeSupportLocations(convert(make([1300,0,0])),500).candidates[0].eligible,false);
  const competing=convert(xml([branch('RUN',[...carrier(10,[0,0,0],[1000,0,0],'p'),attachment(30,[400,3,0])]),branch('OTHER',carrier(40,[0,6,0],[1000,6,0],'q'))]));
  assert.match(proposeSupportLocations(competing,5).candidates[0].reason,/Ambiguous/);
  const mismatch=convert(make([400,3,0],rest,{OutsideDiameter:200}));
  assert.match(proposeSupportLocations(mismatch,5).candidates[0].reason,/No compatible/);
});
test('already correct supports are read-only; forged and stale IDs rejected',()=>{
  const d=convert(make([400,0,0])),plan=proposeSupportLocations(d,5);
  assert.equal(plan.summary.located,1);assert.equal(plan.candidates[0].eligible,false);
  assert.throws(()=>applyRepairs(d,5,[],{ids:[plan.candidates[0].id],toleranceMm:5}),/no longer eligible/);
  const off=convert(make());const id=pick(off)[0];
  assert.throws(()=>applyRepairs(off,5,[],{ids:[id],toleranceMm:2}),/no longer eligible/);
  assert.throws(()=>applyRepairs(off,5,[],{ids:[id,id],toleranceMm:5}),/Duplicate/);
  for(const t of ['',-1,501,Infinity])assert.throws(()=>proposeSupportLocations(off,t),/0 to 500/);
});
test('WSW and GOLDEN unchanged; all 36 1885 locations retained without inventing restraints',async()=>{
  for(const [path,count] of [['Benchmarks/WSW-2-RE-AFC.xml',12],['tests/fixtures/uxml-golden-30/golden-30.xml',2]]){
    const d=convert(file(path)),q=proposeSupportLocations(d,5);
    assert.deepEqual([q.summary.sourceRecords,q.summary.located,q.summary.eligibleRestraints,q.summary.eligibleLocationOnly],[count,count,0,0]);
  }
  const source=file('Benchmarks/1885Sjson/FirstpassXML'),d=convert(source),q=proposeSupportLocations(d,5);
  assert.deepEqual([q.summary.sourceRecords,q.summary.eligibleRestraints,q.summary.eligibleLocationOnly,q.summary.blocked],[36,0,36,0]);
  const repaired=apply(d),roundtrip=fromUxmlXml(toUxmlXml(repaired.doc));
  assert.equal(roundtrip.topologyHints.filter(h=>h.type===LOCATION_HINT).length,36);assert.equal(roundtrip.supports.length,0);
  assert.deepEqual(repaired.before,repaired.after);assert.equal(roundtrip.sources[0].sourceText,source);
  assert.ok(roundtrip.topologyHints.every(h=>h.displacementMm<=5&&h.restraintStatus==='UNRESOLVED_NO_ACTIVE_RESTRAINT'));
  const direct=await run({inputFiles:[{role:'primary',name:'1885.xml',bytes:new TextEncoder().encode(source)}]});
  assert.equal(JSON.parse(direct.outputs.at(-1).text).supportLocationScan.summary.eligibleLocationOnly,36);
});
test('actual importer integration: repaired active support at exact position; unresolved locations do not create restraints or orphan nodes',
  {skip:!process.env.SIMPLIFIED_ANALYSIS_ROOT||!process.env.PIPE_COMPONENT_DATA_ROOT},async()=>{
  const load=(root,path)=>import(pathToFileURL(resolve(root,path)).href);
  const {prepareSourceImport}=await load(process.env.SIMPLIFIED_ANALYSIS_ROOT,'src/core/geometry/adapters/prepareSourceImport.js');
  const {fromIsoUxmlXml,parseIsoUxmlGraph}=await load(process.env.PIPE_COMPONENT_DATA_ROOT,'src/iso3d/isoUxmlParser.js');
  const valid=toUxmlXml(apply(convert(make())).doc);
  const a=prepareSourceImport('uxml',valid),b=fromIsoUxmlXml(valid);
  const sa=Object.values(a.nodes).find(n=>n.pos?.[0]===400),pc=b.nodes.find(n=>n.x===400);
  assert.ok(sa,JSON.stringify(a.nodes));assert.ok(pc,JSON.stringify(b.nodes));assert.equal(pc.meta.isoSupport.preset,'REST');
  assert.notEqual(sa.type,'free');assert.equal(a.segments.length,2);assert.equal(b.segments.length,2);
  const d=convert(file('Benchmarks/1885Sjson/FirstpassXML')),original=toUxmlXml(d),repaired=toUxmlXml(apply(d).doc);
  assert.equal(parseIsoUxmlGraph(repaired).topologyHints.filter(h=>h.type===LOCATION_HINT).length,36);
  for(const importer of [text=>prepareSourceImport('uxml',text),fromIsoUxmlXml]){
    const before=importer(original),after=importer(repaired);
    assert.deepEqual(after.nodes,before.nodes);assert.deepEqual(after.segments,before.segments);
  }
});
test('support repair modules and production popup/runner are exactly mirrored to published docs',()=>{
  for(const p of ['converters/xml-to-uxml/supports.js','converters/xml-to-uxml/repair-support-locations.js','converters/xml-to-uxml/repair-support-transaction.js',
    'converters/xml-to-uxml/repair-transaction.js','tabs/model-converters/converters/uxml-repair-popup.js','tabs/model-converters/converters/xml-to-uxml.js'])
    assert.equal(file(p),file('docs/'+p),p);
});
test('combined pipe and support preview: unchanged host can apply, shifted station must be reviewed separately',async()=>{
  const {proposeRepairs}=await import('../converters/xml-to-uxml/repair-candidates.js');
  const a=carrier(10,[0,0,0],[1000,0,0],'p'),b=carrier(20,[1005,0,0],[2000,0,0],'q');
  const first=convert(xml([branch('RUN-A',[...a,attachment(30,[400,3,0])]),branch('RUN-B',b)]));
  const ids=proposeRepairs(first,5).candidates.filter(c=>c.eligible).map(c=>c.id);
  assert.equal(ids.length,1);assert.equal(pick(first).length,1);
  const repaired=applyRepairs(first,5,ids,{ids:pick(first),toleranceMm:5});
  assert.equal(repaired.after.networkCount,1);assert.equal(repaired.supportRepair.after.activeSupports,1);
  const second=convert(xml([branch('RUN-A',a),branch('RUN-B',[...b,attachment(30,[1400,3,0])])]));
  const other=proposeRepairs(second,5).candidates.filter(c=>c.eligible).map(c=>c.id);
  assert.equal(other.length,1);assert.equal(pick(second).length,1);
  assert.throws(()=>previewRepairs(second,5,other,{ids:pick(second),toleranceMm:5}),/changed a selected support host/);
});
