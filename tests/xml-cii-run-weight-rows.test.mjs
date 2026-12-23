// Weight review: every part the Run weighs has a row, and the answer given there is what the CII engine gets.
// Models: branches of the public EF-05 benchmark and a small benchmark header with gaskets after its valves.
// Expected values are rules, not calculated weights: typed = as typed, skipped = 0, no weight without a row.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { installWeightBasisXmlDom } from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import { rigidsByPart } from '../scripts/xml229-ef05-v045-run-route.mjs';
import { partsWithoutWeight, readSourceNodes } from '../scripts/xml229-v045-weight-source.mjs';
import { runWeightEnds } from '../v045/converters/xml-cii2019-core/run-weight-ends.js';
import { skippedRigidWeightParts } from '../v045/converters/xml-cii2019-core/rigid-weight-skip.js';
import { collectModeARigidWeightReviewIssues } from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-rigid-review-mode-a.js';
import { enrichStandaloneXmlForRun } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-standalone-run-parity-mds-restraints.js';
import { enrichStandaloneXmlForUxmlRoute } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-uxml-route.js';
import { startWeightsAddedByApp, weightsGone, withWeightFacts } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-weight-custody.js';
import { withPlainPipe } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-plain-pipe.js';

installWeightBasisXmlDom(globalThis);
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const textOf = (block, name) => (block.match(new RegExp(`<${name}>([^<]*)</${name}>`)) || ['', ''])[1].trim();
const branchesOf = (xml) => xml.match(/<Branch>[\s\S]*?<\/Branch>/g);
const nodeTexts = (xml) => xml.match(/<Node(?: [^>]*)?>[\s\S]*?<\/Node>/g);
const EF05 = read('../Benchmarks/EF-05-PRO.TEST.xml');
const HEADER = read('../Benchmarks/XML to CII 2014/TEST HEADER/GH-TESTHEADER-TY-04.xml');
const masterRows = JSON.parse(read('../docs/Masters/wtValveweights.json'));
const SKIP = { skipped: true, weightKg: 0 };

/** The first branch with a node that has all the given values; -1 numbers and blanks as the source writes them. */
function branchWith(wanted) {
  const has = (n) => Object.entries(wanted).every(([name, value]) => textOf(n, name) === value);
  const found = branchesOf(EF05).find((b) => nodeTexts(b).some(has));
  assert.ok(found, `EF-05 has no node like ${JSON.stringify(wanted)}`);
  return found;
}
const picked = new Set([
  branchWith({ ComponentType: 'VALV', Endpoint: '2', NodeNumber: '-1' }), branchWith({ ComponentType: 'INST', Endpoint: '2', NodeNumber: '-1' }),
  branchWith({ ComponentType: 'RIGID', Endpoint: '2', ConnectionType: 'CLOS' }), branchWith({ ComponentType: 'RIGID', Endpoint: '1', Rigid: '2' }),
]);
const EF05_PART = EF05.slice(0, EF05.indexOf('<Branch>')) + [...picked].join('\n') + EF05.slice(EF05.lastIndexOf('</Branch>') + 9);

// `on`: the Run page's "Plain pipe as pipe" switch; without it the rows and the CII are as before that switch.
const configFor = (xml, overrides = {}, on = false) => ({ ...(on ? { plainPipeAsPipe: true } : {}), weight: { masterRows },
  overrides: { rating: Object.fromEntries(branchesOf(xml).map((b) => [textOf(b, 'Branchname').replace(/&quot;/g, '"'), '300'])), ...overrides } });
const rowsOf = (xml, overrides, options, on) => collectModeARigidWeightReviewIssues({ sourceText: xml, stagedJsonText: '' }, configFor(xml, overrides, on), options);

const jobFor = (xml, overrides, on) => ({ sourceKind: 'xml', sourceName: 'model.xml', sourceText: xml, stagedJsonText: '',
  supportConfigJson: JSON.stringify(configFor(xml, overrides, on)), options: { outputMode: 'both' } });

