import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  calculateEngineering,
  getEngineeringCalculationDefinition,
} from '../converters/engineering-calculations/index.js';
import { PENDING_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/pending-definitions.js';
import {
  T28_CLOSURE_VALVE_COEFFICIENTS,
  T28_OPERATION_CASES,
  calculateT28SurgeMomentum,
} from '../converters/vibration/transients/index.js';

const ROOT = new URL('../', import.meta.url);
const BENCH = JSON.parse(fs.readFileSync(new URL('../Benchmarks/VibrationSurge/surge-t28-benchmarks-v1.json', import.meta.url), 'utf8'));

test('T2.8 modules stay under 300 lines, use named exports, and match docs mirrors', () => {
  for (const rel of [
    'converters/vibration/transients/limit-force.js',
    'converters/vibration/transients/liquid-closure.js',
    'converters/vibration/transients/liquid-opening.js',
    'converters/vibration/transients/calculate-t28.js',
    'converters/vibration/transients/index.js',
    'converters/engineering-calculations/adapters/vibration-surge.js',
    'tabs/vibration-surge-view.js',
    'tabs/vibration-surge-workspace.js',
  ]) {
    const src = fs.readFileSync(new URL(rel, ROOT), 'utf8');
    const doc = fs.readFileSync(new URL(`docs/${rel}`, ROOT), 'utf8');
    assert.equal(src, doc, `${rel} out of sync with docs/${rel}`);
    assert(src.split(/\r?\n/u).length < 300, `${rel} exceeds 300 lines`);
    assert.equal(/\bexport\s+default\b/u.test(src), false, `${rel} uses forbidden default export`);
  }
});

test('VIB.SURGE.MOMENTUM adapter is promoted out of pending and enforces qualification modes', () => {
  assert.equal(PENDING_ENGINEERING_CALCULATION_DEFINITIONS.some((d) => d.id === 'VIB.SURGE.MOMENTUM'), false);
  const def = getEngineeringCalculationDefinition('VIB.SURGE.MOMENTUM');
  assert.equal(def.authority.qualificationState, 'SCREENING');
  assert.equal(def.ui.productSurface, 'VIBRATION_SURGE_WORKSPACE');

  const strictRun = calculateEngineering({
    calculationId: 'VIB.SURGE.MOMENTUM',
    inputs: BENCH.eitLines[2].input,
    options: { qualificationMode: 'strict' },
  });
  assert.equal(strictRun.ok, false);
  assert.equal(strictRun.errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');

  const eit12Run = calculateEngineering({
    calculationId: 'VIB.SURGE.MOMENTUM',
    inputs: BENCH.eitLines[2].input,
    options: { qualificationMode: 'screening' },
  });
  assert.equal(eit12Run.ok, true);
  assert(Math.abs(eit12Run.outputs.lof - BENCH.eitLines[2].expectedLof) < 1e-13);
  assert.equal(eit12Run.qualification.designAuthority, false);
});

test('KS-PR-CAL-0090 Cases I-IX match all intermediate and LOF values to 1e-11', () => {
  assert.deepEqual(T28_OPERATION_CASES, ['DRY_GAS_CLOSURE', 'DRY_GAS_OPENING', 'LIQUID_CLOSURE', 'LIQUID_OPENING']);
  assert.equal(Object.keys(T28_CLOSURE_VALVE_COEFFICIENTS).length, 5);
  assert.equal(BENCH.kscal90Cases.length, 9);
  for (const c of BENCH.kscal90Cases) {
    const res = calculateT28SurgeMomentum(c.input);
    assert.equal(res.ok, true, c.id);
    for (const [k, exp] of Object.entries(c.expected)) {
      assert(Math.abs(res[k] - exp) < 1e-11, `${c.id}.${k}: ${res[k]} != ${exp}`);
    }
    const viaApi = calculateEngineering({
      calculationId: 'VIB.SURGE.MOMENTUM',
      inputs: c.input,
      options: { qualificationMode: 'screening' },
    });
    assert.equal(viaApi.ok, true, `${c.id} via calculateEngineering`);
    assert(Math.abs(viaApi.outputs.lof - c.expected.lof) < 1e-11, `${c.id} API LOF`);
    if (c.expected.pTotalPa !== undefined) {
      assert(Math.abs(viaApi.outputs.pTotalPa - c.expected.pTotalPa) < 1e-6, `${c.id} API pTotalPa`);
    }
  }
});

test('Veridian .eit Lines 7, 8, and 12 reproduce exact LOF to 1e-13 and Dry Gas Closure returns 0.0', () => {
  for (const line of BENCH.eitLines) {
    const res = calculateT28SurgeMomentum(line.input);
    assert.equal(res.ok, true, line.id);
    assert(Math.abs(res.lof - line.expectedLof) < 1e-13, `${line.id}: ${res.lof} != ${line.expectedLof}`);
  }
  const gasClose = calculateT28SurgeMomentum({ operationCase: 'DRY_GAS_CLOSURE' });
  assert.equal(gasClose.ok, true);
  assert.equal(gasClose.lof, 0);
});

test('Flowchart T2-7 gates, rapid Joukowsky cap, gauge rejection, and unknown defaults through central API', () => {
  const baseClose = { ...BENCH.kscal90Cases[3].input };
  const lupGt100 = calculateT28SurgeMomentum({ ...baseClose, upstreamLengthM: 100.1 });
  assert.equal(lupGt100.lof, 1.0);
  assert.equal(lupGt100.branch, 'UPSTREAM_LENGTH_GT_100M_DETAILED_SURGE');

  const smallF = calculateT28SurgeMomentum({ ...baseClose, velocityMS: 0.01, massFlowKgS: undefined });
  assert.equal(smallF.lof, 0.0);
  assert.equal(smallF.branch, 'INITIAL_FORCE_LT_1KN');

  const overDesign = calculateEngineering({
    calculationId: 'VIB.SURGE.MOMENTUM',
    inputs: { ...baseClose, designPressurePa: 18000000 },
    options: { qualificationMode: 'screening' },
  });
  assert.equal(overDesign.ok, true);
  assert.equal(overDesign.outputs.lof, 1.0);
  assert.equal(overDesign.outputs.branch, 'PTOTAL_EXCEEDS_PIPING_DESIGN_PRESSURE');

  const rapidCap = calculateT28SurgeMomentum({ ...baseClose, closureTimeS: 0.01 });
  assert.equal(rapidCap.ok, true);
  assert(rapidCap.closureAdjustedSurgePa <= rapidCap.initialPressureSurgePa + 1e-9);
  assert.equal(rapidCap.suddenClosureApplied, true);
  assert.equal(rapidCap.branch, 'SUDDEN_CLOSURE_JOUKOWSKY_LOF');

  const gaugeRejected = calculateEngineering({
    calculationId: 'VIB.SURGE.MOMENTUM',
    inputs: { ...baseClose, upstreamPressurePa: 5.5 },
    inputUnits: { upstreamPressurePa: 'barg' },
    options: { qualificationMode: 'screening' },
  });
  assert.equal(gaugeRejected.ok, false);
  assert.equal(gaugeRejected.errors[0].code, 'INPUT_UNIT_UNSUPPORTED');

  const over30 = calculateT28SurgeMomentum({ ...baseClose, closureTimeS: 30.1 });
  assert.equal(over30.ok, false);
  assert.equal(over30.errors[0].code, 'T28_CLOSURE_TIME_EXCEEDS_30S');

  const unknownRule = calculateT28SurgeMomentum({ ...baseClose, valveType: 'UNKNOWN', closureTimeS: null, assumeUnknownValveDefaults: true });
  assert.equal(unknownRule.ok, true);
  assert.equal(unknownRule.valveType, 'Globe');
  assert(Math.abs(unknownRule.closureTimeS - (219.1 / 25.4)) < 1e-12);
});
