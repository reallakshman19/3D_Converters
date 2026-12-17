import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {MAX_EVIDENCE_BYTES,prepareStandaloneEvidence,standaloneEvidence} from '../converters/engineering-calculations/supports/cl-a1/standalone-evidence.mjs';

const catalogue=`<script id="embedded-source-library" type="application/json">{"schema":"CL-A1.source.v1"}</script>`;
const workbook=`<script type='application/json' id='embedded-xlsx-benchmarks'>{"schema":"CL-A1.xlsx-benchmarks.v1"}</script>`;
const fea=`<script type="application/json" id="embedded-empirical-fea-report">{"schema":"CL-A1.empirical-fea-report.v1"}</script>`;
const bundle=catalogue+workbook+fea;
test('extract only the three inert evidence blocks; ignore executable scripts and comments',()=>{
 const raw='<!--'+catalogue+'--><script type="module">throw Error("Never execute this")</script>'+bundle;
 assert.deepEqual(standaloneEvidence(raw).map(r=>r.family),['catalogue','workbook','fea']);
 assert.equal(standaloneEvidence('<script>const CL_DATA = {};</script>'),null);
 assert.equal(standaloneEvidence('{"schema":"CL-A1.source.v1"}'),null);
});
test('reject missing, duplicate, active, oversized and wrong-schema payloads',()=>{
 assert.throws(()=>standaloneEvidence(workbook+fea),/missing/);
 assert.throws(()=>standaloneEvidence(bundle+workbook),/duplicate/);
 assert.throws(()=>standaloneEvidence(bundle.replace('type="application/json"','src="x" type="application/json"')),/Invalid/);
 assert.throws(()=>standaloneEvidence(bundle.replace('application/json','module')),/Invalid/);
 assert.throws(()=>standaloneEvidence(bundle.replace('CL-A1.source.v1','other')),/schema/);
 assert.throws(()=>standaloneEvidence(bundle.replace('{"schema":"CL-A1.source.v1"}','{')),/Invalid JSON/);
 assert.throws(()=>standaloneEvidence(' '.repeat(MAX_EVIDENCE_BYTES+1)),/16 MB/);
});
test('all real import port validations precede any application',()=>{
 const calls=[];
 const ports=new Map(['catalogue','workbook','fea'].map(k=>[k,{accept:()=>true,validate:()=>calls.push('validate '+k),load:()=>calls.push('load '+k)}]));
 const staged=prepareStandaloneEvidence(bundle,ports);
 assert.deepEqual(calls,['validate catalogue','validate workbook','validate fea']);
 for(const row of staged)row.load(row.data,row.raw);
 assert.deepEqual(calls.slice(3),['load catalogue','load workbook','load fea']);
 calls.length=0;ports.get('fea').validate=()=>{throw Error('bad report');};
 assert.throws(()=>prepareStandaloneEvidence(bundle,ports),/bad report/);
 assert.deepEqual(calls,['validate catalogue','validate workbook']);
});
test('same intake and version labels in root and Pages',async()=>{
 for(const name of ['index.html','case-authority.mjs','standalone-evidence.mjs','workspace.mjs','xlsx-benchmark-view.mjs','empirical-fea-benchmark-view.mjs']){
  const path='converters/engineering-calculations/supports/cl-a1/'+name;
  assert.deepEqual(await readFile(new URL('../'+path,import.meta.url)),await readFile(new URL('../docs/'+path,import.meta.url)));
 }
});

test('remembered R50 packets are reparsed and all validated before any load',async()=>{
 const {prepareRememberedEvidence}=await import('../converters/engineering-calculations/supports/cl-a1/standalone-evidence.mjs');
 const pack={version:1,packets:standaloneEvidence(bundle).map(({family,raw})=>({family,raw}))};
 const calls=[];
 const ports=new Map(pack.packets.map(({family})=>[family,{accept:x=>!!x.schema,validate:()=>calls.push('check '+family),load:()=>calls.push('load '+family)}]));
 const staged=prepareRememberedEvidence(pack,ports);
 assert.deepEqual(calls,['check catalogue','check workbook','check fea']);
 for(const item of staged)item.load(item.data,item.raw);
 assert.deepEqual(calls.slice(3),['load catalogue','load workbook','load fea']);
 for(const bad of [{...pack,version:2},{...pack,packets:pack.packets.slice(1)},{...pack,packets:[...pack.packets].reverse()}])assert.throws(()=>prepareRememberedEvidence(bad,ports));
 const malformed=structuredClone(pack);malformed.packets[2].raw='{"schema":"CL-A1.xlsx-benchmarks.v1"}';
 assert.throws(()=>prepareRememberedEvidence(malformed,ports),/invalid schema/);
});
test('full R50 browser-store and Design icon stay synchronized in root and Pages',async()=>{
 for(const name of ['r50-default-pack.mjs','case-authority.mjs','design-path.mjs']){
  const rel='converters/engineering-calculations/supports/cl-a1/'+name;
  assert.deepEqual(await readFile(new URL('../'+rel,import.meta.url)),await readFile(new URL('../docs/'+rel,import.meta.url)));
 }
 const design=await readFile(new URL('../converters/engineering-calculations/supports/cl-a1/design-path.mjs',import.meta.url),'utf8');
 const authority=await readFile(new URL('../converters/engineering-calculations/supports/cl-a1/case-authority.mjs',import.meta.url),'utf8');
 assert.match(design,/Load R50 data/);assert.match(design,/load-r50-full-file/);
 assert.match(authority,/full.id='load-r50-full-file'/);
});
