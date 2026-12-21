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
