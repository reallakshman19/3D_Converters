import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  FLANGE_LEAKAGE_NC3658_ENGINEERING_CALCULATION_ID,
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listEngineeringCalculations,
} from '../converters/engineering-calculations/index.js';
import { NC3658_CONSTANTS, resolveNc3658Moments } from '../converters/engineering-calculations/flange/nc3658-3.js';

const ID = FLANGE_LEAKAGE_NC3658_ENGINEERING_CALCULATION_ID;
const fixture = JSON.parse(readFileSync(new URL('./fixtures/flange-leakage-nc3658-cases.json', import.meta.url), 'utf8'));
const IN_LB = 0.1129848290276;

const run = (inputs, inputUnits = {}) => calculateEngineering({ calculationId: ID, inputs, inputUnits });
const rel = (actual, expected, tolerance, label) => assert(Math.abs(actual / expected - 1) <= tolerance, `${label}: ${actual} vs ${expected}`);

const SI_JOINT = Object.freeze({
  constantsBasis: 'SI_EDITION', momentCategory: 'SUSTAINED_MFS', boltCircleDiameter: 200, totalBoltRootArea: 1558.70656,
  flangeYieldStrength: 250, boltingAllowableAt38C: 172.4, ratedPressure: 5.11, designPressure: 2, bendingMoment: 5000, torsionalMoment: 0,
});

test('FLANGE.LEAKAGE.CHECK is registered, runnable and benchmark-only', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition.authority.calculationState, 'BENCHMARK_ONLY');
  assert.equal(definition.authority.codeCompliance, false);
  assert.ok(listEngineeringCalculations({ availableOnly: true }).some((row) => row.id === ID));
  const result = run(SI_JOINT);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.assessment.designAuthority, false);
  assert.equal(result.checks.length, 2);
});

test('Ithaca NC-3658.3 workbook: three cached allowables reproduced to 1e-12, and its MIN cell', () => {
  const rows = fixture.cases.filter((item) => item.source === 'ithaca');
  assert.equal(rows.length, 3);
  const values = rows.map((item) => {
    const result = run(item.inputs);
    assert.equal(result.ok, true, item.id);
    rel(result.outputs.allowableMoment, item.expected.allowableMoment_Nm, 1e-12, item.id);
    assert.equal(result.outputs.yieldRatio, item.expected.yieldRatio);
    return result.outputs.allowableMoment;
  });
  rel(Math.min(values[0], values[1]), fixture.ithacaSummaryCell.value, 1e-12, 'L53');
  assert.equal(run(rows[2].inputs).warnings.some((w) => w.code === 'YIELD_RATIO_LIMITED'), true);
});

test('TRN-001 NC-3658.3 sheet: N01 to N03 match, N04 (missing Mz) refused', () => {
  for (const item of fixture.cases.filter((row) => row.source === 'trn001')) {
    const result = run(item.inputs, item.inputUnits);
    if (item.expected.refusalCode) {
      assert.equal(result.ok, false);
      assert.equal(result.errors[0].code, item.expected.refusalCode);
      continue;
    }
    assert.equal(result.ok, true, item.id);
    assert(Math.abs(result.outputs.allowableMoment / 1000 - item.expected.allowableMoment_kNm) < 5e-4, item.id);
    assert(Math.abs(result.outputs.equivalentStress - item.expected.equivalentStress_MPa) < 5e-4, item.id);
    assert(Math.abs(result.outputs.momentUtilization - item.expected.utilization) < 5e-4, item.id);
    assert.equal(result.outputs.pass, item.expected.pass, item.id);
    if (item.expected.governingComponent) assert.equal(result.outputs.governingComponent, item.expected.governingComponent);
  }
});

test('published NPS 6 Class 300 example: 120,272 and 60,136 in-lb', () => {
  for (const item of fixture.cases.filter((row) => row.source === 'pipingtoolset')) {
    const result = run(item.inputs, item.inputUnits);
    assert.equal(result.ok, true, item.id);
    rel(result.outputs.allowableMoment / IN_LB, item.expected.allowableMoment_inlb, 1e-5, item.id);
    assert.equal(result.outputs.pass, item.expected.pass);
  }
});

test('eq. 13 limit is twice eq. 12; US and SI forms differ only by 21.7/21.546 once Sy is capped', () => {
  const sustained = run(SI_JOINT).outputs.allowableMoment;
  const dynamic = run({ ...SI_JOINT, momentCategory: 'INCLUDING_DYNAMIC_MFD' }).outputs.allowableMoment;
  rel(dynamic, 2 * sustained, 1e-12, 'Mfd');
  const capped = { ...SI_JOINT, flangeYieldStrength: 300 };
  const si = run(capped).outputs.allowableMoment;
  const us = run({ ...capped, constantsBasis: 'US_CUSTOMARY' }).outputs.allowableMoment;
  rel(si / us, 21.7 / NC3658_CONSTANTS.US_CUSTOMARY.coefficientMPa, 1e-12, 'SI/US');
  assert(si / us - 1 < 0.008);
  // Below both caps the two forms agree to 0.01 %.
  const low = { ...SI_JOINT, flangeYieldStrength: 200 };
  rel(run(low).outputs.allowableMoment, run({ ...low, constantsBasis: 'US_CUSTOMARY' }).outputs.allowableMoment, 1e-4, 'uncapped');
});

