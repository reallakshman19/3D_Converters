// Run from repo root with node tests/cii14-owner-replay.mjs INPUT_DIR OUTPUT_DIR
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../tabs/model-converters/converters/uxml-to-cii14.js';
import { restoreSource } from '../tabs/model-converters/converters/cii14-source.js';
import { uxmlPreview } from '../tabs/model-converters/uxml-preview.js';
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
const [, , source, output] = process.argv;
const replay = (name,bytes,options={})=>run({inputFiles:[{role:'primary',name,bytes}],options},
  {versionAdapter:nativeVersionAdapter});
for (const [stem,count,code] of [
  ['BUD-16-SYS-009',299,'CII_UXML_CNODE_PLACEMENT'],
  ['SYS-001A-14-10-26',251,'CII_UXML_NODE_POSITION_CONFLICT'],
  ['BM_CII',40,'CII_HANGER_NOT_SUPPORTED']
]) {
  const name=stem+'.CII', bytes=readFileSync(join(source,name));
  const result=await replay(name,bytes);
  assert.ok(result.ok,JSON.stringify(result.logs).slice(0,500));
  const [model,trace,audit]=result.outputs;
  const report=JSON.parse(audit.text);
  const doc=fromUxmlXml(model.text);
  const project=uxmlPreview(model.text,model.name);
  console.log(stem,report.summary,project.segments.length);
  assert.equal(report.summary.elements,count);
  assert.equal(report.analysisRelease,'BLOCKED');
  assert.equal(doc.header.purpose,'geometry-review-only');
  assert.ok(report.diagnostics.some(d=>d.code===code));
  assert.equal(report.summary.pipes+report.summary.rigids+report.summary.reducers,count);
  assert.ok(project.segments.length>=count);
  if (count===299) assert.deepEqual(report.diagnostics.filter(d=>d.code===code)
    .map(d=>d.seededNode).sort(),[2910,2940,2980,3010]);
  const residuals=report.diagnostics.filter(d=>d.code==='CII_UXML_DISPLAY_RESIDUAL');
  assert.deepEqual(residuals.map(d=>d.element),count===299?[2,141]:count===251?[15,54]:[6]);
  const restored=await replay(model.name,Buffer.from(model.text));
  assert.deepEqual(Buffer.from(restored.outputs[0].base64,'base64'),bytes);
  for (const altered of [model.text.replace('geometry-review-only','changed'),
    model.text.replace(/(payload&quot;:&quot;[^.]+\.)./, '$1!')]) {
    await assert.rejects(restoreSource({},model,altered),/changed/);
  }
  const plain=await replay(name,bytes,{preserveSource:false});
  assert.ok(plain.ok && !plain.outputs[0].text.includes('cii14-source-v1'));
  for(const o of [model,trace,audit,...restored.outputs.slice(0,2)])
    writeFileSync(join(output,o.name),o.base64?Buffer.from(o.base64,'base64'):o.text);
}
