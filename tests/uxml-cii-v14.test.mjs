import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readCii, readCiiVersion } from '../converters/uxml-cii/cii-reader.js';
import { getConverterById } from '../tabs/model-converters/converter-registry.js';
import { run } from '../tabs/model-converters/converters/uxml-to-cii14.js';
import { fromUxmlXml } from '../vendor/from-uxml-xml.js';
import { compareCii, findPython, runEngine, toYUp } from './helpers/cii-roundtrip.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const python = findPython();
const route = getConverterById('uxml_cii_v14');
const row = (...values) => `  ${values.map((value) => String(value).padStart(13)).join('')}`;
const input = (name, text) => ({ role: 'primary', name, bytes: new TextEncoder().encode(text) });
const siMm = [row(25.4, 4.44822, 0.453592, 0.112985, 0.112985, 6.89476),
  row(0.555556, -17.7778, 6.89476, 6.89476, 0.02768, 0.02768),
  row(0.02768, 1.75127, 0.112985, 1.75127, 1, 6.89476), row(0.0254, 25.4, 25.4, 25.4),
  'SI (mm)', 'on', 'mm.', 'N.', 'Kg.', 'N.m.', 'N.m.', 'kPa', 'C', 'C', 'kPa', 'kPa',
  'kg.cu.cm.', 'kg.cu.cm.', 'kg.cu.cm.', 'N./cm.', 'N.m./deg', 'N./cm.', "g's", 'kPa', 'm.', 'mm.', 'mm.', 'mm.'];

function compactSource({ reserved = 0, restraintType = 4, rigid = false, linkLength = 0, omitPointer = false } = {}) {
  const zero = row(0, 0, 0, 0, 0, 0);
  function member(from, to, length, ptr, unqualifiedValue = 0) {
    return [row(from, to, length, 0, 0, 114.3), row(6.02, 0, 0, 125, 35, 0), row(unqualifiedValue, 0, 0, 0, 0, 0),
      zero, zero, zero, row(0, ptr.rigid || 0, 0, ptr.restraint || 0, 0, 0), row(0, 0, 0, 0, 0, ptr.name || 0), ...(ptr.omit ? [] : [row(0)])];
  }
  return [
    '#$ VERSION', row(4, 4.5, 0, 0), 'Source: compact PSI fixture',
    '#$ CONTROL', row(3, 0, 0, 1, 0), row(0, Number(rigid), 0, 1, 0, 0), row(0, 0, 0, 0, 0, 1),
    '#$ ELEMENTS', ...member(10, 20, 400, {}, reserved),
    ...member(20, 30, linkLength, { rigid: Number(rigid), restraint: 1, name: 1 }), ...member(30, 40, 600, { omit: omitPointer }),
    '#$ AUX_DATA', '#$ NODENAME', `  ${'WELD'.padEnd(26)}REST-30`, '#$ BEND', '#$ RIGID', ...(rigid ? [row(0)] : []),
    '#$ RESTRANT', row(30, restraintType, 5000, 2, 0.3, 0), row(0, 0, Number(restraintType === 4)),
    ...Array.from({ length: 3 }, () => [row(0, 0, 1.75127e12, 0, 0, 0), row(0, 0, 0)]).flat(),
    '#$ SIF&TEES', '#$ REDUCERS', '#$ MISCEL_1', row(1, 1, 1), '#$ UNITS', ...siMm, '#$ COORDS', row(1), row(10, 0, 0, 10), '',
  ].join('\r\n');
}

const openCompact = (text) => route.run({ inputFiles: [input('compact.cii', text)], options: route.defaults });
const readAudit = (response) => JSON.parse(response.outputs.find((file) => file.name.endsWith('_cii_uxml.audit.json')).text);

