// E5b follow-up (review of PR 445): with "UXML route" on, step 10 runs only the UXML supports stage. Its parity check must
// still (1) hold the Run when the stage's XML and the expectations disagree, (2) expect the walls the source states,
// (3) expect the values a transfer protected, and (4) show the stage's support warnings as today's route did.
// GOLDEN-30 is an invented benchmark (tests/fixtures/uxml-golden-30, copied from XML_Compare_Utilities).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installWeightBasisXmlDom } from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import { expectStandaloneProcessParity } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-standalone-run-parity.js';
import { enrichStandaloneXmlForRun } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-standalone-run-parity-mds-restraints.js';
import { enrichStandaloneXmlForUxmlRoute } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-uxml-route.js';

installWeightBasisXmlDom(globalThis);

const G30 = new URL('./fixtures/uxml-golden-30/', import.meta.url);
const read = (name) => readFileSync(new URL(name, G30), 'utf8');
const g30 = (extra = {}) => ({ sourceKind: 'xml', sourceName: 'golden-30.xml', sourceText: read('golden-30.xml'), stagedJsonText: '',
  supportConfigJson: '{}',
  // J plan: the drop and join off, so the comparison with today's route is like for like (GOLDEN-30 drops 8 nodes).
  options: { outputMode: 'both', topology: { shortDropMm: false, endJoinMm: false } }, ...extra });
const key = (e) => [e.scope, e.branchName, e.nodeNumber ?? '', e.nodeOrdinal ?? '', [e.path].flat().join('/')].join('|');
const warnings = (out) => (out.diagnostics || []).filter((d) => d?.type === 'staged-support-unmatched').map((d) => `${d.code} ${d.message}`);
const wallsBySize = (out) => (out.diagnostics || []).filter((d) => d?.type === 'standalone-node-wall-by-size').map((d) => JSON.stringify(d));

test('GOLDEN-30 with staged JSON: the stage\'s support warnings and the source walls are today\'s', async () => {
  const job = g30({ stagedJsonText: read('golden-30_staged.json'), supportConfigJson: read('golden-30-job-config.json') });
  const out = await enrichStandaloneXmlForUxmlRoute(job);
  const today = await enrichStandaloneXmlForRun(job);
  assert.equal(out.applied, true, out.error);
  assert.equal(today.applied, true, today.error);
  // (4) The same warnings, worded as today's route words them, in the diagnostics and the log.
  assert.ok(warnings(out).length > 0, 'GOLDEN-30 with staged JSON has an unmatched support');
  assert.deepEqual(warnings(out), warnings(today));
  assert.deepEqual(out.logs.filter((l) => /^Warning SUPPORT_/.test(l)), today.logs.filter((l) => /^Warning SUPPORT_/.test(l)));
  assert.deepEqual(wallsBySize(out), wallsBySize(today));
  // (2) The walls GOLDEN-30's source states win over the class master's wall by size, in the expectations too.
  const plain = await expectStandaloneProcessParity(out.xmlText, JSON.parse(job.supportConfigJson), job.stagedJsonText, []);
  const bySize = new Map(plain.expectedEntries.map((e) => [key(e), e.expected]));
  const walls = out.expectedEntries.filter((e) => e.source === 'source-xml-wall' && bySize.get(key(e)) !== e.expected);
  assert.ok(walls.length > 0, 'a source wall differs from the wall by size');
  const expectedToday = new Map(today.expectedEntries.map((e) => [key(e), e.expected]));
  for (const e of walls) assert.equal(e.expected, expectedToday.get(key(e)), key(e));
});

