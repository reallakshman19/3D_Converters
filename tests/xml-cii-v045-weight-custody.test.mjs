// v0.45 step 10: no component weight goes missing between the source XML and the CII (Owner 22 Dec 2026).
// Expected weights are read from the source files by scripts/xml229-v045-weight-source.mjs, which uses no app module;
// the small documents are HAND cases with the kg worked out here.
import { createStandaloneRunParityEvidence } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-run-parity-evidence.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { installWeightBasisXmlDom } from '../tabs/xml-cii-2019-standalone/workers/weight-basis-xml-dom.js';
import { runUxmlSupportsStage } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-uxml-route.js';
import { applyEffectiveFactsToJob, runXmlCii2019WorkflowService } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-workflow-service.js';
import { normalizeWorkflowJob } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-workflow-types.js';
import { APP_WEIGHTS_KEY, LOST_WEIGHTS_KEY, startWeightsAddedByApp, weightCustodyLog, weightsGone, withWeightFacts } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-weight-custody.js';
import { ciiRigidWeights, readSourceNodes } from '../scripts/xml229-v045-weight-source.mjs';

import { omissionReview } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-omission-review.js';
import { psi116AuditCode } from '../tabs/xml-cii-2019-standalone/xml-cii-restraint-audit-verify.js';
import { restraintTypeToCaesarCode } from '../converters/xml-cii2019-core/restraint-type-codes.js';

installWeightBasisXmlDom(globalThis);
const repo = fileURLToPath(new URL('../', import.meta.url));
const WRITER = path.join(repo, 'v045/converters/scripts/xml_to_cii2019_runtime_custody.py');
const jobFor = (sourceText) => applyEffectiveFactsToJob(normalizeWorkflowJob({ sourceKind: 'xml', sourceName: 'x.xml', sourceText,
  stagedJsonText: '', supportConfigJson: '{}', options: { outputMode: 'both', splitCondensedValveFlange: true } }).job);

const node = (n, y, { kg = 0, rigid = '', type = 'PIPE', ref = `R${n}-${y}`, end = 2 } = {}) => `<Node><NodeNumber>${n}</NodeNumber>`
  + `<NodeName></NodeName><Endpoint>${end}</Endpoint><Rigid>${rigid}</Rigid><ComponentType>${type}</ComponentType><Weight>${kg}</Weight>`
  + `<ComponentRefNo>${ref}</ComponentRefNo><OutsideDiameter>60.3</OutsideDiameter><WallThickness>3.9</WallThickness><Position>0 ${y} 0</Position></Node>`;
const xml = (nodes) => '<?xml version="1.0"?><PipeStressExport xmlns="http://aveva.com/pipeStress116.xsd"><Pipe><Branch>'
  + `<Branchname>/B1</Branchname>${nodes.join('')}</Branch></Pipe></PipeStressExport>`;

