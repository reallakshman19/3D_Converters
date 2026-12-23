import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { convertPsi116ToUxml } from '../converters/xml-to-uxml/convert.js';
import { toUxmlXml } from '../converters/uxml-cii/uxml-writer.js';
import { fromUxmlXml } from '../vendor/from-uxml-xml.js';
import { convertUxmlToPsiXml } from '../converters/uxml-cii/uxml-to-psi-xml.js';
import { run } from '../tabs/model-converters/converters/xml-to-uxml.js';

const file=rel=>readFileSync(new URL('../'+rel,import.meta.url),'utf8');
const hash=x=>createHash('sha256').update(x).digest('hex');
const convert=x=>convertPsi116ToUxml(x,{sha256:hash(x),sourceName:'fixture.xml'});
const passed=r=>assert.equal(r.releaseBlocked,false,JSON.stringify(r.diagnostics.filter(d=>d.severity==='error')));
const blocked=(r,code)=>{assert.equal(r.releaseBlocked,true);assert.ok(r.diagnostics.some(d=>d.code===code),JSON.stringify(r.diagnostics));};
const tags=fields=>Object.entries(fields).map(([k,v])=>'<'+k+'>'+v+'</'+k+'>').join('');
const row=(n,type,ep,p,ref='ref'+n,extra={})=>'<Node>'+tags({NodeNumber:n,ComponentType:type,Endpoint:ep,Position:p.join(' '),ComponentRefNo:ref,
  OutsideDiameter:114.3,WallThickness:6.02,CorrosionAllowance:1,InsulationThickness:0,Weight:0,...extra})+'</Node>';
const branch=(rows,name='RUN')=>'<Branch><Branchname>'+name+'</Branchname><Temperature><Temperature1>120</Temperature1></Temperature><Pressure><Pressure1>1000000</Pressure1></Pressure><MaterialName>A106-B</MaterialName><MaterialNumber>1</MaterialNumber><FluidDensity>900</FluidDensity><InsulationDensity>100</InsulationDensity>'+rows.join('')+'</Branch>';
const xml=branches=>'<PipeStressExport xmlns="http://aveva.com/pipeStress116.xsd"><Units>'+tags({DistanceUnits:'mm',BoreUnits:'mm',WallThicknessUnits:'mm',PressureUnits:'pascal',TemperatureUnits:'degC',WeightUnits:'kg',ForceUnits:'newton',FluidDensityUnits:'kg/m3'})+'</Units><Pipe>'+branches.join('')+'</Pipe></PipeStressExport>';
const start=(n,p,extra={})=>row(n,'BRAN',1,p,'start'+n,{ConnectionType:'OPEN',...extra});
const end=(n,p,extra={})=>row(n,'BRAN',2,p,'end'+n,{ConnectionType:'OPEN',...extra});
const straight=()=>xml([branch([start(10,[0,0,0]),end(20,[1000,0,0])])]);
const anchor=(g,c,role)=>g.anchors.find(a=>a.componentId===c.id&&a.role===role).point;
const golden=file('tests/fixtures/uxml-golden-30/golden-30.xml');