test('the v14 dropdown route reads compact PSI and retains an exact coincident restraint', async () => {
  assert.equal(route.label, 'UXML ↔ CII v14');
  assert.equal(route.defaults.allowLossy, false);
  const result = await openCompact(compactSource());
  assert.ok(result.ok, JSON.stringify(result.logs));
  const audit = readAudit(result);
  assert.equal(audit.psi2014.inputElements, 3);
  assert.deepEqual(audit.psi2014.coincidentLinks, [
    { element: 2, from: 20, to: 30, node: 20, fromName: 'WELD', toName: 'REST-30', restraint: 1 },
  ]);
  const doc = fromUxmlXml(result.outputs[0].text);
  assert.equal(doc.components.filter((c) => c.type === 'PIPE').length, 2);
  const [support] = doc.supports;
  const position = doc.anchors.find((anchor) => anchor.id === support.supportAnchorId).point;
  const { direction, unilateral, stiffness, gap, frictionCoefficient } = support.restraint;
  assert.deepEqual([position, direction, unilateral, stiffness, gap, frictionCoefficient], [
    { x: 400, y: 0, z: 10 }, 'Z', false, 500, 2, 0.3,
  ]);
  assert.equal(doc.components.find((c) => c.id === support.componentId).rawAttributes.NAME, 'REST-30');

  const short = await openCompact(compactSource({ linkLength: 0.1 }));
  assert.deepEqual([short.ok, readAudit(short).psi2014.coincidentLinks.length, readAudit(short).summary.pipes], [true, 0, 3]);
});

test('compact import blocks unknown fields, incomplete records, and physical data on zero-length links', async () => {
  for (const [fixture, code] of [
    [{ reserved: 42 }, 'CII_PSI2014_ELEMENT_FIELDS_UNMAPPED'],
    [{ omitPointer: true }, 'CII_PSI2014_RECORD_LAYOUT'],
    [{ rigid: true }, 'CII_PSI2014_COINCIDENT_LINK'],
    [{ restraintType: 8 }, 'CII_PSI2014_COINCIDENT_LINK'],
  ]) {
    const result = await openCompact(compactSource(fixture));
    assert.equal(result.blocked, true);
    assert.ok(readAudit(result).diagnostics.some((diagnostic) => diagnostic.code === code));
    assert.ok(result.outputs.every((out) => !out.name.endsWith('.uxml')));
  }
  const unknown = await openCompact(`${compactSource()}#$ EXTRA\n${row(42)}\n`);
  assert.equal(unknown.blocked, true);
  assert.ok(readAudit(unknown).diagnostics.some((diagnostic) => diagnostic.code === 'CII_PSI2014_SECTION_UNMAPPED'));
});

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

test('compact PSI → UXML → real CII v14 → UXML preserves physical values through the existing version adapter', { skip: !python && 'python not found' }, async () => {
  const psi = compactSource();
  const initial = await openCompact(psi);
  const workerRunner = { async runJob(job) {
    assert.equal(job.converterId, 'xml_to_cii');
    const text = new TextDecoder().decode(job.inputFiles[0].bytes);
    return { ok: true, outputs: [{ name: 'native_v11.cii', text: runEngine(python, root, text) }] };
  } };
  const options = { ...route.defaults };
  const extras = { versionAdapter: nativeVersionAdapter };
  const exportContext = { inputFiles: [input('fixture.uxml', initial.outputs[0].text)], workerRunner, options };
  const written = await run(exportContext, extras);
  assert.ok(written.ok, JSON.stringify(written.logs));
  const [output] = written.outputs.filter((o) => /\.cii$/.test(o.name));
  assert.equal(readCiiVersion(output.text), 14);
  assert.equal(output.mime, 'application/octet-stream');
  const reopened = await run({ inputFiles: [input('fixture.cii', output.text)], options }, extras);
  assert.ok(reopened.ok, JSON.stringify(reopened.logs));
  assert.equal(fromUxmlXml(reopened.outputs[0].text).supports.length, 1);
  const native = await nativeVersionAdapter({ inputFiles: [input('fixture.cii', output.text)], options: { targetVersion: '11' } });
  const comparison = compareCii(toYUp(readCii(psi)), readCii(native.outputs[0].text));
  assert.deepEqual([comparison.uncoveredA, comparison.extraB, comparison.values, comparison.restraints.missing, comparison.restraints.extra], [[], [], [], [], []]);

  const blocked = await run(exportContext, { versionAdapter: async () => { throw new Error('fixture: target structure rejected'); } });
  assert.equal(blocked.blocked, true);
  assert.match(blocked.blockedMessage, /target structure rejected/);
  assert.ok(blocked.outputs.every((o) => !o.name.endsWith('.cii')));
});