/** Step 10's preparation and then the writer, on the XML and on the UXML document: {cii, uxmlCii, warning, moved, lost}. */
async function run(sourceText, stagedJsonText = "", configInput = {}) {
  const stage = await runUxmlSupportsStage(jobFor(sourceText));
  const moved = stage.changes?.topology?.flangeWeights || [];
  const { lost } = weightsGone([sourceText, stage.preTopology?.xmlText].filter(Boolean), stage.xmlText, moved);
  const config = withWeightFacts({ sourceText, stagedJsonText, supportConfigJson: JSON.stringify(configInput) }, lost).supportConfigJson;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v045-weights-'));
  const write = (name, text, more) => {
    const input = path.join(dir, name), out = path.join(dir, `${name}.cii`), changes = path.join(dir, 'changes.json');
    fs.writeFileSync(input, text);
    const done = spawnSync(process.env.PYTHON || 'python', ['-B', WRITER, '--input', input, '--output', out, '--weight-scale', '10',
      '--support-config-json', config, '--split-condensed-valve-flange', ...(more ? ['--input-uxml', '--uxml-changes-out', changes] : [])], { encoding: 'utf8' });
    assert.equal(done.status === 0, fs.existsSync(out), done.stderr.slice(-600));
    return { cii: done.status === 0 ? fs.readFileSync(out, 'utf8') : null, log: done.stdout, warning: done.stdout.match(/CII_WEIGHT_NOT_WRITTEN.*/)?.[0] || null,
      nodeMap: more && done.status === 0 ? JSON.parse(fs.readFileSync(changes, 'utf8')).nodeMap : null };
  };
  try {
    const fromXml = write('in.xml', stage.xmlText, false), fromUxml = write('in.uxml.json', JSON.stringify(stage.engineUxml), true);
    assert.equal(fromUxml.cii, fromXml.cii, 'the document and the XML give the same CII');
    assert.equal(fromUxml.warning, fromXml.warning);
    return { ...fromXml, nodeMap: fromUxml.nodeMap, moved, lost, stage };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const benchmark = (name) => fs.readFileSync(path.join(repo, 'Benchmarks', name), 'utf8');

// Read by hand from the source files: `sums` = a flange's kg and its blind's, both in one CII element; `twice` = the flange
// weight over ExpectedXML's gasket set (nodes 1350-1369), which is only listed as unclear.
const FILES = [
  { name: '1885Sjson/ExpectedXML', parts: 18, sums: [], twice: [59], olets: [] },
  { name: 'LAUNCHERTOPO.XML', parts: 58, sums: [[43, 51.281], [101.999, 129.99]], twice: [], olets: [101.189] },
  { name: 'enriched', parts: 67, sums: [[259, 348.684]], twice: [], olets: [] },
];
const sorted = (list) => [...list].sort((a, b) => a - b);

test('source files: each component weight is in the CII exactly once, olets apart', async () => {
  for (const { name, parts, sums, twice, olets } of FILES) {
    const weighted = readSourceNodes(benchmark(name)).filter((n) => n.kg > 0 && n.type !== 'GASK');
    // One weight per component: the same kg at both of its ends is one.
    const each = [...new Map(weighted.filter((n) => n.type !== 'OLET').map((n) => [`${n.branch} ${n.ref} ${n.kg}`, n.kg])).values()];
    assert.equal(each.length, parts, `${name}: weighted components in the source`);
    const expected = each;
    for (const [flange, blind] of sums) {
      for (const kg of [flange, blind]) expected.splice(expected.indexOf(kg), 1);
      expected.push(Number((flange + blind).toFixed(3)));
    }
    const { cii, warning, log } = await run(benchmark(name));
    assert.equal(warning, null);
    assert.deepEqual(sorted(ciiRigidWeights(cii).filter(Boolean).map((v) => Number((v / 10).toFixed(3)))), sorted([...expected, ...twice]), name);
    assert.deepEqual([...log.matchAll(/CII_WEIGHT_NOT_IN_CII \S+ node \d+ ([\d.]+) kg: an olet/g)].map((m) => Number(m[1])), olets, name);
    assert.equal((log.match(/CII_WEIGHT_UNCLEAR/g) || []).length, twice.length, name);
  }
});

test('FirstpassXML gives its weights only at start nodes: CII written, and all 31 weights are named', async () => {
  const source = benchmark('1885Sjson/FirstpassXML'), nodes = readSourceNodes(source).filter((n) => n.rigid && n.kg > 0 && n.type !== 'GASK');
  assert.equal(nodes.length, 31);
  const { cii, warning, lost, log } = await run(source);
  const logs = log.split(/\r?\n/);
  const staged = benchmark('1885Sjson/Sjson.json');
  const report = omissionReview(logs, lost, staged);
  assert.equal(report.omittedKg, 1469.8);
  assert.equal(report.rows.length, 31);
  assert.deepEqual(report.rows.filter(r => r.review === 'Exact span for review').map(r => r.nodeNumber), [180, 590, 1700, 2010]);
  assert.equal(report.rows.filter(r => r.review === 'Component type or branch mismatch').length, 3);
  assert.equal(report.rows.filter(r => r.review === 'Coincident component ends').length, 4);
  assert.equal(report.rows.filter(r => r.review === 'Element endpoints differ').length, 10);
  assert.equal(report.rows.filter(r => r.review.startsWith('No outgoing')).length, 10);
  assert.ok(omissionReview(logs, lost, staged.slice(0, 10)).rows.every(r => r.review === 'Unreadable staged JSON'));
  assert.ok(omissionReview(logs, lost, '[' + staged + ',' + staged + ']').rows.every(r => r.review === 'Duplicate staged reference'));
  assert.match(cii, /#\$ ELEMENTS/);
  assert.equal(lost.length, 8);
  assert.match(warning, /31 component weight\(s\)/);
  // By weight: a loose end the end join renumbered is named by the number it has in the Enriched XML.
  const named = [...warning.matchAll(/node -?\d+ \(([\d.]+) kg\)/g)].map((m) => Number(m[1]));
  assert.deepEqual(named.sort((a, b) => a - b), nodes.map((n) => n.kg).sort((a, b) => a - b));
});

test('a branch start on an unnumbered node: its element, its weight and its node id in the sidecar map', async () => {
  const { cii, nodeMap, stage } = await run(xml([node(-1, 0, { type: 'BRAN', end: 1, rigid: 1 }), node(20, 89, { kg: 13, rigid: 2, type: 'RIGID' }), node(30, 589)]));
  assert.deepEqual(ciiRigidWeights(cii), [130]);
  const start = stage.engineUxml.pipelines[0].components[0].uid;
  assert.deepEqual(nodeMap.nodes.find((n) => n.cii === 40)?.ids, [start]);
  assert.ok(!nodeMap.notInCii.some((n) => n.id === start));
});

test('the 17 Nov flange rules run before the short drop, recorded on the document', async () => {
  const flange = (kg, rigid = 2) => node(39, 209, { kg, rigid, type: 'FLAN', ref: 'FL' });
  const blind = (gap) => [node(-1, 209 + gap, { type: 'FBLI', ref: 'BL', end: 1 }), node(40, 209 + gap, { kg: 17.499, rigid: 2, type: 'RIGID', ref: 'BL' })];
  const on = await run(xml([node(10, 0), node(20, 100), flange(17), ...blind(3.2)]));
  assert.deepEqual(ciiRigidWeights(on.cii), [344.99]);
  assert.deepEqual(on.moved.map(({ nodeNumber, into, weight }) => [nodeNumber, into, weight]), [['40', '39', 17.499]]);
  assert.match(on.stage.xmlText, /<Weight>34\.499<\/Weight>/);
  assert.match(weightCustodyLog(on.moved, [])[0], /17\.499 kg of node 40 is on the flange at node 39/);
  assert.equal(on.stage.fullChain.deltas.at(-1).result, on.stage.engineUxml.revision.id, 'the recorded steps lead to the engine document');
  const far = await run(xml([node(10, 0), node(20, 100), flange(17), ...blind(5.5)]));
  assert.match(far.warning, /Removed in step 10.*\/B1 node 40 \(17\.499 kg\)/);

  // The same weight at both ends, the start dropped, the far end not marked rigid: once, on the flange (it was lost).
  const both = await run(xml([node(10, 0), node(20, 100), node(30, 100, { kg: 29, rigid: 2, type: 'FLAN', ref: 'FL', end: 1 }), flange(29, ''), node(50, 400)]));
  assert.deepEqual(ciiRigidWeights(both.cii).filter(Boolean), [290]);
});

test('weightsGone: lost weights, gaskets listed apart, and both-ends weights kept', () => {
  const before = xml([node(10, 0, { kg: 5, rigid: 2, ref: 'A' }), node(20, 9, { kg: 7, rigid: 2, ref: 'B' }), node(30, 12, { kg: 1, rigid: 2, type: 'GASK', ref: 'G' }),
    node(40, 20, { kg: 8, rigid: 2, ref: 'F', end: 1 }), node(50, 40, { kg: 8, rigid: 2, ref: 'F' }), node(60, 50, { kg: 3, type: 'OLET', ref: 'N', end: 0 }),
    node(70, 60, { kg: 4, type: 'VALV', ref: 'U' }), node(80, 70, { kg: 6, type: 'REDU', ref: 'D' }), node(90, 80, { kg: 9, type: 'FLAN', ref: 'E', end: 1 }), node(91, 81, { kg: 9, type: 'FLAN', ref: 'E' })]);
  const after = xml([node(10, 0, { kg: 5, rigid: 2, ref: 'A' }), node(50, 40, { kg: 8, rigid: 2, ref: 'F' }), node(91, 81, { kg: 9, type: 'FLAN', ref: 'E' })]);
  const { lost, gaskets, olets } = weightsGone([before, before], after);
  assert.deepEqual(lost.map((n) => [n.branch, n.nodeNumber, n.weight]), [['/B1', '20', 7], ['/B1', '70', 4]], 'marked or not; a reducer has no weight of its own');
  assert.deepEqual(gaskets.map((n) => n.nodeNumber), ['30']);
  // The app's own match on an unmarked part (in the prepared text, not in the source) is no source weight.
  const matched = before.replace('</Branch>', `${node(95, 90, { kg: 52.9, rigid: 1, type: 'FLAN', ref: 'M', end: 1 })}</Branch>`);
  assert.deepEqual(weightsGone([before, matched], after).lost.map((n) => n.nodeNumber), ['20', '70']);
  assert.match(weightCustodyLog([], [], olets)[0], /1 olet weight\(s\) are not in the CII.*node 60 \(3 kg\)/);
  assert.match(weightCustodyLog([], gaskets)[0], /1 gasket weight\(s\) are not in the CII.*node 30 \(1 kg\)/);
  assert.deepEqual(weightsGone([after], after), { lost: [], gaskets: [], olets: [] });
  const blanked = after.replace('<Weight>5<', '<Weight>0<');
  assert.deepEqual(weightsGone([after], blanked).lost.map((n) => n.nodeNumber), ['10'], 'a weight set to zero is lost too');
});

test('the Run hands the lost weights to the engine, and an unaffected Run is not touched', async () => {
  const kept = xml([node(10, 0), node(20, 100, { kg: 5, rigid: 2 })]);
  const lossy = xml([node(10, 0), node(20, 100)]);
  const engineJobs = [];
  const go = (xmlText) => runXmlCii2019WorkflowService(jobFor(kept), {
    runParityEnricher: async () => ({ applied: true, error: null, xmlText, evidence: { ok: true, engineInputDigest: 'x' }, logs: [], stats: {} }),
    engineRunner: async (job) => { engineJobs.push(job); return { ok: false, error: 'stop', logs: [] }; } });
  await go(kept);
  await go(lossy);
  assert.equal(engineJobs[0].supportConfigJson, jobFor(kept).supportConfigJson);
  assert.deepEqual(JSON.parse(engineJobs[1].supportConfigJson)[LOST_WEIGHTS_KEY], [{ branch: '/B1', nodeNumber: '20', weight: 5 }]);
});

test('a start weight the app adds is written on the element ending there; one the source gives there is flagged', async () => {
  // Far end 166 kg from the source; the app's own 18 kg is for the 25.4 mm element ending at the valve's start.
  const valve = (kg, ref = 'V') => xml([node(10, 0), node(20, 25.4, { kg, rigid: 2, type: 'VALV', ref, end: 1 }), node(30, 444.4, { kg: 166, rigid: 2, type: 'VALV', ref })]);
  const engineJobs = [];
  await runXmlCii2019WorkflowService(jobFor(valve(0)), {
    runParityEnricher: async () => ({ applied: true, error: null, xmlText: valve(18), evidence: { ok: true, engineInputDigest: 'x' }, logs: [], stats: {} }),
    engineRunner: async (job) => { engineJobs.push(job); return { ok: false, error: 'stop', logs: [] }; } });
  assert.deepEqual(JSON.parse(engineJobs[0].supportConfigJson)[APP_WEIGHTS_KEY], [{ branch: '/B1', nodeNumber: '20', weight: 18 }]);
  const unmarked = (text) => text.replace('<Rigid>2', '<Rigid>1');
  assert.deepEqual(startWeightsAddedByApp(unmarked(valve(0)), unmarked(valve(18))).map((n) => n.weight), [18], 'also without the Rigid mark');
  assert.deepEqual(startWeightsAddedByApp(valve(18), valve(18)), []);
  assert.deepEqual(startWeightsAddedByApp(valve(18, ''), valve(18)), [], 'in doubt it is the source\'s');
});

test('optional enrichment discrepancies warn but missing owners and geometry still fail parity', () => {
  const source = benchmark('1885Sjson/FirstpassXML');
  const branchName = new DOMParser().parseFromString(source, 'application/xml').getElementsByTagName('Branchname')[0].textContent.trim();
  const check = (field, path, branch = branchName) => createStandaloneRunParityEvidence({
    xmlText: source, expectedEntries: [{ scope: 'branch', branchName: branch, field, path, expected: '42' }],
  });
  const pressure = check('p1', ['Pressure', 'Pressure1']);
  assert.equal(pressure.status, 'WARNING');
  assert.equal(pressure.ok, false);
  assert.equal(pressure.mismatches.length, 1);
  assert.equal(check('t1', ['Temperature', 'Temperature1']).status, 'WARNING');
  assert.equal(check('p1', ['Pressure', 'Pressure1'], branchName + '-absent').status, 'BLOCKED');
  assert.equal(check('wallThickness', ['WallThickness']).status, 'BLOCKED');
});

test('Mode B writer endpoint spelling parses without losing either node ID', async () => {
  const { parseCiiEngineeringFields } = await import('../tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-propagation-proof.mjs');
  const source = benchmark('XML-CII-2019/SYS-6-S8810011-01.xml');
  const offset = source.replace(/<NodeNumber>(\d+)<\/NodeNumber>/g, (tag, number) =>
    Number(number) > 0 ? '<NodeNumber>' + (Number(number) + 100000) + '</NodeNumber>' : tag);
  const { cii } = await run(offset);
  assert.match(cii, /100010\.\s+100020\./);
  const { elements } = parseCiiEngineeringFields(cii);
  assert.deepEqual([elements[0].from, elements[0].to], ['100010', '100020']);
  assert.throws(() => parseCiiEngineeringFields(cii.replace(/100010\.(?=\s+100020\.)/, '100010.5')), /CII_NODE_NUMBER_INVALID/);
});

test('PSI116 cardinal directions, source axes, signs, unknowns and legacy input remain distinct', () => {
  assert.equal(psi116AuditCode('Y', [0, 1, 0]), 3);
  assert.equal(psi116AuditCode('Y', [0, -2, 0]), 3);
  assert.equal(psi116AuditCode('Z', [0, 0, 0]), 3);
  assert.equal(psi116AuditCode('Y', ['', '', '']), 4);
  assert.equal(psi116AuditCode('X', [1, 0, 0]), 2);
  assert.equal(psi116AuditCode('+Y', [0, 1, 0]), 14);
  assert.equal(psi116AuditCode('-Y', [0, -1, 0]), 17);
  assert.equal(psi116AuditCode('UNKNOWN', [1, 0, 0]), null);
  assert.equal(restraintTypeToCaesarCode('Y'), 19);
});

test('Run discards failed JSON and old facts only in the recovered job, keeping editor and geometry', async () => {
  const { recoverRunInputs } = await import('../v045/tabs/xml-cii-2019-standalone/xml-cii-run-recovery.js');
  const { buildOutputRunChecklist } = await import('../v045/tabs/xml-cii-2019-standalone/xml-cii-output-run-readiness.js');
  const original = {sourceText: benchmark('1885Sjson/FirstpassXML'), sourceKind: 'xml', options: {outputMode:'both'},
    stagedJsonText: benchmark('1885Sjson/Sjson.json'), xml229StagedSourceReceipt:{phase:'FAILED'},
    supportConfigJson: '{invalid', branchScope:{filteredStagedJsonText:'stale'}, resolverJsonTraceResult:{matchedFacts:[]}};
  const {input, warnings} = recoverRunInputs(original);
  assert.equal(warnings.length, 2);
  assert.equal(input.stagedJsonText, '');
  assert.equal(input.branchScope.filteredStagedJsonText, '');
  assert.equal(input.resolverJsonTraceResult, null);
  assert.equal(input.supportConfigJson, '{}');
  assert.equal(input.sourceText, original.sourceText);
  assert.equal(original.supportConfigJson, '{invalid');
  assert.ok(original.stagedJsonText.length);
  const rows = buildOutputRunChecklist(original);
  assert.equal(rows.filter(row => row.blocking).length, 0);
  assert.ok(rows.filter(row => row.status === 'ignored').every(row => row.severity === 'warning'));
  assert.ok(buildOutputRunChecklist({...original,sourceText:''}).some(row => row.blocking && row.id==='source-loaded'));
});

import { verifiedSpans } from '../v045/tabs/xml-cii-2019-standalone/xml-cii-weight-spans.js';
import { parseCiiEngineeringFields } from '../tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-propagation-proof.mjs';

test('FirstpassXML plus its staged companion binds 27 source masses to their actual CII rigid pointers', async () => {
  const xml = benchmark('1885Sjson/FirstpassXML'), staged = benchmark('1885Sjson/Sjson.json');
  const source = new Map(readSourceNodes(xml).map(row=>[row.number,row]));
  const output = await run(xml, staged);
  const parsed = parseCiiEngineeringFields(output.cii);
  const assignments = output.log.split(/\r?\n/).filter(s=>s.startsWith('CII_RECOVERY ')).map(s=>JSON.parse(s.slice(13)));
  const expected = [
    [140,130,160],[160,160,180],[180,180,190],[310,310,330],[350,350,360],[380,360,390],
    [420,420,440],[470,450,480],[530,530,550],[570,570,590],[590,590,600],[650,640,670],[670,670,690],
    [710,690,720],[1010,970,1020],[1120,1080,1130],[1670,1640,1680],[1700,1700,1710],[1870,1870,1890],[1920,1900,1930],[1970,1970,1990],
    [1990,1990,2010],[2010,2010,2020],[2080,2070,2100],[2100,2100,2120],[2160,2160,2180],[2180,2180,2200],
  ];
  assert.deepEqual(assignments.map(r=>[Number(r.originalNode),r.fromNode,r.toNode]),expected);
  const pointers = new Set();
  for (const row of assignments) {
    const edge = parsed.elements[row.element-1];
    const part = source.get(Number(row.originalNode));
    assert.deepEqual([Number(edge.from), Number(edge.to), edge.branch],[row.fromNode,row.toNode,row.branch]);
    assert.equal(part.ref, row.reference);
    assert.ok(edge.rigidPointer > 0 && !pointers.has(edge.rigidPointer));
    pointers.add(edge.rigidPointer);
    assert.equal(parsed.rigid[edge.rigidPointer-1].forceN, part.kg*10);
  }
  assert.equal(parsed.rigid.reduce((sum,row)=>sum+row.forceN,0),14182);
  assert.equal(parsed.rigid.filter(row=>row.forceN>0).length,27);
  assert.match(output.warning,/4 component weight.*51\.6 kg/);
  const disabled = await run(xml, staged, {recoverVerifiedWeights:false});
  assert.match(disabled.warning,/31 component weight/);
  assert.ok(ciiRigidWeights(disabled.cii).every(n=>n===0));
  assert.deepEqual(parseCiiEngineeringFields(disabled.cii).restraints.map(({line,...r})=>r),
    parsed.restraints.map(({line,...r})=>r));
});

test('staged recovery rejects duplicate, wrong-owner, mismatched and incomplete evidence', () => {
  const xml = benchmark('1885Sjson/FirstpassXML'), staged = benchmark('1885Sjson/Sjson.json');
  const data = JSON.parse(staged);
  const find = (key, value) => {
    if (!value || typeof value !== 'object') return;
    if (value.attributes?.REF?.endsWith('/'+key)) return value.attributes;
    for(const v of Object.values(value)) { const hit=find(key,v); if(hit)return hit; }
  };
  const spans = () => verifiedSpans(xml, JSON.stringify(data));
  assert.equal(verifiedSpans(xml, '[' + staged + ',' + staged + ']').length, 0);
  assert.equal(verifiedSpans(xml, '').length, 0);
  find('51238',data).OWNER = '/other';
  find('51234',data).APOS.x += 0.001;
  find('51237',data).APOS.x -= 0.001;
  find('51250',data).NAME += '-replaced';
  find('51248',data).TYPE = 'PIPE';
  const candidates = spans();
  for(const n of [180,140,350,310,1930,2120,2200,2210])assert.ok(!candidates.some(r=>Number(r.nodeNumber)===n));
  assert.equal(candidates.find(r=>r.nodeNumber==='160').after, null);
  const options = withWeightFacts({sourceText:xml, stagedJsonText:'{',supportConfigJson:JSON.stringify({sourceSpanProofs:candidates})},[]);
  assert.ok(!JSON.parse(options.supportConfigJson).sourceSpanProofs);
});

test('missing flange faces require both component references, owner, direction and exact contact', () => {
  const xml=benchmark('1885Sjson/FirstpassXML'), staged=benchmark('1885Sjson/Sjson.json');
  const faces=data=>verifiedSpans(xml,data).filter(x=>x.boundary).map(x=>x.boundary.number);
  assert.deepEqual(faces(staged),[480,1020,1130,1680]);
  for(const [id,change,rejected] of [
    ['51268',a=>a.APOS.x+=0.001,480],['51268',a=>a.LPOS.z-=0.001,480],
    ['51268',a=>a.OWNER+='/other',480],['51380',a=>a.TYPE='PIPE',1020],
    ['39582',a=>a.APOS.y+=0.001,1130],['51440',a=>a.LPOS.y=a.APOS.y+1,1680],
    ['51380',a=>delete a.LPOS,1020],
  ]) {
    const data=JSON.parse(staged,(key,v)=>{
      if(key==='attributes'&&v.REF?.endsWith('/'+id))change(v);
      return v;
    });
    assert.deepEqual(faces(JSON.stringify(data)),[480,1020,1130,1680].filter(n=>n!==rejected));
  }
});
