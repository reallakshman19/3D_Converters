// v0.45: a weight the app matched to a branch's own connection node (RIGID, no weight in the source) is no component's.
// It is named in the Run log and does not stop the CII; every other lost weight still does. And a blind flange's weight
// from the source goes before the app's match on the element the blind lies in (Owner 23 Dec 2026).
// The real file is Benchmarks/enriched with the shipped weight master, as on a default Run. Its expected weights are read
// from the source by scripts/xml229-v045-weight-source.mjs, which uses no app module. The small documents are HAND cases.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { installWeightBasisXmlDom } from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import { collectXmlCiiRunWeightRows, xmlCiiWeightReviewNodeOverrideKey } from '../v045/converters/xml-cii2019-core/weight-match-model.js';
import { enrichStandaloneXmlForUxmlRoute } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-uxml-route.js';
import { runXmlCii2019WorkflowService } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-workflow-service.js';
import { LOST_WEIGHTS_KEY } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-weight-custody.js';
import { BLIND_BRANCH_WEIGHTS_KEY, CONNECTION_WEIGHTS_KEY } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-connection-weights.js';
import { ciiRigidWeights, readSourceNodes } from '../scripts/xml229-v045-weight-source.mjs';

installWeightBasisXmlDom(globalThis);
const repo = fileURLToPath(new URL('../', import.meta.url));
const WRITER = path.join(repo, 'v045/converters/scripts/xml_to_cii2019_runtime_custody.py');
const kgOf = (values) => values.map((v) => Number(v.toFixed(3))).sort((a, b) => a - b);