test('the Pages mirror contains the exact UXML/CII v14 route and reader modules', () => {
  for (const file of ['converters/uxml-cii/cii-reader.js', 'converters/uxml-cii/cii-to-uxml.js',
    'converters/uxml-cii/cii-psi2014-layout.js', 'converters/uxml-cii/cii-psi2014-coincident.js',
    'tabs/model-converters/converters/uxml-to-cii.js', 'tabs/model-converters/converters/uxml-to-cii14.js',
    'tabs/model-converters/converter-registry.js', 'tabs/model-converters/legacy-adapter.js']) {
    assert.deepEqual(readFileSync(join(root, file)), readFileSync(join(root, 'docs', file)), file);
  }
});

test('native-preserving route embeds a revision without external ZIP; native scalar edit, restore, and tamper gates', {skip:!python&&'python not found'}, async()=>{
  const {toUxmlXml}=await import('../converters/uxml-cii/uxml-writer.js');
  const initial=await openCompact(compactSource());
  const workerRunner={async runJob(job){
    return {ok:true,outputs:[{name:'native_v11.cii',text:runEngine(python,root,new TextDecoder().decode(job.inputFiles[0].bytes))}]};
  }};
  const opts={...route.defaults,generateHistory:false};
  const extras={versionAdapter:nativeVersionAdapter};
  const execute=(inputFiles,options={})=>run({inputFiles,options:{...opts,...options},workerRunner},extras);
  const native=await execute([input('fixture.uxml',initial.outputs[0].text)]);
  assert.ok(native.ok,JSON.stringify(native.logs));
  const source=native.outputs.find(o=>o.name.endsWith('.cii')).text;
  const imported=await execute([input('fixture.cii',source)]);
  assert.ok(imported.ok,JSON.stringify(imported.logs));
  const ux=imported.outputs.find(o=>o.name.endsWith('.uxml'));
  assert.ok(ux);
  assert.ok(!imported.outputs.some(o=>o.name.endsWith('.ciihistory.zip')));
  const graph=fromUxmlXml(ux.text);
  const payload=graph.sources.find(s=>s.kind==='cii-native-history-v1');
  assert.ok(payload,'native revision packet');
  assert.ok(graph.sources.some(s=>s.kind==='cii14-source-v1'),'legacy source compatibility witness');
  const asNative=result=>Buffer.from(result.outputs.find(o=>o.name.endsWith('.cii')).base64,'base64');
  const restore=await execute([input('reserialized.uxml',toUxmlXml(graph).replaceAll('  <','    <'))]);
  assert.equal(restore.reviewOnly,true);
  assert.deepEqual(asNative(restore),Buffer.from(source));
  const pipe=graph.components.find(c=>c.type==='PIPE');
  pipe.derived.engineeringGeometry.wallThicknessMm=+(pipe.derived.engineeringGeometry.wallThicknessMm+0.1).toFixed(3);
  const changed=await execute([input('edited.uxml',toUxmlXml(graph))],{historyDecisions:{action:'apply'}});
  assert.ok(changed.ok,JSON.stringify(changed.logs));assert.equal(changed.reviewOnly,true);
  const a=source.split(/\r?\n/),b=asNative(changed).toString().split(/\r?\n/);
  assert.equal(a.filter((line,i)=>line!==b[i]).length,1);
  const revision=changed.outputs.find(o=>o.name.endsWith('.uxml'));
  const again=await execute([input('again.uxml',revision.text)]);
  assert.deepEqual(asNative(again),asNative(changed));
  const next=fromUxmlXml(revision.text);
  const nextPipe=next.components.find(c=>c.id===pipe.id);
  nextPipe.rawAttributes['TEMPERATURE-1']=321;
  nextPipe.rawAttributes['PRESSURE-1']=777;
  const process=await execute([input('process.uxml',toUxmlXml(next))],{historyDecisions:{action:'apply'}});
  assert.ok(process.ok,JSON.stringify(process.logs));
  assert.equal(process.reviewOnly,true);
  assert.equal(fromUxmlXml(process.outputs.find(o=>o.name.endsWith('.uxml')).text).components.find(c=>c.id===pipe.id).rawAttributes['TEMPERATURE-1'],321);
  const requireHold=async(g,options={})=>{
    const result=await execute([input('bad.uxml',toUxmlXml(g))],{historyDecisions:{action:'apply'},...options});
    assert.equal(result.blocked,true,JSON.stringify(result.logs));
    assert.ok(result.outputs.every(o=>!o.name.endsWith('.cii')));
  };
  const missing=structuredClone(graph);missing.sources=[];
  await requireHold(missing);
  const corrupt=structuredClone(graph);const cp=corrupt.sources.find(s=>s.kind==='cii-native-history-v1');
  cp.payload=(cp.payload[0]==='A'?'B':'A')+cp.payload.slice(1);
  await requireHold(corrupt);
  const staleLegacy=structuredClone(graph);const legacy=staleLegacy.sources.find(s=>s.kind==='cii14-source-v1');const [h,d]=legacy.payload.split('.');legacy.payload=h+'.'+(d[0]==='A'?'B':'A')+d.slice(1);
  await requireHold(staleLegacy);
  const duplicate=structuredClone(graph);duplicate.sources.push(structuredClone(payload));
  await requireHold(duplicate);
  const unsupported=structuredClone(graph);unsupported.components.find(c=>c.id===pipe.id).rawAttributes.MATERIAL='UNVERIFIED';
  await requireHold(unsupported);
  await requireHold(graph,{useHistory:false});

  // Model the actual versioned ISO3D review envelope: source XML is escaped
  // as nested JSON, source map must match, and only explicit original recovery is allowed.
  const {startHistory}=await import('../tabs/model-converters/history/run.js');
  const reviewGraph=fromUxmlXml(ux.text);
  reviewGraph.sources=reviewGraph.sources.filter(s=>!['cii-native-history-v1','cii14-source-v1'].includes(s.kind)&&s.id!=='cii-native-index');
  delete reviewGraph.header.ciiHistory;
  reviewGraph.header.analysisRelease='BLOCKED';reviewGraph.header.purpose='geometry-review-only';
  const reviewImport=structuredClone(imported);
  reviewImport.outputs.find(o=>o.name.endsWith('.uxml')).text=toUxmlXml(reviewGraph);
  await startHistory(reviewImport,input('fixture.cii',source),{embed:true,external:false});
  const reviewXml=reviewImport.outputs.find(o=>o.name.endsWith('.uxml')).text;
  const esc=v=>JSON.stringify(v).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const wrap=(sourceGraph)=>'<UXML schemaVersion="uxml-topology-v1-cii14-review"><Header data="'+esc({analysisRelease:'BLOCKED',purpose:'geometry-review-only'})+'"/><Adapter data="'+esc({
    kind:'ISO3D_ROUNDTRIP_ADAPTER',isoDocState:{ciiReviewArchive:{review:{schema:'iso-cii14-source-review/v1',rawText:reviewXml,analysisRelease:'BLOCKED'},sourceMap:{graph:sourceGraph}}}})+'"/></UXML>';
  const archive=wrap(fromUxmlXml(reviewXml));
  const noChoice=await execute([input('review.uxml',archive)]);
  assert.equal(noChoice.blocked,true);
  const recover=await execute([input('review.uxml',archive)],{historyDecisions:{action:'original'}});
  assert.ok(recover.ok,JSON.stringify(recover.logs));assert.equal(recover.reviewOnly,true);
  assert.deepEqual(asNative(recover),Buffer.from(source));
  assert.match(recover.reviewMessage,/sketch edits excluded/);
  const corruptMap=fromUxmlXml(reviewXml);corruptMap.header.modelId='wrong';
  assert.equal((await execute([input('review.uxml',wrap(corruptMap))],{historyDecisions:{action:'original'}})).blocked,true);
});

