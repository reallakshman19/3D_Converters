import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  FLANGE_GRE_ENGINEERING_CALCULATION_ID,
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listEngineeringCalculations,
} from '../converters/engineering-calculations/index.js';

const rows = JSON.parse(readFileSync(
  new URL('./fixtures/flange-gre-equivalent-pressure-workbook-rows.json', import.meta.url),
  'utf8',
));

// Factors as written in the recovered FLANGE LEAKAGE CHECK GRE workbook (caller-supplied, never defaulted).
const WORKBOOK_FACTORS = Object.freeze({
  qualifiedPressureMultiplier: 2,
  basePartFactor: 0.56,
  designCategoryMultiplier: 1.24,
  sustainedCategoryMultiplier: 1,
  hydrotestCategoryMultiplier: 1.33,
});

const WORKBOOK_UNITS = Object.freeze({
  flangeRating: 'barg',
  designPressure: 'barg',
  hydrotestPressure: 'barg',
  meanGasketDiameter: 'mm',
});

function close(actual, expected, tolerance = 1e-12) {
  assert(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
}

function workbookInputs(row) {
  return {
    ...WORKBOOK_FACTORS,
    flangeRating: row.qualifiedPressureBar / WORKBOOK_FACTORS.qualifiedPressureMultiplier,
    meanGasketDiameter: row.meanGasketDiameterMm,
    designPressure: row.systemDesignPressureBar,
    hydrotestPressure: row.systemTestPressureBar,
    designAxialForce: row.design.axialForceN,
    designBendingMoment: row.design.bendingMomentNm,
    sustainedAxialForce: row.sustained.axialForceN,
    sustainedBendingMoment: row.sustained.bendingMomentNm,
    hydrotestAxialForce: row.hydro.axialForceN,
    hydrotestBendingMoment: row.hydro.bendingMomentNm,
  };
}

test('GRE flange is registered as an available, non-authorizing benchmark-only FLANGE calculation', () => {
  const definition = getEngineeringCalculationDefinition(FLANGE_GRE_ENGINEERING_CALCULATION_ID);
  assert.equal(definition?.family, 'FLANGE');
  assert.equal(definition?.authority?.calculationState, 'BENCHMARK_ONLY');
  assert.equal(definition?.authority?.codeCompliance, false);
  assert.equal(definition?.qualificationIssue, undefined);
  assert.ok(listEngineeringCalculations({ availableOnly: true })
    .some((item) => item.id === FLANGE_GRE_ENGINEERING_CALCULATION_ID));
  for (const key of Object.keys(WORKBOOK_FACTORS)) {
    assert.equal(definition.inputs.find((field) => field.key === key)?.engineeringDefault, undefined, `${key} must not be defaulted`);
  }
});

for (const row of rows) {
  test(`central engine reproduces GRE workbook row ${row.row} (node ${row.node}) in bar and mm`, () => {
    const result = calculateEngineering({
      calculationId: FLANGE_GRE_ENGINEERING_CALCULATION_ID,
      inputs: workbookInputs(row),
      inputUnits: WORKBOOK_UNITS,
    });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    close(result.outputs.designEquivalentPressure / 1e5, row.design.equivalentPressureBar);
    close(result.outputs.sustainedEquivalentPressure / 1e5, row.sustained.equivalentPressureBar);
    close(result.outputs.hydrotestEquivalentPressure / 1e5, row.hydro.equivalentPressureBar);
    close(result.outputs.qualifiedPressure / 1e5, row.qualifiedPressureBar);
    assert.equal(result.outputs.allCasesPass, true);
    assert.equal(result.checks.length, 3);
    assert(result.checks.every((check) => check.status === 'PASS' && check.authority === 'BENCHMARK_ONLY'));
    assert.equal(result.qualification.effective, 'BENCHMARK_ONLY');
    assert.equal(result.qualification.designAuthority, false);
  });
}

// Independent hand case: G = 0.5 m, loads sized to give exactly 1.0 bar bending and 0.5 bar axial equivalent pressure.
const G = 0.5;
const HAND_MOMENT = 1e5 * Math.PI * G ** 3 / 16;
const HAND_FORCE = 0.5e5 * Math.PI * G ** 2 / 4;

function handInputs(basePartFactor) {
  return {
    flangeRating: 1.6e6,
    qualifiedPressureMultiplier: 2,
    basePartFactor,
    designCategoryMultiplier: 1,
    sustainedCategoryMultiplier: 1,
    hydrotestCategoryMultiplier: 1,
    meanGasketDiameter: G,
    designPressure: 1e6,
    hydrotestPressure: 1.5e6,
    designAxialForce: -HAND_FORCE,
    designBendingMoment: HAND_MOMENT,
    sustainedAxialForce: HAND_FORCE,
    sustainedBendingMoment: HAND_MOMENT,
    hydrotestAxialForce: HAND_FORCE,
    hydrotestBendingMoment: HAND_MOMENT,
  };
}

test('independent hand case: equivalent pressure, allowable and governing case', () => {
  const result = calculateEngineering({ calculationId: FLANGE_GRE_ENGINEERING_CALCULATION_ID, inputs: handInputs(0.5) });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  close(result.outputs.designEquivalentPressure, 1.15e6, 1e-12);
  close(result.outputs.hydrotestEquivalentPressure, 1.65e6, 1e-12);
  close(result.outputs.designAllowablePressure, 1.6e6, 1e-12);
  close(result.outputs.governingUtilization, 1.65 / 1.6, 1e-12);
  assert.equal(result.outputs.governingCase, 'HYDROTEST');
  assert.equal(result.outputs.allCasesPass, false);
  assert.equal(result.checks.find((check) => check.id.endsWith('DESIGN')).status, 'PASS');
  assert.equal(result.checks.find((check) => check.id.endsWith('HYDROTEST')).status, 'FAIL');
  assert.equal(result.assessment.status, 'FAIL');
  assert.equal(result.assessment.governingEligible, false);
  assert.equal(result.assessment.codeCompliance, false);
});

test('missing factors fail closed instead of falling back to workbook values', () => {
  const inputs = handInputs(0.5);
  delete inputs.basePartFactor;
  const result = calculateEngineering({ calculationId: FLANGE_GRE_ENGINEERING_CALCULATION_ID, inputs });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.code === 'INPUT_REQUIRED' && error.field === 'basePartFactor'));
});

test('absolute pressure units are refused for gauge system pressures', () => {
  const result = calculateEngineering({
    calculationId: FLANGE_GRE_ENGINEERING_CALCULATION_ID,
    inputs: { ...workbookInputs(rows[0]) },
    inputUnits: { ...WORKBOOK_UNITS, designPressure: 'bara' },
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.code === 'INPUT_UNIT_UNSUPPORTED'));
});

test('docs mirror holds the same GRE adapter and registry wiring', () => {
  for (const path of [
    'converters/engineering-calculations/adapters/flange-gre.js',
    'converters/engineering-calculations/default-registry.js',
    'converters/engineering-calculations/pending-definitions.js',
    'converters/engineering-calculations/index.js',
  ]) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    const mirror = readFileSync(new URL(`../docs/${path}`, import.meta.url), 'utf8');
    assert.equal(mirror, source, `docs/${path} differs from ${path}`);
  }
});
