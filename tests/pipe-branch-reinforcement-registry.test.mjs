import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  PIPE_BRANCH_REINFORCEMENT_ENGINEERING_CALCULATION_ID,
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listEngineeringCalculations,
} from '../converters/engineering-calculations/index.js';
import { calculateBranchReinforcement } from '../converters/engineering-calculations/pipe/branch-reinforcement.js';
import { calculateB313Thickness } from '../converters/b313-thickness/index.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/branch-reinforcement-workbook-cases.json', import.meta.url), 'utf8'));
const ID = PIPE_BRANCH_REINFORCEMENT_ENGINEERING_CALCULATION_ID;
const byId = Object.fromEntries(fixture.cases.map((item) => [item.id, item]));
const inScope = fixture.cases.filter((item) => !item.expectOutsideScope);
const outOfScope = fixture.cases.filter((item) => item.expectOutsideScope);

function close(actual, expected, tolerance = 1e-9, label = '') {
  assert(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${label} ${actual} != ${expected}`);
}

function run(inputs) {
  return calculateEngineering({ calculationId: ID, inputs });
}

test('branch reinforcement is registered as an available benchmark-only PIPE calculation with no defaults', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition?.family, 'PIPE');
  assert.equal(definition?.authority?.calculationState, 'BENCHMARK_ONLY');
  assert.equal(definition?.authority?.codeCompliance, false);
  assert.ok(listEngineeringCalculations({ availableOnly: true }).some((item) => item.id === ID));
  for (const field of definition.inputs) assert.equal(field.engineeringDefault, undefined, `${field.key} must not be defaulted`);
});

test('PEC-EN-VSS-L-3478 filled case (row 35, DC-28014;S1A) reproduced exactly', () => {
  const item = byId.S0_original_R35;
  const result = run(item.inputs);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const out = result.outputs;
  close(out.requiredArea, 42.92740716066354, 1e-12, 'A1');
  close(out.availableArea, 690.6001135693675, 1e-12, 'A2+A3+A4');
  close(out.runExcessArea, item.expected.A2, 1e-12, 'A2');
  close(out.branchExcessArea, item.expected.A3, 1e-12, 'A3');
  close(out.otherArea, item.expected.A4, 1e-12, 'A4');
  assert.equal(out.adequate, true);
  assert.equal(result.checks[0].status, 'PASS');
  assert.equal(result.qualification.designAuthority, false);
});

test(`all ${inScope.length} in-scope workbook cases match every intermediate and the verdict`, () => {
  assert.ok(inScope.length >= 20);
  const map = {
    th: 'headerPressureDesignThicknessMm', tb: 'branchPressureDesignThicknessMm', Th: 'headerMinimumThicknessMm', Tb: 'branchMinimumThicknessMm',
    L4: 'zoneHeightL4Mm', d1: 'openingLengthD1Mm', d2: 'zoneHalfWidthD2Mm', X1_pad: 'padAreaMm2', X2_branch_weld: 'branchWeldAreaMm2',
    X3_pad_weld: 'padWeldAreaMm2', A1: 'requiredAreaA1Mm2', A2: 'runExcessAreaA2Mm2', A3: 'branchExcessAreaA3Mm2', A4: 'otherAreaA4Mm2', A2_A3_A4: 'availableAreaMm2',
  };
  for (const item of inScope) {
    const result = run(item.inputs);
    assert.equal(result.ok, true, `${item.id}: ${JSON.stringify(result.errors)}`);
    const domain = result.evidence.domainResult;
    for (const [label, key] of Object.entries(map)) close(domain[key], item.expected[label], 1e-9, `${item.id} ${label}`);
    assert.equal(result.outputs.adequate, item.expected.adequate, `${item.id} verdict`);
    assert.equal(result.checks[0].status, item.expected.adequate ? 'PASS' : 'FAIL');
  }
});

test('workbook features are exercised: weld trimming, d2 cap, Sb < Sh, failing cases, negative A2', () => {
  const partialBranchWeld = byId.S4_weld_trim_sb_gt_sh_R36.expected;
  assert.ok(partialBranchWeld.X2_branch_weld > 0 && partialBranchWeld.X2_branch_weld < partialBranchWeld.X2_branch_weld_full);
  const partialPadWeld = byId.S4_weld_trim_sb_gt_sh_R35.expected;
  assert.ok(partialPadWeld.X3_pad_weld > 0 && partialPadWeld.X3_pad_weld < partialPadWeld.X3_pad_weld_full);
  assert.equal(byId.S3_thin_wall_pads_R40.expected.X2_branch_weld, 0);
  const capped = run(byId.S2_unequal_stress_abs_tol_R41.inputs);
  assert.ok(capped.warnings.some((w) => w.code === 'ZONE_HALF_WIDTH_LIMITED_TO_DH'));
  close(capped.outputs.zoneHalfWidth, byId.S2_unequal_stress_abs_tol_R41.expected.Dh, 1e-12);
  assert.ok(inScope.filter((item) => !item.expected.adequate).length >= 3);
  const negative = run(byId.S1_cs_90deg_R40.inputs);
  assert.ok(negative.outputs.runExcessArea < 0);
  assert.ok(negative.warnings.some((w) => w.code === 'RUN_WALL_BELOW_PRESSURE_DESIGN'));
});

test(`workbook rows outside B31.3 304.3.1(b) are refused (${outOfScope.length} cases)`, () => {
  assert.equal(outOfScope.length, 3);
  for (const item of outOfScope) {
    const result = run(item.inputs);
    assert.equal(result.ok, false, item.id);
    assert.equal(result.errors[0].code, 'OUTSIDE_METHOD_SCOPE');
  }
});

test('pressure design thickness matches the B31.3 thickness API on main (304.1.2 Eq. 3a)', () => {
  for (const item of inScope) {
    const i = item.inputs;
    for (const prefix of ['header', 'branch']) {
      const api = calculateB313Thickness({
        designPressure: i.designPressure, pressureUnit: 'MPa', outsideDiameter: i[`${prefix}OutsideDiameter`], lengthUnit: 'mm',
        allowableStress: i[`${prefix}AllowableStress`], stressUnit: 'MPa', qualityFactorE: i[`${prefix}QualityFactor`],
        weldStrengthReductionW: i[`${prefix}WeldStrengthFactor`], coefficientY: i[`${prefix}CoefficientY`],
        negativeMillTolerance: { basis: 'percent', value: 0 },
      });
      assert.equal(api.ok, true);
      close(run(i).evidence.domainResult[`${prefix}PressureDesignThicknessMm`], api.pressureDesignThicknessMm, 1e-14, `${item.id} ${prefix}`);
    }
  }
});

test('pad stress below header stress reduces the pad area by Sr/Sh; above does not increase it', () => {
  const base = byId.S1_cs_90deg_R37.inputs;
  const ref = run(base).evidence.domainResult;
  const low = run({ ...base, padAllowableStress: base.headerAllowableStress / 2 });
  close(low.evidence.domainResult.padAreaMm2, ref.padAreaMm2 / 2, 1e-12);
  assert.ok(low.warnings.some((w) => w.code === 'PAD_AREA_REDUCED_BY_STRESS_RATIO'));
  const high = run({ ...base, padAllowableStress: base.headerAllowableStress * 2 });
  close(high.evidence.domainResult.padAreaMm2, ref.padAreaMm2, 1e-12);
});

test('weld area bases: excluded gives no weld area; entered throats equal to code minimums reproduce the workbook', () => {
  const item = byId.S4_weld_trim_sb_gt_sh_R36;
  const excluded = run({ ...item.inputs, weldAreaBasis: 'EXCLUDED' }).evidence.domainResult;
  assert.equal(excluded.branchWeldAreaMm2, 0);
  assert.equal(excluded.padWeldAreaMm2, 0);
  const entered = run({ ...item.inputs, weldAreaBasis: 'ENTERED_THROAT', branchWeldThroat: item.expected.tc, padWeldThroat: item.expected.tr_weld });
  assert.equal(entered.ok, true, JSON.stringify(entered.errors));
  close(entered.outputs.availableArea, item.expected.A2_A3_A4, 1e-12);
  const missing = run({ ...item.inputs, weldAreaBasis: 'ENTERED_THROAT' });
  assert.equal(missing.ok, false);
  const stray = run({ ...item.inputs, branchWeldThroat: 3 });
  assert.equal(stray.ok, false);
});

test('inputs fail closed: both or neither mill tolerance, partial pad, angle out of range, pad narrower than hole', () => {
  const base = byId.S0_original_R35.inputs;
  assert.equal(run({ ...base, headerMillToleranceThickness: 0.3 }).ok, false);
  const { headerMillTolerancePercent, ...noTol } = base;
  assert.equal(run(noTol).ok, false);
  const { padOutsideDiameter, ...partialPad } = base;
  assert.equal(run(partialPad).ok, false);
  const { padAllowableStress, ...noPadStress } = base;
  assert.equal(run(noPadStress).ok, false);
  assert.equal(run({ ...base, branchAngle: 30 }).ok, false);
  const narrow = run({ ...base, padOutsideDiameter: 150 });
  assert.equal(narrow.ok, false);
  assert.match(narrow.errors[0].message, /hole length/);
});

test('kernel is self-contained and rejects a missing weld basis', () => {
  assert.throws(() => calculateBranchReinforcement({ designPressureMPa: 1 }), /header/);
  const source = readFileSync(new URL('../converters/engineering-calculations/pipe/branch-reinforcement.js', import.meta.url), 'utf8');
  assert.equal(/^import /m.test(source), false);
});

test('docs mirror holds the same branch reinforcement kernel, adapter and registry wiring', () => {
  for (const path of [
    'converters/engineering-calculations/pipe/branch-reinforcement.js',
    'converters/engineering-calculations/adapters/pipe-branch-reinforcement.js',
    'converters/engineering-calculations/default-registry.js',
    'converters/engineering-calculations/index.js',
    'converters/engineering-calculations/pending-definitions.js',
  ]) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    const mirror = readFileSync(new URL(`../docs/${path}`, import.meta.url), 'utf8');
    assert.equal(mirror, source, `docs/${path} differs from ${path}`);
  }
});

test('branch limits say what the verdict and entered throats do not cover', () => {
  const definition = getEngineeringCalculationDefinition(PIPE_BRANCH_REINFORCEMENT_ENGINEERING_CALCULATION_ID);
  const lines = definition.applicability.limitations.join('\n');
  assert.match(lines, /branch weld is not cut at d2 nor the pad weld at L4/);
  assert.match(lines, /verdict covers area only/);
  assert.match(definition.inputs.find((field) => field.key === 'weldAreaBasis').help, /check that the weld lies inside it/);
});