test('three-layer conflicts and explicit source holds block the ordinary PSI writer', async()=>{
  const {convertUxmlToPsiXml}=await import('../converters/uxml-cii/uxml-to-psi-xml.js');
  const initial=await openCompact(compactSource());
  const graph=fromUxmlXml(initial.outputs[0].text);
  const pipe=graph.components.find(c=>c.type==='PIPE');
  pipe.rawAttributes['TEMPERATURE-1']=100;
  pipe.derived.engineeringAttributes={'TEMPERATURE-1':300};
  const conflict=convertUxmlToPsiXml(graph);
  assert.equal(conflict.releaseBlocked,true);
  assert.ok(conflict.diagnostics.some(d=>d.code==='UXML_CII_FIELD_AUTHORITY_CONFLICT'));
  delete pipe.derived.engineeringAttributes;
  graph.header.analysisRelease='BLOCKED';
  graph.lossContract.push({id:'lost',reason:'FORCMNT not retained'});
  graph.diagnostics.push({id:'hold',severity:'ERROR',code:'NATIVE_UNRESOLVED'});
  const held=convertUxmlToPsiXml(graph);
  assert.equal(held.releaseBlocked,true);
  for(const code of ['UXML_CII_SOURCE_REVIEW_HOLD','UXML_CII_SOURCE_DIAGNOSTIC_HOLD','UXML_CII_SOURCE_LOSS_HOLD'])
    assert.ok(held.diagnostics.some(d=>d.code===code));
});

