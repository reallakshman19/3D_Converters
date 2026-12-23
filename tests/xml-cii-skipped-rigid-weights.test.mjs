// Weight review "Skip blank": a part marked as 0 kg stays 0 kg in the XML the CII engine gets, on both step 10 routes.
// Model: one branch of the public EF-05 benchmark (its own source numbering, gaskets, valve and flanges).
// Expected values are rules, not calculated weights: skipped = 0, typed = as typed, everything else = the run without skips.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installWeightBasisXmlDom } from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import { collectXmlCiiRunWeightRows } from '../v045/converters/xml-cii2019-core/weight-match-model.js';
import { skippedRigidWeightParts } from '../v045/converters/xml-cii2019-core/rigid-weight-skip.js';
import { enrichStandaloneXmlForRun } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-standalone-run-parity-mds-restraints.js';
import { enrichStandaloneXmlForUxmlRoute, runUxmlSupportsStage } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-uxml-route.js';
import { weightsGone } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-weight-custody.js';
import { settingsParts, stageJob } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-uxml-stage-files.js';

installWeightBasisXmlDom(globalThis);
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const VALVE_REF = '=1006649732/119367';
const FULL = read('../Benchmarks/EF-05-PRO.TEST.xml');
const branchTexts = FULL.match(/<Branch>[\s\S]*?<\/Branch>/g);
const theBranch = branchTexts.find((b) => b.includes(VALVE_REF));
const SOURCE = FULL.slice(0, FULL.indexOf('<Branch>')) + theBranch + FULL.slice(FULL.lastIndexOf('</Branch>') + 9);
const textOf = (block, name) => (block.match(new RegExp(`<${name}>([^<]*)</${name}>`)) || ['', ''])[1].trim();
const BRANCH = textOf(theBranch, 'Branchname');
const masterRows = JSON.parse(read('../docs/Masters/wtValveweights.json'));
const SKIP = { skipped: true, weightKg: 0, reason: 'EXPLICIT_ZERO_MASS_SKIP_NO_SOURCE_AUTHORITY' };

/** The run's nodes by part and end, with their weight; everything else of the node as text. */
function nodesOf(xmlText) {
  return xmlText.match(/<Node(?: [^>]*)?>[\s\S]*?<\/Node>/g).map((n) => ({ ref: textOf(n, 'ComponentRefNo'), end: textOf(n, 'Endpoint'),
    weight: Number(textOf(n, 'Weight') || 0), rest: n.replace(/<Weight>[^<]*<\/Weight>/, '') }));
}
const configWith = (overrides = {}) => ({ weight: { masterRows }, overrides: { rating: { [BRANCH]: '300' }, ...overrides } });
const jobOf = (overrides, sourceText = SOURCE, stagedJsonText = '') => ({ sourceKind: 'xml', sourceName: 'EF-05-one-branch.xml', sourceText,
  stagedJsonText, supportConfigJson: JSON.stringify(configWith(overrides)), options: { outputMode: 'both' } });
const issues = collectXmlCiiRunWeightRows(SOURCE, '', configWith());
// Every row is skipped but the valve's: the valve is the control that keeps its automatic weight.
const skippedIssues = issues.filter((i) => i.componentRefNo !== VALVE_REF);
const skipAll = Object.fromEntries(skippedIssues.map((i) => [i.key, SKIP]));
const askedRefs = new Set(skippedIssues.map((i) => i.componentRefNo));
/**
 * The CII gets no element of 6 mm or less, so such a piece (here 3 mm gaskets) has no row and takes no weight once the
 * review is answered. Measured here from the positions in the run's own XML: the places in the list of nodes.
 */
function shortPieces(nodes) {
  const short = new Set();
  let from = null;
  nodes.forEach((n, i) => {
    if (!(Number(textOf(n.rest, 'NodeNumber')) > 0)) return;
    const at = textOf(n.rest, 'Position').split(/\s+/).map(Number);
    if (from && Math.hypot(...at.map((v, axis) => v - from[axis])) <= 6) short.add(i); else from = at;
  });
  return short;
}
const ROUTES = [['UXML route', enrichStandaloneXmlForUxmlRoute], ["today's route", enrichStandaloneXmlForRun]];

async function run(route, job) {
  const out = await route(job);
  assert.equal(out.applied, true, out.error);
  assert.equal(out.evidence.ok, true);
  return { out, nodes: nodesOf(out.xmlText) };
}

