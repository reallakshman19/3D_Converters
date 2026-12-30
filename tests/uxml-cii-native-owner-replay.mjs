// Private input files are passed at runtime; do not commit plant source files.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {run as run14} from '../tabs/model-converters/converters/uxml-to-cii14.js';
import {run as run11} from '../tabs/model-converters/converters/uxml-to-cii.js';
import {fromUxmlXml} from '../vendor/from-uxml-xml.js';
import {toUxmlXml} from '../converters/uxml-cii/uxml-writer.js';
import {readCii,readCiiVersion} from '../converters/uxml-cii/cii-reader.js';
import {findPython} from './helpers/cii-roundtrip.mjs';
const python=findPython(),sha=b=>createHash('sha256').update(b).digest('hex');
const dir=fs.mkdtempSync(join(tmpdir(),'native-replay-'));
async function adapter(ctx){
  const input=join(dir,'in.cii'),output=join(dir,'out.cii'),audit=join(dir,'audit.json');
  fs.writeFileSync(input,ctx.inputFiles[0].bytes);
  const r=spawnSync(python,['converters/scripts/cii_v11_v14.py',input,output,'--target',ctx.options.targetVersion,'--audit-json',audit],{encoding:'utf8'});
  if(r.status!==0)throw Error(r.stderr||r.stdout);
  return {ok:true,outputs:[{name:'native.cii',text:fs.readFileSync(output,'utf8')},{name:'native.audit.json',text:fs.readFileSync(audit,'utf8')}],
    logs:{audit:JSON.parse(fs.readFileSync(audit,'utf8')),stdout:[],stderr:[]}};
}
const model=r=>r.outputs.find(o=>o.name.endsWith('.uxml'));
const native=r=>Buffer.from(r.outputs.find(o=>o.name.endsWith('.cii')).base64,'base64');
const diff=(a,b)=>{const x=a.toString('latin1').split(/\r?\n/),y=b.toString('latin1').split(/\r?\n/);assert.equal(x.length,y.length);return x.flatMap((l,i)=>l!==y[i]?[i+1]:[]);};
const input=(name,bytes)=>({role:'primary',name,bytes:Buffer.from(bytes)});
async function count(bytes,version){
  const v11=version===11?bytes.toString(): (await adapter({inputFiles:[input('native.cii',bytes)],options:{targetVersion:'11'}})).outputs[0].text;
  return readCii(v11).control;
}
const reports=[];
for(const [i,path] of process.argv.slice(2).entries()) for(const version of [14,11]){
  const original=fs.readFileSync(path),v=readCiiVersion(original.toString());
  assert.equal(v,14,'Input reference must be V14; V11 replay is exact against dialect-adapted bytes.');
  const source=version===14?original:Buffer.from((await adapter({inputFiles:[input(basename(path),original)],options:{targetVersion:'11'}})).outputs[0].text);
  const execute=(name,bytes,extra={})=>(version===14?run14:run11)({inputFiles:[input(name,bytes)],options:{preserveSource:true,generateHistory:false,...extra},
    workerRunner:{runJob(){throw Error('Unexpected geometry regeneration');}}},{versionAdapter:adapter});
  const route=await execute('owner.cii',source);
  assert.ok(route.ok,JSON.stringify(route.logs));const ux=model(route);
  const graph=fromUxmlXml(ux.text);
  const nativePacket=graph.sources.find(s=>s.kind==='cii-native-history-v1');
  assert.ok(nativePacket);
  const lineageRefs=g=>g.components.flatMap(c=>(c.sourceRefs||[]).filter(r=>r.sourceId==='cii-native-index')
    .map(r=>[r.record,r.physicalUid,r.fromUid,r.toUid])).sort((a,b)=>a[0]-b[0]);
  const originalLineage=lineageRefs(graph);
  assert.ok(originalLineage.length&&originalLineage.every(r=>r.slice(1).every(Boolean)));
  assert.equal(new Set(originalLineage.map(r=>r[1])).size,originalLineage.length);
  assert.equal(route.outputs.some(o=>o.name.endsWith('.ciihistory.zip')),false);
  const exact=await execute('owner.uxml',toUxmlXml(graph));
  assert.equal(exact.reviewOnly,true);assert.deepEqual(native(exact),source);
  const pipe=graph.components.find(c=>c.type==='PIPE'&&c.derived.engineeringGeometry.wallThicknessMm>0&&c.sourceRefs?.some(r=>r.sourceId==='cii-native-index'&&!['BEND','RIGID','EXPJT','OFFSETS','SIF&TEES','REDUCERS','FLANGES','EQUIPMNT'].some(k=>r.pointers[k])));
  assert.ok(pipe);pipe.derived.engineeringGeometry.wallThicknessMm=+(pipe.derived.engineeringGeometry.wallThicknessMm+.1).toFixed(3);
  const patched=await execute('wall.uxml',toUxmlXml(graph),{historyDecisions:{action:'apply'}});
  assert.ok(patched.ok,JSON.stringify(patched.logs));assert.equal(patched.reviewOnly,true);
  const wall=native(patched),wallLines=diff(source,wall);assert.equal(wallLines.length,1);
  const counts=await count(source,version);assert.deepEqual(await count(wall,version),counts);
  const revised=model(patched);const r=fromUxmlXml(revised.text),p=r.components.find(c=>c.id===pipe.id);
  p.rawAttributes['TEMPERATURE-1']=321;p.rawAttributes['PRESSURE-1']=1000;
  const process=await execute('process.uxml',toUxmlXml(r),{historyDecisions:{action:'apply'}});
  assert.ok(process.ok,JSON.stringify(process.logs));assert.equal(process.reviewOnly,true);
  const processBytes=native(process),processLines=diff(wall,processBytes);assert.ok(processLines.length>=1&&processLines.length<=2);
  assert.deepEqual(await count(processBytes,version),counts);
  const reloaded=fromUxmlXml(model(process).text).components.find(c=>c.id===pipe.id);
  assert.equal(reloaded.rawAttributes['TEMPERATURE-1'],321);assert.equal(reloaded.rawAttributes['PRESSURE-1'],1000);
  const again=await execute('revision.uxml',model(process).text);assert.deepEqual(native(again),processBytes);
  const propertyGraph=fromUxmlXml(model(process).text);
  const qualified=propertyGraph.components.find(c=>c.type==='PIPE'&&c.derived.engineeringGeometry.wallThicknessMm>1&&
    c.sourceRefs?.some(r=>r.sourceId==='cii-native-index'&&!['BEND','RIGID','EXPJT','OFFSETS','SIF&TEES','REDUCERS','FLANGES','EQUIPMNT'].some(k=>r.pointers[k])));
  assert.ok(qualified,'Need one independently qualified non-fitting pipe');
  const rec=qualified.rawAttributes['CII-ELEMENT'];
  const before=structuredClone(qualified.rawAttributes);
  const distinct=(key,a,b)=>before[key]===a?b:a;
  const values={'INSULATION-THICKNESS':distinct('INSULATION-THICKNESS',25,26),
    'CORROSION-ALLOWANCE':distinct('CORROSION-ALLOWANCE',.5,.6),
    'INSULATION-DENSITY-KG-M3':distinct('INSULATION-DENSITY-KG-M3',120,121),
    'FLUID-DENSITY-KG-M3':distinct('FLUID-DENSITY-KG-M3',1000,998)};
  Object.assign(qualified.rawAttributes,values);
  const prop=await execute('properties.uxml',toUxmlXml(propertyGraph),{historyDecisions:{action:'apply'}});
  assert.ok(prop.ok,JSON.stringify(prop.logs));assert.equal(prop.reviewOnly,true);
  const propertyBytes=native(prop),propertyLines=diff(processBytes,propertyBytes);
  assert.equal(propertyLines.length,2);
  assert.deepEqual(await count(propertyBytes,version),counts);
  // Independent raw-line witness: one selected ELEMENT definition, row 2 columns
  // 2 and 3 (insulation and CA), row 6 columns 1 and 2 (densities). Original vs
  // subsequent revision must agree byte for byte outside these field ranges.
  const beforeLines=processBytes.toString('latin1').split(/\r?\n/),afterLines=propertyBytes.toString('latin1').split(/\r?\n/);
  const first=beforeLines.findIndex(l=>l.trim()==='#$ ELEMENTS')+1+(rec-1)*15;
  assert.deepEqual(propertyLines,[first+2,first+6]);
  for(let i=0;i<beforeLines.length;i++){
    const cols=i===first+1?[1,2]:i===first+5?[0,1]:[];
    const mask=line=>cols.reduce((v,c)=>v.slice(0,2+13*c)+' '.repeat(13)+v.slice(15+13*c),line);
    assert.equal(mask(beforeLines[i]),mask(afterLines[i]));
  }
  const asV11=version===11?propertyBytes.toString(): (await adapter({inputFiles:[input('native.cii',propertyBytes)],options:{targetVersion:'11'}})).outputs[0].text;
  const physical=readCii(asV11).elements[rec-1];
  assert.equal(physical.insul,values['INSULATION-THICKNESS']);assert.equal(physical.ca,values['CORROSION-ALLOWANCE']);
  assert.ok(Math.abs(physical.insulationDensityKgM3-values['INSULATION-DENSITY-KG-M3'])<1e-9);
  assert.ok(Math.abs(physical.fluidDensityKgM3-values['FLUID-DENSITY-KG-M3'])<1e-9);
  const propAgain=await execute('property-revision.uxml',model(prop).text);assert.deepEqual(native(propAgain),propertyBytes);
  const rigidGraph=fromUxmlXml(model(prop).text);
  const rigidOwner=rigidGraph.components.find(c=>c.rawAttributes?.['CII-ELEMENT-TYPE']==='RIGID'&&c.rawAttributes['CII-RIGID-WEIGHT-N']>0&&
    c.sourceRefs?.some(r=>r.sourceId==='cii-native-index'&&r.pointers.RIGID));
  assert.ok(rigidOwner,'Need one native RIGID owner');
  const rigidPointer=rigidOwner.sourceRefs.find(r=>r.sourceId==='cii-native-index').pointers.RIGID;
  assert.equal(rigidGraph.components.filter(c=>c.sourceRefs?.some(r=>r.sourceId==='cii-native-index'&&r.pointers.RIGID===rigidPointer)).length,1);
  const intendedN=rigidOwner.rawAttributes['CII-RIGID-WEIGHT-N']===980.665?1961.33:980.665;
  rigidOwner.rawAttributes['CII-RIGID-WEIGHT-N']=intendedN;
  rigidOwner.rawAttributes.WEIGHT=Math.round(intendedN/9.80665*1e6)/1e6;
  const rigid=await execute('rigid-weight.uxml',toUxmlXml(rigidGraph),{historyDecisions:{action:'apply'}});
  assert.ok(rigid.ok,JSON.stringify(rigid.logs));assert.equal(rigid.reviewOnly,true);
  const rigidBytes=native(rigid),rigidLines=diff(propertyBytes,rigidBytes);
  const rigidBefore=propertyBytes.toString('latin1').split(/\r?\n/),rigidAfter=rigidBytes.toString('latin1').split(/\r?\n/);
  const rigidLine=rigidBefore.findIndex(l=>l.trim()==='#$ RIGID')+rigidPointer;
  assert.deepEqual(rigidLines,[rigidLine+1]);assert.equal(rigidAfter[rigidLine].slice(15),rigidBefore[rigidLine].slice(15));
  assert.deepEqual(await count(rigidBytes,version),counts);
  const rigidV11=version===11?rigidBytes.toString():(await adapter({inputFiles:[input('native.cii',rigidBytes)],options:{targetVersion:'11'}})).outputs[0].text;
  assert.equal(readCii(rigidV11).rigids[rigidPointer-1].weightN,intendedN);
  const rigidAgain=await execute('rigid-revision.uxml',model(rigid).text);assert.deepEqual(native(rigidAgain),rigidBytes);
  const inconsistent=fromUxmlXml(model(prop).text);inconsistent.components.find(c=>c.id===rigidOwner.id).rawAttributes.WEIGHT=999;
  const rigidHold=await execute('rigid-conflict.uxml',toUxmlXml(inconsistent),{historyDecisions:{action:'apply'}});
  assert.equal(rigidHold.blocked,true);assert.ok(rigidHold.outputs.every(o=>!o.name.endsWith('.cii')));
  const {nativeIndex}=await import('../tabs/model-converters/history/native.js');
  const {dependencies}=await import('../tabs/model-converters/history/dependencies.js');
  const {directRestProperties}=await import('../tabs/model-converters/history/support-edits.js');
  const restBase=fromUxmlXml(model(rigid).text),restIndex=nativeIndex(rigidBytes,restBase),restInfo=dependencies(restIndex,restBase);
  let restTrial=null,restChange=null,restValue=null;
  for(const support of restBase.supports){
    if(typeof support.restraint?.frictionCoefficient!=='number'||support.restraint.kind!=='REST')continue;
    const g=structuredClone(restBase),s=g.supports.find(s=>s.id===support.id);
    const value=s.restraint.frictionCoefficient===.25?.35:.25;s.restraint.frictionCoefficient=value;
    const probe=structuredClone(g),changes=directRestProperties(restBase,probe,restIndex,restInfo);
    if(changes.length===1){restTrial=g;restChange=changes[0];restValue=value;break;}
  }
  let finalBytes=rigidBytes,finalModel=model(rigid);
  let supportEvidence={supportFrictionQualified:false,reason:'No independently eligible unique one-way rest slot'};
  if(restTrial){
    const supportResult=await execute('rest-friction.uxml',toUxmlXml(restTrial),{historyDecisions:{action:'apply'}});
    assert.ok(supportResult.ok,JSON.stringify(supportResult.logs));assert.equal(supportResult.reviewOnly,true);
    const supportBytes=native(supportResult),supportLines=diff(rigidBytes,supportBytes);finalBytes=supportBytes;finalModel=model(supportResult);
    const a=rigidBytes.toString('latin1').split(/\r?\n/),b=supportBytes.toString('latin1').split(/\r?\n/);
    const raw=a.findIndex(l=>l.trim()==='#$ RESTRANT')+1+24*(restChange.restraint-1)+4*(restChange.slot-1);
    assert.deepEqual(supportLines,[raw+1]);
    const mask=l=>l.slice(0,54)+' '.repeat(13)+l.slice(67);
    assert.equal(mask(a[raw]),mask(b[raw]));assert.equal(Number(b[raw].slice(54,67)),restValue);
    assert.deepEqual(await count(supportBytes,version),counts);
    const modelAgain=await execute('rest-revision.uxml',model(supportResult).text);assert.deepEqual(native(modelAgain),supportBytes);
    supportEvidence={supportFrictionQualified:true,supportLines,restraint:restChange.restraint,slot:restChange.slot,node:restChange.node,
      oldFriction:restChange.fields[0].before,newFriction:restValue,supportRevisionExact:true};
  }
  assert.deepEqual(lineageRefs(fromUxmlXml(finalModel.text)),originalLineage);
  const held=structuredClone(graph);held.components.find(c=>c.id===pipe.id).rawAttributes.MATERIAL='UNVERIFIED';
  const refuse=await execute('unsupported.uxml',toUxmlXml(held),{historyDecisions:{action:'apply'}});
  assert.equal(refuse.blocked,true);assert.ok(refuse.outputs.every(o=>!o.name.endsWith('.cii')));
  reports.push({benchmark:i+1,version,sourceSha256:sha(source),noOpByteExact:true,wallLines,processLines,
    propertyLines,propertyRecord:rec,physicalValuesQualified:true,propertyRevisionExact:true,rigidLines,rigidPointer,rigidWeightQualified:true,rigidConflictHeld:true,rigidRevisionExact:true,...supportEvidence,stableNativePhysicalLineage:true,physicalRecordCount:originalLineage.length,embeddedHistoryBytes:nativePacket.bytes,initialUxmlBytes:Buffer.byteLength(ux.text),finalUxmlBytes:Buffer.byteLength(finalModel.text),finalSha256:sha(finalBytes),nativeCountsUnchanged:true,revisionRestoreByteExact:true,unsupportedHeld:true});
  console.log(JSON.stringify(reports.at(-1)));
}
fs.rmSync(dir,{recursive:true,force:true});
assert.ok(reports.length,'Pass one or more authorized native V14 input paths');
