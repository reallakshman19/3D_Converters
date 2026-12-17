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