test('native module mirrors identical for self-contained revision route',()=>{
  for(const file of ['converters/uxml-cii/engineering-authority.js','tabs/model-converters/history/embedded.js',
    'tabs/model-converters/history/native-fields.js','tabs/model-converters/history/native-custody.js','tabs/model-converters/history/pts-review-source.js',
    'tabs/model-converters/history/run.js','tabs/model-converters/history/native.js','tabs/model-converters/history/compare.js'])
    assert.deepEqual(readFileSync(join(root,file)),readFileSync(join(root,'docs',file)),file);
});

test('V11 native import and edit use the same self-contained revision with dialect fence', {skip:!python&&'python not found'},async()=>{
  const {run:run11}=await import('../tabs/model-converters/converters/uxml-to-cii.js');
  const {toUxmlXml}=await import('../converters/uxml-cii/uxml-writer.js');
  const {convertUxmlToPsiXml}=await import('../converters/uxml-cii/uxml-to-psi-xml.js');
  const fixture=await openCompact(compactSource());
  const psi=convertUxmlToPsiXml(fromUxmlXml(fixture.outputs[0].text));
  assert.equal(psi.releaseBlocked,false);
  const native11=runEngine(python,root,psi.xmlText);
  const ctx=(name,text,options={})=>({inputFiles:[input(name,text)],options:{generateHistory:false,...options}});
  const imported=await run11(ctx('native11.cii',native11));
  assert.ok(imported.ok,JSON.stringify(imported.logs));
  const ux=imported.outputs.find(o=>o.name.endsWith('.uxml'));
  const graph=fromUxmlXml(ux.text);
  assert.ok(graph.sources.some(s=>s.kind==='cii-native-history-v1'));
  const restored=await run11(ctx('native11.uxml',ux.text));
  assert.equal(Buffer.from(restored.outputs.find(o=>o.name.endsWith('.cii')).base64,'base64').toString(),native11);
  const p=graph.components.find(c=>c.type==='PIPE');p.derived.engineeringGeometry.wallThicknessMm=+(p.derived.engineeringGeometry.wallThicknessMm+.1).toFixed(3);
  const edit=await run11(ctx('edit11.uxml',toUxmlXml(graph),{historyDecisions:{action:'apply'}}));
  assert.ok(edit.ok,JSON.stringify(edit.logs));assert.equal(edit.reviewOnly,true);
  const changed=Buffer.from(edit.outputs.find(o=>o.name.endsWith('.cii')).base64,'base64').toString();
  assert.equal(readCiiVersion(changed),11);
  const a=native11.split(/\r?\n/),b=changed.split(/\r?\n/);
  assert.equal(a.filter((l,i)=>l!==b[i]).length,1);
  const cross=await run(ctx('wrong-version.uxml',ux.text),{versionAdapter:nativeVersionAdapter});
  assert.equal(cross.blocked,true);assert.ok(cross.outputs.every(o=>!o.name.endsWith('.cii')));
});
