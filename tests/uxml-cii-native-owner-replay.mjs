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
  assert.ok(graph.sources.some(s=>s.kind==='cii-native-history-v1'));
  assert.equal(route.outputs.some(o=>o.name.endsWith('.ciihistory.zip')),false);
  const exact=await execute('owner.uxml',toUxmlXml(graph));
  assert.equal(exact.reviewOnly,true);assert.deepEqual(native(exact),source);
  const pipe=graph.components.find(c=>c.type==='PIPE'&&c.derived.engineeringGeometry.wallThicknessMm>0);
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
  const held=structuredClone(graph);held.components.find(c=>c.id===pipe.id).rawAttributes.MATERIAL='UNVERIFIED';
  const refuse=await execute('unsupported.uxml',toUxmlXml(held),{historyDecisions:{action:'apply'}});
  assert.equal(refuse.blocked,true);assert.ok(refuse.outputs.every(o=>!o.name.endsWith('.cii')));
  reports.push({benchmark:i+1,version,sourceSha256:sha(source),noOpByteExact:true,wallLines,processLines,
    finalSha256:sha(processBytes),nativeCountsUnchanged:true,revisionRestoreByteExact:true,unsupportedHeld:true});
  console.log(JSON.stringify(reports.at(-1)));
}
fs.rmSync(dir,{recursive:true,force:true});
assert.ok(reports.length,'Pass one or more authorized native V14 input paths');