test('a value the transfer protected is expected as the transfer wrote it, and kept', async () => {
  let sourceText = read('golden-30.xml');
  const branch = sourceText.match(/<Branchname>([^<]*)<\/Branchname>/)[1];
  // GOLDEN-30 states no hydro pressure; the transfer wrote one on the first branch (step 10 would write 0).
  sourceText = sourceText.replace('<Pressure9>0</Pressure9>', '<Pressure9>0</Pressure9><HydroPressure>123.4</HydroPressure>');
  sourceText = sourceText.replace(/(<\?xml[^>]*\?>)/, `$1<!--TOPOFIX-TRANSFER-PROTECT ${JSON.stringify({ v: 1, branches: { [branch]: ['Pressure/HydroPressure'] } })}-->`);
  const out = await enrichStandaloneXmlForUxmlRoute(g30({ sourceText }));
  assert.equal(out.applied, true, out.error);
  const entry = out.expectedEntries.find((e) => e.scope === 'branch' && e.branchName === branch && [e.path].flat().join('/') === 'Pressure/HydroPressure');
  assert.equal(entry?.source, 'transfer-protection');
  assert.equal(entry.expected, '123.4');
  assert.match(out.xmlText, /TOPOFIX-TRANSFER-PROTECT/, 'the note is carried to the Enriched XML');
  assert.match(out.xmlText, /<HydroPressure>123\.4</);
});

// (1) The stage and today's preview follow the same rules, so no input makes them disagree; the hold is checked with one
// planted wrong expectation (Node's module mocks, in a child process so this file's own modules stay real). "Engine reads
// UXML" is turned on in the child, so a released Run hands the engine its document: the control run (nothing planted) must
// get one, the held Run must not (review of PR 446, round 1).
test('a parity mismatch on the stage\'s XML holds the Run: no engine input', () => {
  const dir = new URL('../v045/tabs/xml-cii-2019-standalone/', import.meta.url).href;
  const script = `
    import { mock } from 'node:test';
    import { readFileSync } from 'node:fs';
    const P = ${JSON.stringify(dir + 'xml-cii-standalone-run-parity.js')};
    const real = await import(P + '?real');
    mock.module(P, { namedExports: { ...real, expectStandaloneProcessParity: async (...args) => {
      const r = await real.expectStandaloneProcessParity(...args);
      if (!globalThis.plant) return r;
      const i = r.expectedEntries.findIndex((e) => e.scope === 'node' && [e.path].flat().join('/') === 'CorrosionAllowance');
      r.expectedEntries[i] = { ...r.expectedEntries[i], expected: '9.876' };
      return r;
    } } });
    globalThis.localStorage = { getItem: (k) => (k === 'xmlCii.engineReadsUxml' ? 'on' : null) };
    const { installWeightBasisXmlDom } = await import(${JSON.stringify(new URL('../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js', import.meta.url).href)});
    installWeightBasisXmlDom(globalThis);
    const { enrichStandaloneXmlForUxmlRoute } = await import(${JSON.stringify(dir + 'xml-cii-uxml-route.js')});
    const sourceText = readFileSync(new URL(${JSON.stringify(new URL('golden-30.xml', G30).href)}), 'utf8');
    const run = async (plant) => {
      globalThis.plant = plant;
      const out = await enrichStandaloneXmlForUxmlRoute({ sourceKind: 'xml', sourceName: 'golden-30.xml', stagedJsonText: '',
        supportConfigJson: '{}', options: { outputMode: 'both' }, sourceText });
      return { applied: out.applied, error: out.error, ok: out.evidence?.ok, mismatches: out.evidence?.mismatchCount,
        engineUxml: out.engineUxml !== undefined, last: out.logs.at(-1) };
    };
    process.stdout.write(JSON.stringify({ released: await run(false), held: await run(true) }));`;
  const r = spawnSync(process.execPath, ['--experimental-test-module-mocks', '--no-warnings', '--input-type=module', '-e', script],
    { encoding: 'utf8', timeout: 300000 });
  assert.equal(r.status, 0, r.error ? String(r.error) : r.stderr);
  const { released, held } = JSON.parse(r.stdout);
  // Control: nothing planted, the Run is released and the engine gets the UXML document.
  assert.equal(released.applied, true, released.error);
  assert.equal(released.engineUxml, true);
  assert.equal(held.applied, false);
  assert.equal(held.ok, false);
  assert.equal(held.mismatches, 1);
  assert.equal(held.engineUxml, false);
  assert.equal(held.error, 'UXML route blocked 1 parity mismatch(es) on the UXML stage\'s XML.');
  assert.match(held.last, /Engine input was not released/);
});
