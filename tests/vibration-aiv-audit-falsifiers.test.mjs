// Independent audit of PR 490 (2026-12-20): AIV falsifiers AIV-C1..C11 and
// AIV-G1..G3, run against the real topology, readiness, aggregation and gate modules.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVibrationTopologyGraph as graph,
  resolveVibrationTopologyPath as path,
} from '../converters/vibration/topology/graph.js';
import { aggregateAivAssessmentResultsToLineCases as aggregate } from '../converters/vibration/aiv/aiv-line-aggregation.js';
import { buildAivPostDiscontinuityEvidenceGate as gate } from '../converters/vibration/aiv/aiv-post-discontinuity-evidence-gate.js';
import { buildAivReadiness as readiness } from '../converters/vibration/aiv/aiv-readiness.js';
import { executeAivWithFacilityScenarioCustody } from '../converters/vibration/aiv/aiv-facility-execution.js';

const model = (ids, bindings) => ({
  elements: ids.map((canonicalId) => ({ canonicalId, type: 'PIPE', line: 'L' })),
  connections: bindings.flatMap(([nodeId, members]) => members.map((canonicalId) => ({ nodeId, canonicalId }))),
});
const route = (m, s = 'A', t = 'B') => {
  const p = path(graph(m), { sourceCanonicalId: s, assessmentCanonicalId: t });
  return { status: p.status, ordered: p.orderedCanonicalIds, physicalDistanceMm: p.physicalDistanceMm };
};

test('AIV-C1: a single common manifold junction resolves without distance', () => {
  const r = route(model(['A', 'B', 'C'], [['J', ['A', 'B', 'C']]]));
  assert.equal(r.status, 'RESOLVED');
  assert.deepEqual(r.ordered, ['A', 'B']);
  assert.equal(r.physicalDistanceMm, null);
});

test('AIV-C2/C3: two shared junctions and a longer alternate route stay ambiguous', () => {
  assert.equal(route(model(['A', 'B'], [['J1', ['A', 'B']], ['J2', ['A', 'B']]])).status, 'AMBIGUOUS_TOPOLOGY_PATH');
  assert.equal(route(model(['A', 'B', 'C', 'D'], [
    ['J1', ['A', 'B']], ['J2', ['A', 'C']], ['J3', ['C', 'D']], ['J4', ['D', 'B']],
  ])).status, 'AMBIGUOUS_TOPOLOGY_PATH');
});

test('AIV-C4: disconnected endpoints give NO_PATH and no distance', () => {
  const r = route(model(['A', 'B'], [['J1', ['A']], ['J2', ['B']]]));
  assert.equal(r.status, 'NO_PATH');
  assert.equal(r.physicalDistanceMm, null);
});

test('AIV-C5: adjacency that disagrees with junction bindings is GRAPH_INCONSISTENT', () => {
  const g = graph(model(['A', 'B'], [['J', ['A', 'B']]]));
  const p = path({ ...g, nodeBindings: [] }, { sourceCanonicalId: 'A', assessmentCanonicalId: 'B' });
  assert.equal(p.status, 'GRAPH_INCONSISTENT');
  assert.deepEqual(p.orderedCanonicalIds, []);
  const extraEdge = path({ ...g, adjacency: { A: ['B', 'C'], B: ['A'] } }, { sourceCanonicalId: 'A', assessmentCanonicalId: 'B' });
  assert.equal(extraEdge.status, 'GRAPH_INCONSISTENT');
});

const assessment = (id, lof, caseId = 'C1', line = 'L') => ({
  schema: 'AivAssessmentResult.v1', resultScope: 'ASSESSMENT', calculationId: 'VIB.AIV.ACOUSTIC',
  status: 'SCREENING_CALCULATED',
  authority: { calculationState: 'IMPLEMENTED', qualificationState: 'SCREENING', screeningAuthority: 'AUTHORIZED', designAuthority: false },
  line, caseId, assessmentCanonicalId: id, lof, contributingSourceCanonicalIds: ['S'],
});
const agg = (rows) => aggregate(rows, { qualificationMode: 'screening' });

test('AIV-C6: the calculated max stays visible without inventory attestation, not authoritative', () => {
  const [summary] = agg([assessment('A', 0.29), assessment('B', 1.48)]);
  assert.equal(summary.lof, 1.48);
  assert.equal(summary.controllingAssessmentCanonicalId, 'B');
  assert.equal(summary.authoritativeForScreening, false);
});

test('AIV-C7: conflicting duplicate assessment results are a reported conflict, not a silent max', () => {
  const [conflict] = agg([assessment('A', 0.29), assessment('A', 1.48)]);
  assert.equal(conflict.status, 'ASSESSMENT_IDENTITY_CONFLICT');
  assert.equal(conflict.lof, null);
  assert.equal(conflict.controllingAssessmentCanonicalId, null);
  assert.deepEqual(conflict.conflicts[0].lofValues, [0.29, 1.48]);
  const [repeat] = agg([assessment('A', 0.29), assessment('A', 0.29), assessment('B', 0.5)]);
  assert.equal(repeat.lof, 0.5, 'byte-identical repeats are de-duplicated');
  assert.deepEqual(repeat.assessmentCanonicalIds, ['A', 'B']);
});

test('AIV-G1: the same assessment in two operating cases is never merged', () => {
  const rows = agg([assessment('A', 0.29, 'C1'), assessment('A', 1.48, 'C2')]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.lof), [0.29, 1.48]);
});

