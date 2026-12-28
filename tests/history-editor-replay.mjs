// node tests/history-editor-replay.mjs originals R0-archives editor-exports
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../tabs/model-converters/converters/uxml-to-cii14.js';
import { fromUxmlXml } from '../vendor/from-uxml-xml.js';
import { findPython } from './helpers/cii-roundtrip.mjs';
const python=findPython(), root=process.cwd();
async function nativeVersionAdapter(context) {
  const dir = mkdtempSync(join(tmpdir(), 'cii-version-test-'));
  const target = context.options.targetVersion;
  const from = join(dir, 'from.cii');
  const to = join(dir, 'to.cii');
  const auditPath = join(dir, 'audit.json');
  writeFileSync(from, new Uint8Array(context.inputFiles[0].bytes));
  const args = [join(root, 'converters/scripts/cii_v11_v14.py'), from, to, '--target', target, '--audit-json', auditPath];
  if (context.options.allowLossy) args.push('--allow-lossy');
  const result = spawnSync(python, ['-B', ...args], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stdout + result.stderr);
  const audit = readFileSync(auditPath, 'utf8');
  return { ok: true, outputs: [{ name: `native_v${target}.cii`, text: readFileSync(to, 'utf8') }, { name: 'native.audit.json', text: audit }],
    logs: { audit: JSON.parse(audit) } };
}
const [,,dir,archives,out]=process.argv;
const file=(role,name,bytes)=>({role,name,bytes});
const go=async(primary,history)=>run({inputFiles:[primary,history],options:{}},{versionAdapter:nativeVersionAdapter});
const decode=o=>Buffer.from(o.base64,'base64');
for(const stem of ['BM_CII','BUD-16-SYS-009','SYS-001A-14-10-26']){
 const original=readFileSync(join(dir,stem+'.CII'));
 const archive=file('history','history.zip',readFileSync(join(archives,stem+'-R0.ciihistory.zip')));
 let split,project,edited;
 for(const mode of ['move','split','undo']){
  const name=stem+'-iso'+(mode==='move'?'':'-'+mode)+'.uxml';
  const r=await go(file('primary',name,readFileSync(join(out,name))),mode==='undo'?split:archive);
  console.log(stem,mode,r.outputs[0].name,r.logs.stderr[0]?.slice(0,160));
  assert.ok(r.outputs[0].name.endsWith('-export.cii'));
  const bytes=decode(r.outputs[0]);
  writeFileSync(join(out,stem+'-'+mode+'.cii'),bytes);
  writeFileSync(join(out,stem+'-'+mode+'.json'),r.outputs[1].text);
  const side=decode(r.outputs.find(o=>o.name.endsWith('.ciihistory.zip')));
  writeFileSync(join(out,stem+'-'+mode+'.ciihistory.zip'),side);
  if(mode==='split'){
    split=file('history','split.zip',side);
    const change=JSON.parse(r.outputs[1].text).changes[0];
    if(change.restraintEndpoint){
      // Join from the current graph, without providing an undo export.
      const baseline=r.outputs.find(o=>o.name.endsWith('.uxml'));
      const joinNode=({BM:341,BU:640,SY:25905})[stem.slice(0,2)];
      const joined=await run({inputFiles:[file('primary',baseline.name,Buffer.from(baseline.text)),split],
        options:{historyDecisions:{joinNode}}},{versionAdapter:nativeVersionAdapter});
      assert.equal(JSON.parse(joined.outputs[1].text).join.node,joinNode);
      if(stem==='BM_CII')assert.deepEqual(decode(joined.outputs[0]),original);
    }
  }
  if(mode==='undo')assert.ok(bytes.equals(original));
  if(mode==='move'){
    const report=JSON.parse(r.outputs[1].text);
    const support=report.changes.find(c=>c.kind==='support');
    if(support){
      assert.deepEqual([support.node,support.gap],({BM:[10,0],BU:[70,2],SY:[20090,4]})[stem.slice(0,2)]);
      assert.equal(report.changes.filter(c=>c.rotatedRecords?.length).length,2);
      if(stem.startsWith('BUD')){
        assert.equal(report.projection.tangents.length,9);
        assert.equal(report.projection.ignored.length,0);
        assert.equal(report.projection.supports.length,51);
        assert.ok(report.projection.supports.every(s=>!s.status.startsWith('Unverified')));
      }
    }
    edited=bytes;
    project=decode(r.outputs.find(o=>o.name.endsWith('.project.zip')));
    assert.ok(!edited.equals(original));
  }
 }
 for(let rev=2;rev<=10;rev++){
  const start=performance.now();
  const r=await run({inputFiles:[file('primary','case.zip',project)],options:{}},{versionAdapter:nativeVersionAdapter});
  assert.ok(decode(r.outputs[0]).equals(edited));
  project=decode(r.outputs.find(o=>o.name.endsWith('.project.zip')));
  console.log(stem,rev,project.length,Math.round(performance.now()-start));
 }
 writeFileSync(join(out,stem+'-R10.project.zip'),project);
}