test('bending and torsion are checked separately; component entry matches resolved entry on every axis', () => {
  for (const [axis, m] of [['X', [3000, 4000, 1000]], ['Y', [4000, 3000, 0]], ['Z', [0, 0, 9000]]]) {
    const parts = resolveNc3658Moments({ momentNm: m, flangeAxis: axis });
    const { bendingMoment, torsionalMoment, ...joint } = SI_JOINT;
    const components = run({ ...joint, flangeAxis: axis, momentX: m[0], momentY: m[1], momentZ: m[2] });
    const resolved = run({ ...joint, bendingMoment: parts.bendingMomentNm, torsionalMoment: parts.torsionalMomentNm });
    assert.equal(components.ok, true);
    assert.equal(components.outputs.governingMoment, resolved.outputs.governingMoment);
    assert.equal(components.outputs.governingMoment, Math.max(parts.bendingMomentNm, parts.torsionalMomentNm));
  }
  const xyz = resolveNc3658Moments({ momentNm: [3000, 4000, 1000], flangeAxis: 'X' });
  assert.equal(xyz.torsionalMomentNm, 3000);
  rel(xyz.bendingMomentNm, Math.hypot(4000, 1000), 1e-15, 'bending');
});

test('fails closed: no defaults, both load or area sets, low-strength bolting', () => {
  const { constantsBasis, ...noBasis } = SI_JOINT;
  assert.equal(run(noBasis).errors[0].code, 'INPUT_REQUIRED');
  const { flangeYieldStrength, ...noSy } = SI_JOINT;
  assert.equal(run(noSy).errors[0].code, 'INPUT_REQUIRED');
  assert.equal(run({ ...SI_JOINT, boltCount: 8 }).errors[0].code, 'INPUT_INVALID');
  const { totalBoltRootArea, ...noArea } = SI_JOINT;
  assert.equal(run({ ...noArea, boltCount: 8 }).errors[0].code, 'INPUT_REQUIRED');
  assert.equal(run({ ...SI_JOINT, flangeAxis: 'X', momentX: 0, momentY: 0, momentZ: 0 }).errors[0].code, 'INPUT_INVALID');
  const low = run({ ...SI_JOINT, boltingAllowableAt38C: 120 });
  assert.equal(low.ok, false);
  assert.equal(low.errors[0].code, 'METHOD_NOT_APPLICABLE');
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition.inputs.some((field) => field.default !== undefined), false);
});

test('docs mirror is byte-identical for the kernel, adapter, registry and basis note', () => {
  for (const file of [
    'converters/engineering-calculations/flange/nc3658-3.js',
    'converters/engineering-calculations/flange/NC3658_3_BASIS.md',
    'converters/engineering-calculations/adapters/flange-leakage-nc3658.js',
    'converters/engineering-calculations/default-registry.js',
    'converters/engineering-calculations/index.js',
    'converters/engineering-calculations/pending-definitions.js',
  ]) {
    assert.equal(readFileSync(new URL(`../docs/${file}`, import.meta.url), 'utf8'), readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), file);
  }
});

test('bolting at exactly 20,000 psi is accepted in psi, ksi or rounded MPa; anything lower is refused', () => {
  const joint = (S, unit) => run({ ...SI_JOINT, boltingAllowableAt38C: S }, unit ? { boltingAllowableAt38C: unit } : {});
  const strong = joint(172.4);
  for (const [S, unit] of [[20000, 'psi'], [20, 'ksi'], [137.895], [138]]) {
    const result = joint(S, unit);
    assert.equal(result.ok, true, `${S} ${unit ?? 'MPa'}: ${JSON.stringify(result.errors)}`);
    assert.deepEqual(result.outputs, strong.outputs, 'the bolting stress is a gate only');
  }
  for (const [S, unit] of [[19999, 'psi'], [137.89], [15000, 'psi']]) {
    const refused = joint(S, unit);
    assert.equal(refused.ok, false, `${S} ${unit ?? 'MPa'}`);
    assert.equal(refused.errors[0].code, 'METHOD_NOT_APPLICABLE');
  }
  assert.match(getEngineeringCalculationDefinition(ID).applicability.limitations.join('\n'), /at least 20,000 psi \(137\.895 MPa\)/);
});