test('AIV-G2: route is independent of input order and derives no distance', () => {
  const m = model(['A', 'B', 'C'], [['J1', ['A', 'C']], ['J2', ['C', 'B']]]);
  const a = route(m);
  const b = route({ elements: [...m.elements].reverse(), connections: [...m.connections].reverse() });
  assert.deepEqual(a, b);
  assert.equal(a.physicalDistanceMm, null);
});

test('AIV-G3: the candidate-reduction gate needs no human evidence', () => {
  const g = gate();
  assert.equal(g.readyForCandidateImplementation, true);
  assert.equal(g.humanEvidenceRequired, false);
});

const qty = (value, unit) => ({ value, unit });
const EX = model(['A', 'P', 'B'], [['N1', ['A', 'P']], ['N2', ['P', 'B']]]);
const SOURCE = {
  sourceCanonicalId: 'A', caseId: 'C1', sourceDeviceType: 'RELIEF_VALVE', sourceState: 'RELIEVING', phase: 'GAS',
  sonicState: 'NON_SONIC', lowNoiseTrim: { state: 'NONE' }, massFlow: qty(53482, 'kg/h'),
  upstreamPressure: { ...qty(98, 'bar'), basis: 'GAUGE' }, downstreamPressure: { ...qty(0, 'bar'), basis: 'GAUGE' },
  referencePressure: qty(1, 'bar'), referencePressureSource: 'user', referencePressureSourceRevision: 'r1',
  upstreamTemperature: qty(137, 'degC'), molecularWeight: qty(21.75, 'g/mol'), source: 'user', sourceRevision: 'r1', recordId: 'S1',
};
const POINT = {
  assessmentCanonicalId: 'B', assessmentType: 'WELDOLET', mainOutsideDiameter: qty(168.3, 'mm'), mainInsideDiameter: qty(154, 'mm'),
  mainWallThickness: qty(7.11, 'mm'), branchOutsideDiameter: qty(60.3, 'mm'), material: 'Carbon Steel', duplexState: 'NO',
  source: 'user', sourceRevision: 'r1', recordId: 'A1',
};
const REL = {
  sourceCanonicalId: 'A', assessmentCanonicalId: 'B', caseId: 'C1', applicabilityDisposition: 'APPLICABLE',
  physicalDistance: qty(0.8, 'm'), distanceSource: 'user', distanceSourceRevision: 'r1', source: 'user', sourceRevision: 'r1', recordId: 'R1',
};
const ready = (s = SOURCE, p = POINT, r = REL) => readiness(EX, [s], [p], [r]).rows[0];

test('AIV-C8: removing the eight documentary identifiers keeps the row calculable, with warnings', () => {
  assert.equal(ready().status, 'READY_FOR_QUALIFICATION');
  const row = ready(
    { ...SOURCE, sourceRevision: null, recordId: null, referencePressureSourceRevision: null },
    { ...POINT, sourceRevision: null, recordId: null },
    { ...REL, sourceRevision: null, recordId: null, distanceSourceRevision: null },
  );
  assert.equal(row.status, 'READY_FOR_QUALIFICATION');
  assert.equal(row.missing.length, 0);
  assert.equal(row.warnings.filter((w) => /NOT_RECORDED$/u.test(w.code)).length, 8);
});

test('AIV-C9/C10: unresolved sonic state and missing physical distance still block', () => {
  const sonic = ready({ ...SOURCE, sonicState: 'UNRESOLVED' });
  assert.equal(sonic.status, 'NOT_READY');
  assert(sonic.missing.some((m) => m.code === 'AIV_SONIC_STATE_UNRESOLVED'));
  const distance = ready(SOURCE, POINT, { ...REL, physicalDistance: null });
  assert.equal(distance.status, 'NOT_READY');
  assert(distance.missing.some((m) => m.code === 'AIV_PHYSICAL_DISTANCE_REQUIRED'));
});

test('AIV-C11: equivalent mixed length units normalize; a real diameter conflict still fails', () => {
  assert.equal(ready(SOURCE, { ...POINT, mainInsideDiameter: qty(0.154, 'm') }).status, 'READY_FOR_QUALIFICATION');
  const conflict = ready(SOURCE, { ...POINT, mainInsideDiameter: qty(0.2, 'm') });
  assert(conflict.invalid.some((i) => i.code === 'AIV_ASSESSMENT_MAIN_DIAMETER_CONFLICT'));
  const unknown = ready(SOURCE, { ...POINT, mainInsideDiameter: qty(154, 'furlong') });
  assert(unknown.invalid.some((i) => i.code === 'AIV_ASSESSMENT_MAIN_DIMENSION_UNIT_UNSUPPORTED'));
});

test('F12: a non-current facility handoff runs standalone and is not attributed to the facility', () => {
  const executed = executeAivWithFacilityScenarioCustody({
    facilityLinkIntent: true, facilityScenarioHandoffStatus: 'STALE',
    readinessEnvelope: {}, request: { id: 'x' }, calculate: (request) => ({ ok: true, request }),
  });
  assert.equal(executed.result.ok, true);
  assert.equal(executed.scenarioExecutionPlan, null);
  assert.equal(executed.facilityAttribution, 'NOT_ATTRIBUTED_HANDOFF_NOT_CURRENT');
});