for (const [name, route] of ROUTES) {
  test(`${name}: every part skipped in the weight review stays 0 kg, and nothing else changes`, async () => {
    const plain = await run(route, jobOf());
    const skipped = await run(route, jobOf({ rigidWeightSkipped: skipAll }));
    const auto = plain.nodes.filter((n) => askedRefs.has(n.ref) && n.weight > 0);
    assert.ok(auto.length >= 5, `control: the automatic match weighs the asked parts when they are not skipped (${auto.length})`);
    assert.deepEqual(skipped.nodes.filter((n) => askedRefs.has(n.ref) && n.weight !== 0), []);
    assert.equal(skipped.nodes.length, plain.nodes.length);
    const short = shortPieces(plain.nodes);
    plain.nodes.forEach((n, i) => {
      assert.equal(skipped.nodes[i].rest, n.rest, `node ${i}: only weights may differ`);
      if (short.has(i)) assert.equal(skipped.nodes[i].weight, 0, `${n.ref} is on a piece the CII does not get`);
      else if (!askedRefs.has(n.ref)) assert.equal(skipped.nodes[i].weight, n.weight, `${n.ref} was not skipped`);
    });
    assert.ok(skipped.nodes.some((n) => n.weight > 0), 'control: parts nobody skipped keep their automatic weight');
  });

  test(`${name}: skipping one part leaves the others alone; a typed weight wins over a skip`, async () => {
    const plain = await run(route, jobOf());
    const weightOf = (nodes, ref) => nodes.filter((n) => n.ref === ref).map((n) => n.weight);
    const [one, typed] = issues.filter((i) => weightOf(plain.nodes, i.componentRefNo).some((w) => w > 0));
    const part = await run(route, jobOf({ rigidWeightSkipped: { [one.key]: SKIP, [typed.key]: SKIP }, rigidWeight: { [typed.key]: 41.5 } }));
    assert.ok(weightOf(part.nodes, one.componentRefNo).every((w) => w === 0));
    assert.ok(weightOf(part.nodes, typed.componentRefNo).includes(41.5));
    const others = (nodes) => nodes.filter((n, i) => ![one.componentRefNo, typed.componentRefNo].includes(n.ref) && !shortPieces(plain.nodes).has(i));
    assert.deepEqual(others(part.nodes), others(plain.nodes));
  });

  test(`${name}: a weight the source states is not removed, and a record that is not a 0 kg skip does nothing`, async () => {
    const ref = '=1006649732/119369'; // the flange after the valve: asked about, and still there after the gasket drop
    assert.ok(askedRefs.has(ref));
    const stated = SOURCE.replace(/<Node>[\s\S]*?<\/Node>/g, (n) => (textOf(n, 'ComponentRefNo') === ref && textOf(n, 'Endpoint') === '2'
      ? n.replace(/<Weight>[^<]*<\/Weight>/, '<Weight>77.25</Weight>') : n));
    assert.notEqual(stated, SOURCE);
    const kept = await run(route, jobOf({ rigidWeightSkipped: skipAll }, stated));
    const plain = await run(route, jobOf());
    assert.deepEqual(kept.nodes.filter((n) => n.ref === ref && n.end === '2').map((n) => n.weight), [77.25]);
    const bad = Object.fromEntries(issues.map((i) => [i.key, { ...SKIP, weightKg: 5 }]));
    assert.deepEqual((await run(route, jobOf({ rigidWeightSkipped: bad }))).nodes, plain.nodes);
  });
}

test('a weight in the staged JSON is not written on a skipped part either', async () => {
  const issue = issues.find((i) => i.componentRefNo === '=1006649732/119369');
  const block = SOURCE.match(/<Node>[\s\S]*?<\/Node>/g).find((n) => textOf(n, 'ComponentRefNo') === issue.componentRefNo && textOf(n, 'Endpoint') === '2');
  const [x, y, z] = textOf(block, 'Position').split(' ').map(Number);
  const staged = JSON.stringify([{ name: BRANCH, type: 'BRANCH', children: [{ type: 'SUPPORT',
    attributes: { NAME: '/PS-1', TYPE: 'ANCI', MDSDTXR: 'LINE STOP', WEIGHT: '12.5', POS: { x, y, z } } }] }]);
  const weightWith = async (overrides) => {
    const job = jobOf(overrides, SOURCE, staged);
    const config = JSON.parse(job.supportConfigJson);
    config.weight = { masterRows: [], sourceFields: ['WEIGHT'] };
    const { nodes } = await run(enrichStandaloneXmlForRun, { ...job, supportConfigJson: JSON.stringify(config) });
    return nodes.filter((n) => n.ref === issue.componentRefNo && n.end === '2').map((n) => n.weight);
  };
  assert.deepEqual(await weightWith({}), [12.5], 'control: the staged weight is written when the part is not skipped');
  assert.deepEqual(await weightWith({ rigidWeightSkipped: { [issue.key]: SKIP } }), [0]);
});