/** The writer's command line on one XML: {cii, log, refusal}. */
function write(xmlText, config) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v045-connections-'));
  try {
    const input = path.join(dir, 'in.xml'), out = path.join(dir, 'out.cii');
    fs.writeFileSync(input, xmlText);
    const done = spawnSync(process.env.PYTHON || 'python', ['-B', WRITER, '--input', input, '--output', out, '--weight-scale', '10',
      '--support-config-json', JSON.stringify(config), '--split-condensed-valve-flange'], { encoding: 'utf8', env: { ...process.env, TMPDIR: dir } });
    assert.equal(done.status === 0, fs.existsSync(out), done.stderr.slice(-600));
    return { cii: done.status === 0 ? fs.readFileSync(out, 'utf8') : null, log: done.stdout, refusal: done.stderr.match(/CII_WEIGHT_NOT_WRITTEN.*/)?.[0] || null };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** A Run up to the engine: the config the engine gets, the XML it gets and the Run's log lines about weights. */
async function runTo(sourceText, config, runParityEnricher) {
  let engine = null;
  const result = await runXmlCii2019WorkflowService({ sourceKind: 'xml', sourceName: 'x.xml', sourceText, stagedJsonText: '',
    supportConfigJson: JSON.stringify(config), options: { outputMode: 'both', splitCondensedValveFlange: true } }, { runParityEnricher,
    engineRunner: async (job) => { engine = job; return { ok: false, error: 'stop', logs: [] }; } });
  const { weight, ...facts } = JSON.parse(engine.supportConfigJson); // the master rows are too long for a command line
  return { facts, xmlText: engine.sourceText, logs: (result.logs || []).map((l) => (typeof l === 'string' ? l : l.message || l.text || '')).filter((l) => /weight\(s\) the app matched/.test(l)) };
}

/** The settings of a default Run with the shipped weight master. */
const defaultConfig = () => ({ schema: 'xml-cii-2019-standalone-support-config/v1',
  weight: { masterRows: JSON.parse(fs.readFileSync(path.join(repo, 'docs/Masters/wtValveweights.json'), 'utf8')), boreRegex: '', boreGroup: 1, tokenDelimiter: '-', boreTokenIndex: '3' },
  linelist: { branchNameRegex: '', lineNoGroup: 1, tokenDelimiter: '-', lineKeyTokenPositions: '', lineKeyJoiner: '' },
  rating: { pipingClassRegex: '', pipingClassGroup: 1, ratingRegex: '', ratingGroup: 1, tokenDelimiter: '-', pipingClassTokenIndex: 4,
    ratingSequence: [['200', '20000'], ['150', '15000'], ['100', '10000'], ['25', '2500'], ['15', '1500'], ['5', '5000'], ['1', '150'], ['3', '300'], ['6', '600'], ['9', '900']] } });

test('Benchmarks/enriched, default Run with the shipped weight master: a CII with every source weight, the app\'s 9 matches named', async () => {
  const source = fs.readFileSync(path.join(repo, 'Benchmarks/enriched'), 'utf8');
  const { facts, xmlText, logs } = await runTo(source, defaultConfig(), enrichStandaloneXmlForUxmlRoute);
  assert.equal(facts[LOST_WEIGHTS_KEY], undefined);
  const { cii, log, refusal } = write(xmlText, facts);
  assert.equal(refusal, null);

  const rows = readSourceNodes(source);
  const nodesIn = (line) => [...line.matchAll(/ node (-?\d+) \(([\d.]+) kg\)/g)];
  const ends = nodesIn(logs.join()), starts = nodesIn(log.match(/.*matched to a branch's start connection.*/)?.[0] || '');
  assert.deepEqual([logs.length, ends.length, starts.length], [1, 7, 2]);
  assert.match(logs[0], /316\.737 kg in total/); // by hand: 240 + 33 + 7 + 15.737 + 7 + 7 + 7
  for (const [, number] of ends) {
    const connection = rows.filter((n) => n.type === 'RIGID' && String(n.number) === number);
    assert.ok(connection.length > 0 && connection.every((n) => !(n.kg > 0)), `the source gives connection ${number} no weight`);
  }

  // Each component weight of the source once. The 18 inch blind (348.684) and its flange (259) share an element.
  const each = [...new Map(rows.filter((n) => n.kg > 0 && n.type !== 'GASK').map((n) => [`${n.branch} ${n.ref} ${n.kg}`, n.kg])).values()];
  assert.equal(each.length, 67);
  for (const kg of [348.684, 259]) each.splice(each.indexOf(kg), 1);
  assert.deepEqual(kgOf(ciiRigidWeights(cii).filter(Boolean).map((v) => v / 10)), kgOf([...each, 607.684]));
  assert.match(log, /node -1 70 kg: CII element 259-260 has 70 kg, not the 117\.085 kg the app matched/);
});

const node = (n, y, { kg = 0, rigid = '', type = 'PIPE', ref = `R${n}-${y}`, end = 2 } = {}) => `<Node><NodeNumber>${n}</NodeNumber>`
  + `<NodeName></NodeName><Endpoint>${end}</Endpoint><Rigid>${rigid}</Rigid><ComponentType>${type}</ComponentType><Weight>${kg}</Weight>`
  + `<ComponentRefNo>${ref}</ComponentRefNo><OutsideDiameter>60.3</OutsideDiameter><WallThickness>3.9</WallThickness><Position>0 ${y} 0</Position></Node>`;
const xml = (nodes) => '<?xml version="1.0"?><PipeStressExport xmlns="http://aveva.com/pipeStress116.xsd"><Pipe><Branch>'
  + `<Branchname>/B1</Branchname>${nodes.join('')}</Branch></Pipe></PipeStressExport>`;
const connection = (n, y, kg, end, more = {}) => node(n, y, { kg, rigid: 2, type: 'RIGID', ref: 'BRANCH', end, ...more });

/** A branch 10 - 20 - valve - its end connection at the valve's end. The app matched `matched` kg to the connection. */
async function endCase({ given = 0, matched = 240, valve = 342, last = {}, overrides = {} } = {}) {
  const head = [node(10, 0), node(20, 100), node(30, 662, { kg: valve, rigid: 2, type: 'VALV', ref: 'V' })];
  const source = xml([...head, connection(30, 662, given, 2, last)]);
  const parity = async () => ({ applied: true, error: null, evidence: { ok: true, engineInputDigest: 'x' }, logs: [], stats: {}, xmlText: xml(head),
    weightCustody: { beforeDrop: xml([...head, connection(30, 662, matched, 2, last)]), moved: [], dropped: [{ branchName: '/B1', NodeNumber: 30, into: 30, lengthMm: 0 }] } });
  const { facts, logs } = await runTo(source, { overrides: overrides(source) }, parity);
  return { lost: (facts[LOST_WEIGHTS_KEY] || []).map((n) => n.weight), logs };
}
const none = () => ({});

test('an end connection: listed only when the source gives nothing, nobody chose it and the part beside it has its weight', async () => {
  const listed = await endCase({ overrides: none });
  assert.deepEqual(listed.lost, []);
  assert.match(listed.logs[0], /^Component weights: 1 weight\(s\).*240 kg in total.*\/B1 node 30 \(240 kg\)\.$/);

  const refused = { lost: [240], logs: [] };
  assert.deepEqual(await endCase({ given: 240, overrides: none }), refused, 'the source gives the weight');
  assert.deepEqual(await endCase({ valve: 0, overrides: none }), refused, 'the valve beside it has no weight');
  assert.deepEqual(await endCase({ last: { type: 'FLAN' }, overrides: none }), refused, 'a flange is a component');
  assert.deepEqual(await endCase({ last: { ref: '' }, overrides: none }), refused, 'no reference: in doubt');
  const typed = (source) => {
    const last = [...new DOMParser().parseFromString(source, 'application/xml').getElementsByTagName('Node')].at(-1);
    return { rigidWeight: { [xmlCiiWeightReviewNodeOverrideKey('/B1', last, 3)]: 240 } };
  };
  assert.deepEqual(await endCase({ overrides: typed }), refused, 'typed or picked in the weight review');
});

test('a start connection: separate app matches from unresolved weights and still write CII', async () => {
  const text = (kg, valve = 33) => xml([connection(10, 0, kg, 1), node(20, 295, { kg: valve, rigid: 2, type: 'VALV', ref: 'V' }), node(30, 800)]);
  const parity = (prepared) => async () => ({ applied: true, error: null, evidence: { ok: true, engineInputDigest: 'x' }, logs: [], stats: {}, xmlText: prepared });
  const matched = await runTo(text(0), {}, parity(text(133.747)));
  assert.deepEqual(matched.facts[CONNECTION_WEIGHTS_KEY], [{ branch: '/B1', nodeNumber: '10', weight: 133.747 }]);
  const { cii, log } = write(matched.xmlText, matched.facts);
  assert.deepEqual(ciiRigidWeights(cii), [330]);
  assert.match(log, /CII_WEIGHT_NOT_IN_CII 1 weight\(s\) the app matched to a branch's start connection, 133\.747 kg in total.*\/B1 node 10 \(133\.747 kg\)\./);

  const given = await runTo(text(133.747), {}, parity(text(133.747)));
  assert.equal(given.facts[CONNECTION_WEIGHTS_KEY], undefined);
  const givenResult = write(given.xmlText, given.facts);
  assert.ok(givenResult.cii?.includes('#$ ELEMENTS'));
  assert.equal(givenResult.refusal, null);
  assert.match(givenResult.log, /CII_WEIGHT_NOT_WRITTEN:.*\/B1 node 10 \(133\.747 kg\)/, 'the source gives the weight');
  const bare = await runTo(text(0, 0), {}, parity(text(133.747, 0)));
  const bareResult = write(bare.xmlText, bare.facts);
  assert.ok(bareResult.cii?.includes('#$ ELEMENTS'));
  assert.equal(bareResult.refusal, null);
  assert.match(bareResult.log, /CII_WEIGHT_NOT_WRITTEN:.*\/B1 node 10 \(133\.747 kg\)/, 'the valve after it has no weight');
});

test('EF-05-PRO.TEST_enriched-3, default Run: three 4 inch blinds keep the 15.4 kg of the source, not the 14 kg the app matched', async () => {
  const source = fs.readFileSync(path.join(repo, 'Benchmarks/EF-05-PRO.TEST_enriched-3.xml'), 'utf8');
  assert.equal(readSourceNodes(source).filter((n) => n.type === 'FBLI' && n.kg === 15.4).length, 3);
  const { facts, xmlText } = await runTo(source, defaultConfig(), enrichStandaloneXmlForUxmlRoute);
  const { cii, log } = write(xmlText, facts);
  assert.equal(ciiRigidWeights(cii).filter((v) => v === 154).length, 3);
  assert.equal((log.match(/has 15\.4 kg, not the 14 kg the app matched/g) || []).length, 3);
});

/** A flange, a 70 kg blind of 70.5 mm and the branch's end connection (or, `next`, the start of a flange) at the blind's end. */
async function blindCase({ given = 0, matched = 117.085, overrides = none, next = false } = {}) {
  const text = (kg) => xml([node(10, 0), node(20, 100), node(30, 259, { kg: 43, rigid: 2, type: 'FLAN', ref: 'F' }),
    node(-1, 262.2, { type: 'FBLI', ref: 'BL', end: 1 }), node(-1, 332.7, { kg: 70, type: 'FBLI', ref: 'BL' }),
    ...(next ? [node(40, 332.7, { kg, rigid: 2, type: 'FLAN', ref: 'F2', end: 1 }), node(50, 418.7, { kg: 43, rigid: 2, type: 'FLAN', ref: 'F2' })]
      : [connection(40, 332.7, kg, 2)]), node(90, 900)]);
  const parity = async () => ({ applied: true, error: null, evidence: { ok: true, engineInputDigest: 'x' }, logs: [], stats: {}, xmlText: text(matched) });
  const { facts, xmlText } = await runTo(text(given), { overrides: overrides(text(given)) }, parity);
  const { cii, log, refusal } = write(xmlText, facts);
  assert.equal(refusal, null);
  return { named: (facts[BLIND_BRANCH_WEIGHTS_KEY] || []).map((n) => n.weight), kg: ciiRigidWeights(cii).map((v) => v / 10), kept: /its own weight is kept/.test(log) };
}

test('the review leaves out exactly the elements that get the blind\'s weight', () => {
  const kinds = (nodes, config = {}) => collectXmlCiiRunWeightRows(xml(nodes), '', { weight: { masterRows: [] }, ...config }).map((r) => Number(r.nodeNumber));
  const flange = node(30, 259, { kg: 43, rigid: 2, type: 'FLAN', ref: 'F' });
  const blind = (over = {}, far = 332.7, start = 262.2) => [node(-1, start, { type: 'FBLI', ref: 'BL', end: 1 }), node(-1, far, { kg: 70, type: 'FBLI', ref: 'BL', ...over })];
  const upTo = (parts, end = connection(40, 332.7, 0, 2)) => [node(10, 0), node(20, 100), flange, ...parts, end];
  assert.deepEqual(kinds(upTo(blind())), []);
  assert.deepEqual(kinds(upTo(blind({ kg: 0 }))), [40], 'the source gives the blind no weight');
  assert.deepEqual(kinds(upTo(blind({}, 320))), [40], 'the element goes on after the blind');
  assert.deepEqual(kinds(upTo(blind({}, 332.7, 280))), [40], 'the element starts before the blind');
  assert.deepEqual(kinds(upTo(blind({ rigid: 2 }))), [40], 'a weight marked rigid is written as every other');
  assert.deepEqual(kinds(upTo([...blind({}, 300), node(-1, 332.7, { kg: 9, type: 'FBLI', ref: 'BL2' })])), [40], 'two blinds');
});

test('a blind\'s source weight goes before the app\'s match on its element; a typed or source weight there stays', async () => {
  assert.deepEqual(await blindCase(), { named: [117.085], kg: [43, 70], kept: false });
  assert.deepEqual(await blindCase({ next: true }), { named: [117.085], kg: [43, 70, 43], kept: false }, 'the element ends at a flange start');
  assert.deepEqual(await blindCase({ given: 117.085 }), { named: [], kg: [43, 117.085], kept: true }, 'the source gives that node the weight');
  const typed = (source) => {
    const at = [...new DOMParser().parseFromString(source, 'application/xml').getElementsByTagName('Node')];
    return { rigidWeight: { [xmlCiiWeightReviewNodeOverrideKey('/B1', at[5], 5)]: 117.085 } };
  };
  assert.deepEqual(await blindCase({ overrides: typed }), { named: [], kg: [43, 117.085], kept: true }, 'typed or picked in the weight review');
});