/** The weights (kg) of the rigids in the CII itself, made as step 10 does; a refused run fails with the engine's words. */
async function ciiWeights(xml, overrides, on) {
  const job = jobFor(xml, overrides, on);
  const out = await enrichStandaloneXmlForUxmlRoute(job);
  assert.equal(out.applied, true, out.error);
  const { lost } = weightsGone([xml, out.weightCustody.beforeDrop].filter(Boolean), out.xmlText, out.weightCustody.moved);
  const bare = { ...job, supportConfigJson: JSON.stringify(on ? { plainPipeAsPipe: true } : {}) };
  const weighed = withWeightFacts(bare, lost, startWeightsAddedByApp(xml, out.xmlText));
  const facts = JSON.parse(withPlainPipe(weighed, xml, out.xmlText, JSON.parse(job.supportConfigJson)).supportConfigJson);
  const dir = mkdtempSync(join(tmpdir(), 'weight-rows-'));
  try {
    const [input, cii] = [join(dir, 'in.xml'), join(dir, 'out.cii')];
    writeFileSync(input, out.xmlText);
    const writer = fileURLToPath(new URL('../v045/converters/scripts/xml_to_cii2019_runtime_custody.py', import.meta.url));
    const done = spawnSync('python3', ['-B', writer, '--input', input, '--output', cii, '--weight-scale', '10', '--support-config-json', JSON.stringify(facts)], { encoding: 'utf8' });
    assert.ok(existsSync(cii), done.stderr || done.stdout || String(done.error));
    return rigidsByPart(readFileSync(cii, 'utf8')).map((rigid) => rigid.kg).filter((kg) => kg > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function run(route, xml, overrides) {
  const out = await route(jobFor(xml, overrides));
  assert.equal(out.applied, true, out.error);
  return branchesOf(out.xmlText).flatMap((b) => nodeTexts(b).filter((n) => Number(textOf(n, 'NodeNumber')) > 0).map((n, i) => ({ first: i === 0,
    ref: textOf(n, 'ComponentRefNo').split('|')[0], end: textOf(n, 'Endpoint'), rigid: textOf(n, 'Rigid') === '2', kg: Number(textOf(n, 'Weight') || 0) })));
}
/** The CII's weighted rigid elements: a rigid node with a weight and an element before it. */
const weighted = (nodes) => nodes.filter((n) => n.rigid && n.kg > 0 && !n.first);
const nameOf = (n) => `${n.ref || n.componentRefNo}_${n.end || n.endpoint}`;

for (const [model, xml] of [['EF-05 branches', EF05_PART], ['test header', HEADER]]) {
  test(`${model}: every part the Run weighs is asked about, once`, async () => {
    const rows = await rowsOf(xml);
    const auto = weighted(await run(enrichStandaloneXmlForUxmlRoute, xml));
    assert.ok(auto.length >= 10, `control: the Run weighs parts by itself (${auto.length})`);
    const asked = new Set(rows.map(nameOf));
    assert.deepEqual(auto.map(nameOf).filter((name) => !asked.has(name)), []);
    assert.equal(new Set(rows.map((r) => r.key)).size, rows.length);
  });

  for (const on of [false, true]) {
    test(`${model}, plain pipe ${on ? 'as pipe' : 'rigid'}: with every row answered, the CII has each answer once and no other weight`, async () => {
      const rows = await rowsOf(xml, undefined, undefined, on);
      const typed = Object.fromEntries(rows.map((r, i) => [r.key, 1000 + i]));
      const inCii = await ciiWeights(xml, { rigidWeight: typed }, on);
      assert.deepEqual(inCii.sort((a, b) => a - b), Object.values(typed));
      const skipped = Object.fromEntries(rows.map((r) => [r.key, SKIP]));
      assert.deepEqual(await ciiWeights(xml, { rigidWeightSkipped: skipped }, on), []);
    });
  }

  test(`${model}: a weight typed for plain pipe stays in the CII, and its row stays listed`, async () => {
    const asked = new Set((await rowsOf(xml, undefined, undefined, true)).map((r) => r.key));
    const plain = (await rowsOf(xml)).filter((r) => !asked.has(r.key));
    assert.ok(plain.length > 0 && plain.every((r) => r.runEndNote === 'Piece in front of this part'), `control: ${plain.map((r) => r.runEndNote)}`);
    const typed = Object.fromEntries(plain.map((r, i) => [r.key, 1000 + i]));
    const listed = new Set((await rowsOf(xml, { rigidWeight: typed }, { includeMapped: true }, true)).map((r) => r.key));
    assert.deepEqual(Object.keys(typed).filter((key) => !listed.has(key)), []);
    const inCii = new Set(await ciiWeights(xml, { rigidWeight: typed }, true));
    assert.deepEqual(Object.values(typed).filter((kg) => !inCii.has(kg)), []);
  });
}

test('the EF-05 model has each kind of part the review used to miss, named in its row', async () => {
  const rows = await rowsOf(EF05_PART);
  const kinds = new Set(rows.map((r) => `${r.componentType}_${r.endpoint} ${r.runEndNote}`));
  for (const kind of ['VALV_2 ', 'INST_2 ', 'RIGID_2 Rigid at the end of the branch', 'RIGID_1 Piece in front of this part']) assert.ok(kinds.has(kind), `${kind} in ${[...kinds]}`);
});

test('the whole of EF-05: 58 parts more, 48 pieces the CII does not get less', async () => {
  const rows = await rowsOf(EF05);
  const added = rows.filter((r) => r.runEndNote || ['VALV', 'INST'].includes(r.componentType));
  assert.equal(added.length, 58); // counted in the Run's XML: 25 valves, 14 instruments, 3 closed ends, 4 tees, 12 valve starts
  assert.equal(rows.length, 189 - 48 + 58);
});

test('the list is exactly what the browser checks work out from the source file, without app code', async () => {
  const files = ['EF-05-PRO.TEST.xml', 'Launcher_XML.xml', 'LAUNCHERTOPO.XML', 'WSW-2-RE-AFC.xml', 'XML to CII 2014/TEST HEADER/GH-TESTHEADER-TY-04.xml'];
  for (const file of files) {
    const xml = read(`../Benchmarks/${file}`);
    for (const plainPipe of [false, true]) {
      const listed = (await rowsOf(xml, undefined, undefined, plainPipe)).map((row) => `${row.componentRefNo}_${row.endpoint}`);
      assert.ok(listed.length > 0, file);
      assert.deepEqual(listed.sort(), partsWithoutWeight(readSourceNodes(xml), { plainPipe }).sort(), `${file}, plain pipe ${plainPipe ? 'as pipe' : 'rigid'}`);
    }
  }
});

test('an element that is only a blind with a source weight is not asked about; a weight typed for it before stays listed', async () => {
  // Read from the files: the end connection behind each weighted blind that has no weight of its own.
  for (const [file, blinds] of [['enriched', { '=67131094/66': 70 }], ['EF-05-PRO.TEST_enriched-3.xml', { '=1006649732/120959': 15.4, '=1006649732/120890': 15.4, '=1006649732/120644': 15.4 }]]) {
    const xml = read(`../Benchmarks/${file}`);
    const nodes = readSourceNodes(xml);
    for (const [ref, kg] of Object.entries(blinds)) {
      const at = nodes.findIndex((n) => n.ref === ref && n.endpoint === '2');
      assert.deepEqual([nodes[at - 1].type, nodes[at - 1].kg, nodes[at].kg], ['FBLI', kg, 0], `${file} ${ref}`);
    }
    const rows = await rowsOf(xml);
    assert.deepEqual(rows.filter((r) => blinds[r.componentRefNo]), [], file);
    const listed = rows.map((r) => `${r.componentRefNo}_${r.endpoint}`);
    assert.deepEqual(listed.sort(), partsWithoutWeight(nodes, { plainPipe: false }).sort(), file);
  }
  const xml = read('../Benchmarks/enriched');
  const key = '/BMOL-1000-PL-6"-O1610002(R-161001)-01/B1::260';
  const typed = await rowsOf(xml, { rigidWeight: { [key]: 29.292 } }, { includeMapped: true });
  assert.deepEqual(typed.filter((r) => r.key === key).map((r) => [r.componentRefNo, r.weight]), [['=67131094/66', 29.292]]);
});

test('the gasket after a valve is not asked about and takes no weight, also not one typed when it still had a row', async () => {
  const branch = [...picked].find((b) => nodeTexts(b).some((n) => textOf(n, 'ComponentType') === 'VALV' && textOf(n, 'Endpoint') === '2'));
  const nodes = nodeTexts(branch);
  const at = nodes.findIndex((n) => textOf(n, 'ComponentType') === 'VALV' && textOf(n, 'Endpoint') === '2');
  const gasketRef = textOf(nodes[at + 1], 'ComponentRefNo');
  assert.equal(textOf(nodes[at + 1], 'ComponentType'), 'GASK');
  const rows = await rowsOf(EF05_PART);
  assert.equal(rows.some((r) => r.componentRefNo === gasketRef), false);
  const valve = rows.find((r) => r.componentRefNo === textOf(nodes[at], 'ComponentRefNo') && r.endpoint === '2');
  const oldKey = `${valve.branchName}::${textOf(nodes[at + 2], 'NodeNumber')}`;
  for (const route of [enrichStandaloneXmlForRun, enrichStandaloneXmlForUxmlRoute]) {
    const out = await run(route, EF05_PART, { rigidWeight: { [valve.key]: 41.5, [oldKey]: 77 } });
    assert.deepEqual(out.filter((n) => n.ref === gasketRef && n.kg !== 0), []);
    assert.ok(out.some((n) => n.ref === valve.componentRefNo && n.end === '2' && n.kg === 41.5));
  }
});

test('a weight typed for a flange keeps the automatic weight off its other end, on both routes', async () => {
  const flange = (await rowsOf(HEADER)).find((r) => r.componentType === 'RIGID' && nodeTexts(HEADER).some((n) => textOf(n, 'ComponentRefNo') === r.componentRefNo && textOf(n, 'ComponentType') === 'FLAN'));
  for (const route of [enrichStandaloneXmlForRun, enrichStandaloneXmlForUxmlRoute]) {
    const kgOf = async (overrides) => (await run(route, HEADER, overrides)).filter((n) => n.ref === flange.componentRefNo).map((n) => n.kg).filter((kg) => kg > 0);
    assert.deepEqual(await kgOf({ rigidWeight: { [flange.key]: 41.5 } }), [41.5]);
  }
});

test('skipping the piece in front of a part leaves the part itself alone', () => {
  const node = (ref, end, number, x, type) => `<Node><NodeNumber>${number}</NodeNumber><ComponentType>${type}</ComponentType><Endpoint>${end}</Endpoint><ComponentRefNo>${ref}</ComponentRefNo><Position>${x} 0 0</Position></Node>`;
  const xml = `<P><Branch><Branchname>B</Branchname>${node('=1/1', '1', 10, 0, 'BRAN')}${node('=1/2', '1', -1, 50, 'VALV')}${node('=1/2', '2', -1, 300, 'VALV')}</Branch></P>`;
  const read1 = (n, name) => n[name] ?? '';
  const end = (Endpoint) => ({ ComponentRefNo: '=1/2', Endpoint });
  const skip = (key) => skippedRigidWeightParts(xml, { overrides: { rigidWeightSkipped: { [key]: SKIP } } });
  const start = skip('B::=1/2|1|50 0 0|VALV');
  assert.deepEqual([start.has('B', end('1'), read1), start.has('B', end('2'), read1)], [true, false]);
  const far = skip('B::=1/2|2|300 0 0|VALV');
  assert.deepEqual([far.has('B', end('1'), read1), far.has('B', end('2'), read1)], [true, true]);
});

test('which ends are asked about: not a stub of 6 mm or less, nor a weight or a non-rigid mark from the source', () => {
  const end = (over) => ({ ComponentType: 'VALV', ComponentRefNo: '=1/2', Endpoint: '1', NodeNumber: '-1', Rigid: '', ConnectionType: '', Weight: '0', Position: '50 0 0', ...over });
  const kinds = (over) => {
    const nodes = [end({ ComponentType: 'BRAN', ComponentRefNo: '=1/1', NodeNumber: '10', Position: '0 0 0' }), end(over), end({ Endpoint: '2', Position: '300 0 0' })];
    return [...runWeightEnds(nodes, (n, name) => n[name]).added].map(([n, { kind, lengthMm }]) => `${kind}${n.Endpoint}:${lengthMm}`);
  };
  assert.deepEqual(kinds({}), ['start1:50', 'far2:250']);
  assert.deepEqual(kinds({ Position: '6 0 0' }), ['far2:294']);
  assert.deepEqual(kinds({ Position: '0 0 0' }), ['far2:300']);
  assert.deepEqual(kinds({ Rigid: '1' }), ['far2:250']);
  assert.deepEqual(kinds({ Weight: '12' }), ['far2:250']);
  assert.deepEqual(kinds({ ComponentType: 'GASK' }), ['far2:250']);
});
