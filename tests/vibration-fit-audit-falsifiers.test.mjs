// Independent audit of PR 489 (2026-12-20): FIT falsifiers FIT-C1..C7, FIT-G1..G3
// and the 10 retained EI worked-example comparisons. Expected values come from the
// controlled benchmark JSON and physical relations, never from production output.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { VIBRATION_FIT_ENGINEERING_CALCULATION_DEFINITION as adapter } from '../converters/engineering-calculations/adapters/vibration-fit.js';
import { buildFitMechanismBenchmarkComparison as compare } from '../converters/vibration/mechanisms/fit.js';
import { buildVibrationOperatingScenario as scenario } from '../converters/vibration/dataset/operating-scenario.js';
import { parseStrictFiniteNumber } from '../converters/vibration/validation/strict-number.js';

const controlled = JSON.parse(readFileSync(
  new URL('../Benchmarks/VibrationFIT/fit-ei-worked-examples-v1.json', import.meta.url), 'utf8',
));
const MAIN = {
  phase: 'LIQUID', outsideDiameter: 0.273, wallThickness: 0.009271,
  maximumUnsupportedSpan: 18, density: 988, fluidVelocity: 2.9,
};

function run(input, mode) {
  return adapter.calculate(input, { options: mode ? { qualificationMode: mode } : {} });
}

function adapterInput(domain) {
  const map = {
    outsideDiameterM: 'outsideDiameter', wallThicknessM: 'wallThickness', insideDiameterM: 'insideDiameter',
    maximumUnsupportedSpanM: 'maximumUnsupportedSpan', massFlowKgS: 'massFlow', densityKgM3: 'density',
    gasDynamicViscosityPaS: 'gasDynamicViscosity', fluidVelocityMS: 'fluidVelocity',
  };
  return Object.fromEntries(Object.entries(domain).map(([key, value]) => [map[key] ?? key, value]));
}

function lofCompare(actualLof) {
  return compare({
    benchmark: { id: 'zero', published: { standardLof: 0, standardLofTolerance: 0, referenceBand: 'LOF_LT_0_3' } },
    actual: { standardLof: actualLof, referenceBand: 'LOF_LT_0_3' },
    resultState: 'CURRENT_RESULT',
  });
}

test('REF: all 10 retained EI worked examples stay inside their stored tolerance and band', () => {
  assert.equal(controlled.cases.length, 10);
  for (const entry of controlled.cases) {
    const result = run(adapterInput(entry.input), 'screening');
    assert.equal(result.ok, true, entry.id);
    const delta = Math.abs(result.outputs.standardLof - entry.published.standardLof);
    assert.ok(delta <= entry.tolerance.standardLof, `${entry.id} delta ${delta}`);
    assert.equal(result.outputs.referenceBand, entry.published.referenceBand, entry.id);
  }
});

test('FIT-C1: a valid run with no qualification mode returns a candidate number, no PASS/FAIL', () => {
  const result = run(MAIN);
  assert.equal(result.ok, true);
  assert.ok(Math.abs(result.outputs.standardLof - 3.1519469) < 1e-6);
  assert.equal(result.assessment.outcome, 'NOT_ASSESSED');
  assert.equal(result.assessment.screeningAuthority, 'NOT_AUTHORIZED_CANDIDATE');
  assert.equal(result.assessment.designAuthority, false);
  assert.equal(result.warnings[0].code, 'CANDIDATE_CALCULATION_NO_SCREENING_AUTHORITY');
  assert.equal(run(MAIN, 'design').ok, false, 'an unrecognized explicit mode is still rejected');
});

test('FIT-C2: impossible wall geometry produces no LOF', () => {
  const result = run({ ...MAIN, wallThickness: 0.2 }, 'screening');
  assert.equal(result.ok, false);
  assert.equal(result.outputs, undefined);
});

test('FIT-C3: unsupported OD 240 mm (219.1-273 gap) is not interpolated', () => {
  const result = run({ ...MAIN, outsideDiameter: 0.24 }, 'screening');
  assert.equal(result.ok, false);
});

test('FIT-C4/C5: whitespace, false, true and arrays never compare as LOF zero', () => {
  for (const bad of [' ', '', false, true, [], [0], {}, 'abc', Number.NaN, Infinity]) {
    assert.equal(lofCompare(bad).status, 'NOT_RUN', JSON.stringify(bad));
  }
  assert.equal(lofCompare(0).status, 'PASS', 'explicit numeric zero is still a real zero');
  assert.equal(lofCompare('0.000').status, 'PASS', 'strict decimal text is accepted');
  assert.equal(lofCompare(-0.1).status, 'NOT_RUN', 'negative LOF is invalid');
  assert.equal(parseStrictFiniteNumber(' 1.5e-3 '), 0.0015);
  assert.equal(parseStrictFiniteNumber('1,5'), null);
});

