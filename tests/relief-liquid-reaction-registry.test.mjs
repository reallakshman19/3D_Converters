import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  RELIEF_LIQUID_REACTION_ENGINEERING_CALCULATION_ID,
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listEngineeringCalculations,
} from '../converters/engineering-calculations/index.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/liquid-relief-reaction-workbook-cases.json', import.meta.url), 'utf8'));
const ID = RELIEF_LIQUID_REACTION_ENGINEERING_CALCULATION_ID;
const byId = Object.fromEntries(fixture.cases.map((item) => [item.id, item]));

function close(actual, expected, tolerance = 1e-12) {
  assert(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
}

function run(item, inputs = item.inputs) {
  return calculateEngineering({ calculationId: ID, inputs, inputUnits: item.inputUnits });
}

test('liquid relief reaction is registered as an available benchmark-only RELIEF calculation', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition?.family, 'RELIEF');
  assert.equal(definition?.authority?.calculationState, 'BENCHMARK_ONLY');
  assert.equal(definition?.authority?.codeCompliance, false);
  assert.ok(listEngineeringCalculations({ availableOnly: true }).some((item) => item.id === ID));
  for (const field of definition.inputs) {
    assert.equal(field.engineeringDefault, undefined, `${field.key} must not be defaulted`);
    assert.equal(field.required, true, `${field.key} must be required`);
  }
});

test('ITHACA Liquid Relief sheet: flow exact; R, Rv, Rh within its 8.05 and 0.707 rounding', () => {
  const item = byId.ITHACA_04_RV_346;
  const result = run(item);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const out = result.outputs;
  close(out.actualMassFlowRate * 3600, item.expected.actualMassFlowRate_kg_h, 1e-12);
  // 8.05 vs exact 3600/sqrt(2e5) = 8.04984: 0.002 %.
  close(out.steadyForce, item.expected.steadyForce_N, 3e-5);
  // 0.707 vs cos 45 = 0.70711: 0.015 %.
  close(out.steadyVerticalForce, item.expected.steadyVerticalForce_N, 2e-4);
  close(out.dynamicHorizontalForce, item.expected.dynamicHorizontalForce_N, 2e-4);
  close(out.dynamicForce, 2 * out.steadyForce, 1e-12);
  assert.equal(result.qualification.designAuthority, false);
  assert.deepEqual(result.warnings, []);
});

test('Liquid Flow Rev A sheet: flow exact; R, Rh, Rv within its 8.0498 rounding', () => {
  const item = byId.LIQUID_FLOW_REV_A;
  const result = run(item);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const out = result.outputs;
  close(out.actualMassFlowRate * 3600, item.expected.actualMassFlowRate_kg_h, 1e-12);
  close(out.dynamicForce, item.expected.dynamicForce_N, 1e-5);
  close(out.dynamicHorizontalForce, item.expected.dynamicHorizontalForce_N, 1e-5);
  close(out.dynamicVerticalForce, item.expected.dynamicVerticalForce_N, 1e-5);
});

test('hand case: steady force equals density x jet area x velocity squared, and Bernoulli velocity', () => {
  // Water at 10 bar drop: v = sqrt(2e6/1000) = 44.72 m/s; 5 kg/s.
  const inputs = {
    requiredMassFlowRate: 5, requiredOrificeArea: 1e-4, selectedOrificeArea: 1e-4,
    inletPressure: 11e5, dischargePressure: 1e5, density: 1000, dynamicLoadFactor: 1.5, componentAngle: 90,
  };
  const result = calculateEngineering({ calculationId: ID, inputs });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const out = result.outputs;
  const v = Math.sqrt(2e6 / 1000);
  close(out.dischargeVelocity, v, 1e-12);
  close(out.steadyForce, 1000 * result.intermediates.jetArea * v ** 2, 1e-12);
  close(out.steadyForce, 5 * v, 1e-12);
  close(out.dynamicVerticalForce, 1.5 * 5 * v, 1e-12);
  assert.ok(Math.abs(out.dynamicHorizontalForce) < 1e-9);
});

test('missing dynamic load factor, discharge at or above inlet, and angle over 90 fail closed', () => {
  const item = byId.LIQUID_FLOW_REV_A;
  const missing = { ...item.inputs };
  delete missing.dynamicLoadFactor;
  const a = run(item, missing);
  assert.equal(a.ok, false);
  assert.ok(a.errors.some((error) => error.code === 'INPUT_REQUIRED' && error.field === 'dynamicLoadFactor'));
  const b = run(item, { ...item.inputs, dischargePressure: 87 });
  assert.equal(b.ok, false);
  assert.ok(b.errors.some((error) => error.code === 'INPUT_INVALID'));
  const c = run(item, { ...item.inputs, componentAngle: 95 });
  assert.equal(c.ok, false);
  const d = calculateEngineering({ calculationId: ID, inputs: item.inputs, inputUnits: { ...item.inputUnits, inletPressure: 'barg' } });
  assert.equal(d.ok, false, 'gauge pressure must not be accepted for the absolute inlet pressure');
});

test('selected orifice smaller than required gives a warning', () => {
  const item = byId.LIQUID_FLOW_REV_A;
  const result = run(item, { ...item.inputs, selectedOrificeArea: 0.196 });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.ok(result.warnings.some((warning) => warning.code === 'SELECTED_ORIFICE_SMALLER_THAN_REQUIRED'));
});

test('docs mirror holds the same liquid relief kernel, adapter and registry wiring', () => {
  for (const path of [
    'converters/engineering-calculations/relief/liquid-reaction.js',
    'converters/engineering-calculations/adapters/relief-liquid-reaction.js',
    'converters/engineering-calculations/default-registry.js',
    'converters/engineering-calculations/pending-definitions.js',
    'converters/engineering-calculations/index.js',
  ]) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    const mirror = readFileSync(new URL(`../docs/${path}`, import.meta.url), 'utf8');
    assert.equal(mirror, source, `docs/${path} differs from ${path}`);
  }
});