test('GOLDEN-30: direct full exchange, exactly three elbows, explicit physical sections and anchored supports',()=>{
  const r=convert(golden);passed(r);
  assert.deepEqual([r.summary.components,r.summary.anchors,r.summary.segments,r.summary.supports,r.summary.elbows],[59,125,56,2,3]);
  const g=fromUxmlXml(toUxmlXml(r.doc));
  assert.equal(g.sources[0].sourceText,golden);
  assert.equal(g.sources[0].hash,hash(golden));
  const bends=g.components.filter(c=>c.type==='ELBOW');
  assert.deepEqual(bends.map(c=>anchor(g,c,'CP')),[{x:8000,y:0,z:0},{x:8000,y:0,z:3000},{x:5000,y:-5000,z:0}]);
  assert.deepEqual(bends.map(c=>c.rawAttributes['BEND-RADIUS-MM']),[305,305,152]);
  assert.deepEqual(anchor(g,bends[0],'EP1'),{x:7695,y:0,z:0});
  assert.deepEqual(anchor(g,bends[0],'EP2'),{x:8000,y:0,z:305});
  assert.equal(bends[0].rawAttributes['PRESSURE-1'],1500);
  assert.equal(bends[0].rawAttributes['TEMPERATURE-1'],340);
  const tee=g.components.find(c=>c.type==='TEE');
  assert.equal(tee.derived.engineeringGeometry.branchOdMm,114.3);
  assert.equal(g.components.find(c=>c.type==='OLET').derived.engineeringGeometry.odMm,60.3);
  assert.equal(g.supports[0].restraint.kind,'REST');
  assert.equal(g.supports[0].restraint.direction,'Z');
  assert.equal(g.supports[0].restraint.additionalRestraints[0].gap,5);
  assert.equal(g.supports[0].restraint.additionalRestraints[0].frictionCoefficient,null);
  for(const p of g.ports.filter(p=>p.connectsTo!=='ENDPOINT'))assert.equal(g.ports.find(q=>q.id===p.connectsTo)?.connectsTo,p.id);
});
test('a measured 45 degree source bend carries radius, exact anchors, and existing source projection evidence',()=>{
  const cp=[1000,0,0],d=100*Math.tan(Math.PI/8),a=[1000-d,0,0],b=[1000+d/Math.sqrt(2),d/Math.sqrt(2),0];
  const r=convert(xml([branch([start(10,[0,0,0]),row(-1,'ELBO',1,a,'e',{BendRadius:100}),
    row(20,'ELBO',0,cp,'e',{BendRadius:100}),row(-1,'ELBO',2,b,'e',{BendRadius:100}),end(30,[2000,1000,0])])]));
  passed(r);const c=r.doc.components.find(x=>x.type==='ELBOW');
  assert.ok(Math.abs(c.rawAttributes.ANGLE-45)<1e-8);
  assert.equal(c.rawAttributes['BEND-RADIUS-MM'],100);
  assert.equal(c.rawAttributes['PIPETOOLS-ELBOW-TOLERANCE-MM'],0);
  assert.deepEqual(anchor(r.doc,c,'EP2'),{x:b[0],y:b[1],z:0});
});
test('a finite 3 mm gasket remains a separate weighted fitting, not a deleted short pipe',()=>{
  const r=convert(xml([branch([start(10,[0,0,0]),row(-1,'GASK',1,[100,0,0],'g',{Weight:2}),row(-1,'GASK',2,[103,0,0],'g'),end(20,[1000,0,0])])]));
  passed(r);const gasket=r.doc.components.find(c=>c.type==='GASKET');
  assert.equal(gasket.rawAttributes.WEIGHT,2);assert.equal(r.doc.segments.find(s=>s.componentId===gasket.id).length,3);
});
test('different positive positions and independent nearby nodes are blocked without source edits',()=>{
  blocked(convert(xml([branch([start(10,[0,0,0]),end(20,[1000,0,0])]),branch([start(10,[0,5,0]),end(30,[0,100,0])],'B')])), 'NODE_POSITION_CONFLICT');
  blocked(convert(xml([branch([start(10,[0,0,0]),end(20,[1000,0,0])]),branch([start(30,[0,.5,0]),end(40,[0,100,0])],'B')])), 'UNWITNESSED_NEAR_NODES');
});
test('invalid source port sequences, unspecified units and walls fail closed',()=>{
  blocked(convert(xml([branch([start(10,[0,0,0]),row(20,'ELBO',0,[100,0,0],'e',{BendRadius:100}),end(30,[100,100,0])])])), 'INCOMPLETE_COMPONENT_PORTS');
  blocked(convert(straight().replace('<DistanceUnits>mm','<DistanceUnits>unknown')),'XML_TO_UXML_REJECTED');
  blocked(convert(straight().replaceAll('<WallThickness>6.02','<WallThickness>0')),'SECTION_NOT_STATED');
  blocked(convert(straight().replace('http://aveva.com/pipeStress116.xsd','http://unknown.invalid')),'XML_TO_UXML_REJECTED');
});
test('no synthetic interior joints or backtracking spans; unproven closures blocked',()=>{
  blocked(convert(xml([branch([start(10,[0,0,0]),end(20,[1000,0,0])]),branch([start(30,[500,0,0]),end(40,[500,100,0])],'B')])), 'UNWITNESSED_INTERIOR_CONNECTION');
  blocked(convert(xml([branch([start(10,[0,0,0]),row(20,'PIPE',1,[1000,0,0]),end(30,[500,0,0])])])), 'FINITE_SPAN_OVERLAP');
  blocked(convert(xml([branch([start(10,[0,0,0]),end(20,[1000,0,0],{ConnectionType:'CLOS'})])])), 'UNRESOLVED_CLOS');
});
test('entry point for current runner: valid download + audit; failure returns audit only and blocked status',async()=>{
  const r=await run({inputFiles:[{role:'primary',name:'model.xml',bytes:new TextEncoder().encode(straight())}]});
  assert.equal(r.ok,true);assert.equal(r.blocked,false);
  assert.deepEqual(r.outputs.map(o=>o.name),['model.uxml','model.xml-to-uxml.audit.json']);
  assert.equal(JSON.parse(r.outputs[1].text).sha256,hash(straight()));
  const b=await run({inputFiles:[{role:'primary',name:'wrong.xml',bytes:new TextEncoder().encode('<Root/>')}]});
  assert.equal(b.blocked,true);assert.deepEqual(b.outputs.map(o=>o.name),['wrong.xml-to-uxml.audit.json']);
});
test('reverse writer preserves its independent release gate; source geometry is not relabelled catalogue or CII data',()=>{
  const r=convert(straight());passed(r);
  const reverse=convertUxmlToPsiXml(fromUxmlXml(toUxmlXml(r.doc)));
  assert.equal(reverse.releaseBlocked,true);
  assert.ok(reverse.diagnostics.some(d=>/SECTION/.test(d.code)),JSON.stringify(reverse.diagnostics));
  assert.equal(r.doc.components[0].rawAttributes['CATALOGUE-FIELD-SOURCES'],undefined);
});
test('selection order, runner wiring and root/docs mirror preserve existing CII ordering',()=>{
  const registry=file('tabs/model-converters/converter-registry.js'),legacy=file('tabs/model-converters/legacy-adapter.js');
  for(const s of [registry,legacy])assert.match(s,/'xml_to_uxml',\s+'xml_to_cii',\s+'uxml_cii',\s+'uxml_cii_v14',\s+'cii_syntax_check_2019',/);
  assert.match(registry,/xml_to_uxml: xmlToUxmlRun/);
  for(const p of ['tabs/model-converters/converter-registry.js','tabs/model-converters/legacy-adapter.js','tabs/model-converters/converters/xml-to-uxml.js',...['convert','connections','graph','geometry-checks','occurrences','source','supports'].map(s=>'converters/xml-to-uxml/'+s+'.js')])assert.equal(file(p),file('docs/'+p),p);
});
test('existing incomplete plant inputs report blockers rather than fabricating piping',()=>{
  for(const [path,code] of [['Benchmarks/WSW-2-RE-AFC.xml','SECTION_NOT_STATED'],['Benchmarks/1885Sjson/FirstpassXML','INCOMPLETE_COMPONENT_PORTS']]){
    blocked(convert(file(path)),code);
  }
});