test('the Run record and the sub-stage XMLs of the UXML route carry the same 0 kg', async () => {
  const stage = await runUxmlSupportsStage(jobOf({ rigidWeightSkipped: skipAll }));
  for (const [name, xmlText] of Object.entries(stage.result.stages)) {
    assert.deepEqual(nodesOf(xmlText).filter((n) => askedRefs.has(n.ref) && n.weight > 0), [], name);
  }
  const rows = stage.result.engineeringProvenance.rows;
  const plain = (await runUxmlSupportsStage(jobOf())).result.engineeringProvenance;
  const count = stage.result.diagnostics.find((d) => d.type === 'rigid-weight-skip-kept').count;
  assert.ok(count > 0);
  assert.equal(plain.rows.length - rows.length, count);
  assert.equal(stage.result.engineeringProvenance.counts.values, rows.length);
  assert.equal(stage.result.engineeringProvenance.counts.byField.Weight, rows.filter((r) => r.field === 'Weight').length);
});

test('the "write every weight or make no CII" check does not take a skipped part for a lost weight', async () => {
  const { out } = await run(enrichStandaloneXmlForUxmlRoute, jobOf({ rigidWeightSkipped: skipAll }));
  assert.ok(out.weightCustody.beforeDrop, 'control: the check has the XML from before the short drop');
  assert.deepEqual(weightsGone([SOURCE, out.weightCustody.beforeDrop], out.xmlText, out.weightCustody.moved).lost, []);
});

test('stage files: a skip is a weight choice, so the file before Weight Match leaves it out', () => {
  const job = jobOf({ rigidWeightSkipped: { a: SKIP, b: SKIP }, rigidWeight: { b: 7 } });
  const parts = settingsParts(job);
  assert.deepEqual(parts.weightChoices, { a: SKIP, b: 7 });
  assert.equal('rigidWeightSkipped' in parts.previewEdits, false);
  const overrides = (stage) => JSON.parse(stageJob(job, stage).supportConfigJson).overrides;
  assert.equal('rigidWeightSkipped' in overrides('S3'), false);
  assert.ok(overrides('S3').rating);
  assert.deepEqual(overrides('S4').rigidWeightSkipped, { a: SKIP, b: SKIP });
});

test('a skipped part is followed by its reference or its place, never by a shared -1 number', () => {
  const node = (fields) => `<Node><NodeNumber>-1</NodeNumber><ComponentType>FLAN</ComponentType><Weight>0</Weight>${fields}</Node>`;
  const xml = `<P><Branch><Branchname>B1</Branchname>${node('<Endpoint>2</Endpoint><Position>1 2 3</Position>')}${node('<Endpoint>2</Endpoint><Position>9 2 3</Position>')}</Branch></P>`;
  const [first, second] = [...new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('Node')];
  const parts = skippedRigidWeightParts(xml, { overrides: { rigidWeightSkipped: { 'B1::2|1 2 3|FLAN': SKIP } } });
  assert.equal(parts.size, 1);
  assert.equal(parts.has('B1', first), true);
  assert.equal(parts.has('B1', second), false);
  assert.equal(parts.has('B2', first), false);
  const joined = xml.replace('<Position>1 2 3', '<ComponentRefNo>=1/2|=1/9</ComponentRefNo><Position>1 2 3');
  const withRef = skippedRigidWeightParts(joined, { overrides: { rigidWeightSkipped: { 'B1::=1/2|=1/9|2|1 2 3|FLAN': SKIP } } });
  const fields = (ref) => (_, name) => ({ ComponentRefNo: ref, Endpoint: '2', Position: '5 5 5', ComponentType: 'FLAN' })[name] || '';
  assert.equal(withRef.has('B1', {}, fields('=1/2')), true);
  assert.equal(withRef.has('B1', {}, fields('=1/9')), false);
  assert.throws(() => skippedRigidWeightParts('<P>', { overrides: { rigidWeightSkipped: { a: SKIP } } }), /source XML could not be parsed|malformed|unclosed/i);
});
