// J plan (Owner 2 Dec 2026, "yes, build"; "Both (A)"): with the UXML route on, step 10 runs XCU's short drop and end
// join after the supports stage and before the CII engine. EF-05's case in small: branch A ends 20 (flange) -> 31 (a
// 3 mm tail) and 30 starts branch B at the tail's place: the tail is dropped, then the loose flange end 20 joins 30.
// The engine's XML and the Enriched XML's document both get it, with the same node ids; the stage files stop before it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { installWeightBasisXmlDom } from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import { activeRestraintRecords } from '../tabs/xml-cii-2019-standalone/xml-cii-active-restraint-journal.js';
import { enrichStandaloneXmlForUxmlRoute, runUxmlSupportsStage, topologyCarried, topologyLog } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-uxml-route.js';
import {
  END_JOIN_STORAGE_KEY, readMm, saveTolerance, SHORT_DROP_STORAGE_KEY, topologyTolerances,
} from '../v045/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-topology-tolerances.js';

installWeightBasisXmlDom(globalThis);

const NS = ' xmlns="http://aveva.com/pipeStress116.xsd"';
const node = ([n, x, y, z, type = 'PIPE']) => `<Node><NodeNumber>${n}</NodeNumber><NodeName></NodeName><ComponentType>${type}</ComponentType>`
  + `<Position>${x} ${y} ${z}</Position><OutsideDiameter>114.3</OutsideDiameter><WallThickness>6.02</WallThickness></Node>`;
const branch = (name, nodes, between = '') => `<Branch><Branchname>/T/${name}</Branchname>${nodes.map(node).join(between)}</Branch>`;
const EF05_LIKE = [['A', [[5, 0, -500, 0], [10, 0, 0, 0], [20, 0, 86, 0, 'FLAN'], [31, 0, 89, 0]]],
  ['B', [[30, 0, 89, 0], [40, 0, 389, 0], [50, 300, 389, 0]]], ['C', [[50, 300, 389, 0], [5, 0, -500, 0]]]];
const xmlOf = (branches, between = '') => `<?xml version="1.0"?>\n<PipeStressExport${NS}><Pipe>`
  + branches.map(([n, nodes]) => branch(n, nodes, between)).join('') + '</Pipe></PipeStressExport>';
const config = { weight: { enabled: false }, pipingClass: { enabled: false }, material: { enabled: false } };
const job = (sourceText, options = {}) => ({ sourceKind: 'xml', sourceName: 't.xml', sourceText, stagedJsonText: '',
  supportConfigJson: JSON.stringify(config), options: { outputMode: 'both', splitCondensedValveFlange: false, ...options } });
const numbers = (xmlText) => [...new DOMParser().parseFromString(xmlText, 'application/xml').getElementsByTagName('NodeNumber')]
  .map((e) => Number(e.textContent));
const uidsOf = (doc) => doc.pipelines.flatMap((p) => p.components.flatMap((c) => [c.uid, ...(c.restraints || []).map((r) => r.uid)])).sort();

test('the 3 mm tail is dropped and the flange end joins 30: in the engine XML, both documents and the record', async () => {
  const stage = await runUxmlSupportsStage(job(xmlOf(EF05_LIKE)));
  const t = stage.changes.topology;
  assert.equal(t.made, true);
  assert.deepEqual(t.settings, { shortDropMm: 6, endJoinMm: 7 }, 'no browser storage: the defaults');
  assert.deepEqual(t.dropped.map((d) => [d.NodeNumber, d.into, d.lengthMm]), [[31, 20, 3]]);
  assert.deepEqual(t.joined.map((j) => [j.from, j.into, j.distanceMm, j.rule]), [[20, 30, 3, 'unique']]);
  assert.deepEqual(t.listed, []);
  assert.deepEqual(t.steps.map((s) => s.stage), ['short-drop', 'end-join']);
  assert.deepEqual(numbers(stage.xmlText), [5, 10, 30, 30, 40, 50, 50, 5], 'the engine XML: A ends at 30');
  assert.equal(stage.result.xmlText, stage.xmlText);
  assert.deepEqual(uidsOf(stage.engineUxml), uidsOf(stage.namesUxml), 'the same node and support ids in both documents');
  assert.equal(t.revision, stage.namesUxml.revision.id);
  // The sidecar's chain runs on to the joined document; the stage files' chain stops at the supports, as before.
  assert.deepEqual(stage.fullChain.deltas.slice(-2).map((d) => d.stage), ['short-drop', 'end-join']);
  assert.equal(stage.fullChain.deltas.at(-1).result, stage.namesUxml.revision.id);
  assert.deepEqual(stage.fullChain.deltas.slice(0, -2), stage.chain.deltas);
  assert.ok(!stage.chain.deltas.some((d) => ['short-drop', 'end-join'].includes(d.stage)));
});