test('FIT-C6: explicit zero velocity with no mass flow is a legitimate LOF 0', () => {
  const result = run({ ...MAIN, fluidVelocity: 0 }, 'screening');
  assert.equal(result.ok, true);
  assert.equal(result.outputs.standardLof, 0);
});

test('FIT-C7: positive mass flow with zero velocity is a diagnosed conflict, not PASS at 0', () => {
  const conflict = run({ ...MAIN, massFlow: 100, fluidVelocity: 0 }, 'screening');
  assert.equal(conflict.ok, false);
  assert.equal(conflict.errors[0].details.fitCode, 'FIT_FLOW_CONTINUITY_CONFLICT');
  const area = Math.PI * (0.273 - 2 * 0.009271) ** 2 / 4;
  assert.ok(Math.abs(conflict.errors[0].details.massDerivedVelocityMS - 100 / (988 * area)) < 1e-9);

  const massBasis = run({ ...MAIN, massFlow: 100, fluidVelocity: 0, flowBasis: 'MASS_FLOW' }, 'screening');
  assert.equal(massBasis.ok, true);
  assert.ok(massBasis.outputs.standardLof > 0);
  assert.ok(massBasis.warnings.some((w) => w.code === 'FIT_FLOW_BASIS_CONFLICT_USER_SELECTED'));

  const consistent = run({ ...MAIN, massFlow: 2.9 * 988 * area }, 'screening');
  assert.equal(consistent.ok, true);
  assert.equal(consistent.intermediates.hydraulics.continuity.state, 'CONSISTENT');
});

const BASE_DATASET = {
  schema: 'VibrationIntegrityDataset.v1', authority: 'DATA_ASSEMBLY_ONLY', exchangeComplete: false,
  exchangeIntegrityStatus: 'LIMITED_ELEMENTS_ONLY', exchangeAuthority: { datasetId: null }, sourceFileName: 'same.csv',
  elements: [{ canonicalId: 'P', line: 'L', type: 'PIPE', lengthMm: 1000 }],
  operatingCases: [{ line: 'L', caseId: 'O', phase: 'LIQUID', density: { value: 998, unit: 'kg/m3' } }],
};
const SELECTOR = { line: 'L', caseId: 'O', coherenceDeclaration: 'COHERENT_OPERATING_STATE' };

test('FIT-G1: null, blank and missing dataset IDs give the same local identity', () => {
  const nullId = scenario(BASE_DATASET, SELECTOR);
  const blankId = scenario({ ...BASE_DATASET, exchangeAuthority: { datasetId: '  ' } }, SELECTOR);
  const missing = scenario({ ...BASE_DATASET, exchangeAuthority: {} }, SELECTOR);
  assert.equal(blankId.datasetId, nullId.datasetId);
  assert.equal(missing.datasetId, nullId.datasetId);
  assert.equal(nullId.provenance.status, 'INCOMPLETE');
  const complete = scenario({ ...BASE_DATASET, exchangeComplete: true, exchangeIntegrityStatus: 'COMPLETE' }, SELECTOR);
  assert.match(complete.datasetId, /^local:/u, 'complete exchange without an ID still gets a LOCAL identity');
});

test('FIT-G2: an operating quantity change changes the snapshot, identity stays stable', () => {
  const a = scenario(BASE_DATASET, SELECTOR);
  const b = scenario({
    ...BASE_DATASET,
    operatingCases: [{ ...BASE_DATASET.operatingCases[0], density: { value: 900, unit: 'kg/m3' } }],
  }, SELECTOR);
  assert.notEqual(a.snapshotHash, b.snapshotHash);
  assert.equal(a.scenarioId, b.scenarioId);
});

test('FIT-G3: scenario snapshot is operating-case scoped by design; geometry is outside it', () => {
  // The full-run currentness key is the run snapshot over every input table
  // (tabs/vibration-integrity-run-controller.js); the scenario digest is not it.
  const a = scenario(BASE_DATASET, SELECTOR);
  const b = scenario({ ...BASE_DATASET, elements: [{ ...BASE_DATASET.elements[0], lengthMm: 6000 }] }, SELECTOR);
  assert.equal(a.snapshotHash, b.snapshotHash);
});