test('the step 10 run: the CII input carries the joins and the log says so', async () => {
  const out = await enrichStandaloneXmlForUxmlRoute(job(xmlOf(EF05_LIKE)));
  assert.equal(out.applied, true, out.logs.join('\n'));
  assert.deepEqual(numbers(out.xmlText), [5, 10, 30, 30, 40, 50, 50, 5]);
  assert.ok(out.logs.some((l) => l.startsWith('UXML route: short drop removed 1 node(s) on elements of 6 mm or less')
    && l.includes('end join joined 1 loose end(s) within 7 mm (20->30)') && l.includes('0 listed, not joined')), out.logs.join('\n'));
});

test('the tolerances: the job\'s, or the step 10 boxes; a second run on the result changes nothing', async () => {
  // At 2 mm nothing is dropped; the tail 31 and 30 are two loose ends at one point (0 mm): they join.
  const tight = await runUxmlSupportsStage(job(xmlOf(EF05_LIKE), { topology: { shortDropMm: 2, endJoinMm: 2 } }));
  assert.deepEqual([tight.changes.topology.settings, tight.changes.topology.dropped], [{ shortDropMm: 2, endJoinMm: 2 }, []]);
  assert.deepEqual(tight.changes.topology.joined.map((j) => [j.from, j.into, j.distanceMm]), [[31, 30, 0]]);
  assert.deepEqual(numbers(tight.xmlText), [5, 10, 20, 30, 30, 40, 50, 50, 5]);
  // The drop changed nothing but the join did: both steps stay, each starting where the one before ended, and the Run
  // record's steps run on to the document the engine's steps start from.
  for (const run of [tight, await runUxmlSupportsStage(job(xmlOf(EF05_LIKE)))]) {
    const ds = run.fullChain.deltas;
    assert.ok(ds.every((d, i) => i === 0 || d.base === ds[i - 1].result), 'one unbroken chain');
    assert.deepEqual(run.changes.steps.slice(-2).map((s) => [s.stage, s.result]), ds.slice(-2).map((d) => [d.stage, d.result]));
    assert.equal(run.changes.revision, run.namesUxml.revision.id);
  }
  assert.deepEqual(tight.changes.topology.steps.map((s) => [s.stage, s.ops > 0]), [['short-drop', false], ['end-join', true]]);
  const again = await runUxmlSupportsStage(job((await runUxmlSupportsStage(job(xmlOf(EF05_LIKE)))).xmlText));
  assert.deepEqual([again.changes.topology.dropped, again.changes.topology.joined, again.changes.topology.steps], [[], [], []]);
  // Nothing to drop or join: the documents are as the supports left them (same revision, no step to the engine's).
  assert.equal(again.fullChain, again.chain);
  assert.equal(again.preTopology, null);
  assert.equal(again.changes.revision, again.chain.deltas.at(-1).result);
  assert.equal(again.namesUxml.revision.id, again.changes.revision);
});

test('text between nodes: the drop and join do not run, the supports stay recorded, the log says why', async () => {
  const stage = await runUxmlSupportsStage(job(xmlOf(EF05_LIKE, '<Extra>keep</Extra>')));
  assert.equal(stage.changes.made, true, 'the supports are still recorded on the document');
  assert.deepEqual(stage.changes.topology, { made: false, settings: { shortDropMm: 6, endJoinMm: 7 }, refusal: 'UXML_SHORT_DROP_GAP_CONTENT' });
  assert.ok(stage.xmlText.includes('<Extra>keep</Extra>'));
  assert.deepEqual(numbers(stage.xmlText), [5, 10, 20, 31, 30, 40, 50, 50, 5]);
  assert.equal(stage.fullChain, stage.chain);
  assert.match(topologyLog(stage.changes.topology)[0], /did not run \(UXML_SHORT_DROP_GAP_CONTENT\); the CII engine dropped and joined as before/);
});

// The restraint audit's journal pairs a node with the source's node by name and place. A support the drop moves to the
// node before (or merges with an equal one there) is the source's support carried, not removed and added (BM2 node 30).
const supported = (xml, numbers, type = '+Y') => numbers.reduce((text, n) => text.replace(
  new RegExp(`(<NodeNumber>${n}</NodeNumber>(?:(?!</Node>).)*)</Node>`),
  `$1<Restraint><Type>${type}</Type><Stiffness>1751270031350</Stiffness><Gap>0</Gap><Friction>0.3</Friction></Restraint></Node>`), xml);
const auditRows = (journal) => activeRestraintRecords(journal)
  .map((r) => [r.target.nodeNumber, r.disposition, r.carriedFrom?.nodeNumber ?? null, r.merged === true]);

test('the restraint journal: a support the drop moves, or merges with an equal one, is carried, not removed', async () => {
  const moved = await enrichStandaloneXmlForUxmlRoute(job(supported(xmlOf(EF05_LIKE), [31])));
  assert.equal(moved.applied, true, moved.logs.join('\n'));
  assert.deepEqual(moved.restraintAuditJournal.carried.map((c) => [c.to.nodeNumber, c.from.map((f) => f.nodeNumber)]),
    [['30', ['20', '31']]], 'the flange end (now 30) carries the tail 31\'s support');
  assert.deepEqual(auditRows(moved.restraintAuditJournal), [['30', 'PRESERVED', '31', false]]);
  const merged = await enrichStandaloneXmlForUxmlRoute(job(supported(xmlOf(EF05_LIKE), [20, 31])));
  assert.deepEqual(auditRows(merged.restraintAuditJournal), [['30', 'PRESERVED', '20', false], ['30', 'PRESERVED', '31', true]],
    'one support in the CII: the flange\'s own, and the tail\'s merged into it');
  const ids = activeRestraintRecords(merged.restraintAuditJournal).map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, 'record ids stay unique');
  // Without the route's pairing the journal reads the move as one support removed and one added.
  const { carried, ...journal } = moved.restraintAuditJournal;
  assert.ok(carried.length);
  assert.deepEqual(auditRows(journal).map((r) => r[1]).sort(), ['ADDED', 'REMOVED']);
});

test('the end join merges the partner\'s support onto the joined end: carried through the copy\'s lineage', async () => {
  // The flange end 20 has +Y, branch B's 30 has +X: after the join both nodes numbered 30 have both supports.
  const joined = await enrichStandaloneXmlForUxmlRoute(job(supported(supported(xmlOf(EF05_LIKE), [20]), [30], '+X')));
  assert.equal(joined.applied, true, joined.logs.join('\n'));
  assert.deepEqual(auditRows(joined.restraintAuditJournal).sort(),
    [['30', 'PRESERVED', null, false], ['30', 'PRESERVED', '20', false], ['30', 'PRESERVED', '20', false], ['30', 'PRESERVED', '30', false]],
    'B\'s 30 keeps its +X and gets the +Y of 20; the joined end has 20\'s +Y and B\'s +X; none removed or added');
  // When the XML and the document do not line up row for row, nothing is named.
  const stage = await runUxmlSupportsStage(job(supported(xmlOf(EF05_LIKE), [31])));
  const { preTopology: pre } = stage;
  const deltas = stage.fullChain.deltas.slice(stage.chain.deltas.length);
  assert.ok(topologyCarried(pre.xmlText, pre.uxml, stage.xmlText, stage.engineUxml, deltas, stage.changes.topology.dropped).length);
  const short = { ...stage.engineUxml, pipelines: stage.engineUxml.pipelines.map((p, i) => (i ? p : { ...p, components: p.components.slice(1) })) };
  assert.deepEqual(topologyCarried(pre.xmlText, pre.uxml, stage.xmlText, short, deltas, stage.changes.topology.dropped), []);
});

test('source walls follow their node: the flange end to its new number, B\'s 40 to its place after a mid-branch drop', async () => {
  // B gets a 3 mm element 30 -> 33 (33 is dropped, so 40 moves up one place); 20 and 40 have their own wall.
  const mid = [EF05_LIKE[0], ['B', [[30, 0, 89, 0], [33, 0, 92, 0], [40, 0, 389, 0], [50, 300, 389, 0]]], EF05_LIKE[2]];
  const walled = [20, 40].reduce((x, n) => x.replace(new RegExp(`(<NodeNumber>${n}</NodeNumber>(?:(?!</Node>).)*<WallThickness>)6\\.02`), '$18.18'), xmlOf(mid));
  const out = await enrichStandaloneXmlForUxmlRoute(job(walled));
  assert.equal(out.applied, true, out.logs.join('\n'));
  assert.equal(out.evidence.mismatchCount, 0);
  assert.deepEqual(out.expectedEntries.filter((e) => e.field === 'wallThickness' && e.expected === '8.18')
    .map((e) => [e.branchName, e.nodeNumber, e.nodeOrdinal]), [['/T/A', '30', 2], ['/T/B', '40', 1]]);
});

test('the step 10 boxes: defaults, saved values, an empty box, a bad value, blocked storage', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  assert.deepEqual(topologyTolerances(storage), { shortDropMm: 6, endJoinMm: 7 });
  assert.equal(saveTolerance(SHORT_DROP_STORAGE_KEY, '5.5', storage), true);
  assert.equal(saveTolerance(END_JOIN_STORAGE_KEY, '10', storage), true);
  assert.deepEqual(topologyTolerances(storage), { shortDropMm: 5.5, endJoinMm: 10 });
  assert.equal(saveTolerance(END_JOIN_STORAGE_KEY, 'abc', storage), false, 'not a number: not saved');
  assert.equal(saveTolerance(END_JOIN_STORAGE_KEY, '-1', storage), false);
  assert.deepEqual(topologyTolerances(storage), { shortDropMm: 5.5, endJoinMm: 10 }, 'the last good value stays');
  assert.equal(saveTolerance(SHORT_DROP_STORAGE_KEY, '', storage), true, 'empty: the default');
  assert.deepEqual(topologyTolerances(storage), { shortDropMm: 6, endJoinMm: 10 });
  assert.deepEqual([readMm('0'), readMm('100'), readMm('100.1'), readMm(null)], [0, 100, null, null]);
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
  assert.deepEqual(topologyTolerances(blocked), { shortDropMm: 6, endJoinMm: 7 });
  assert.equal(saveTolerance(SHORT_DROP_STORAGE_KEY, '4', blocked), false, 'blocked storage: the box says not saved');
});
