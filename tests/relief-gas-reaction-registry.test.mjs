import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  RELIEF_GAS_REACTION_ENGINEERING_CALCULATION_ID,
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listEngineeringCalculations,
} from '../converters/engineering-calculations/index.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/gas-relief-reaction-workbook-cases.json', import.meta.url), 'utf8'));
const ID = RELIEF_GAS_REACTION_ENGINEERING_CALCULATION_ID;
const LBF = 4.4482216152605;
const PSI = 6894.757293168361;
const byId = Object.fromEntries(fixture.cases.map((item) => [item.id, item]));

function close(actual, expected, tolerance = 1e-12) {
  assert(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
}

function run(item) {
  return calculateEngineering({ calculationId: ID, inputs: item.inputs, inputUnits: item.inputUnits });
}

test('gas relief reaction is registered as an available benchmark-only RELIEF calculation', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition?.family, 'RELIEF');
  assert.equal(definition?.authority?.calculationState, 'BENCHMARK_ONLY');
  assert.equal(definition?.authority?.codeCompliance, false);
  assert.ok(listEngineeringCalculations({ availableOnly: true }).some((item) => item.id === ID));
  for (const key of ['dynamicLoadFactor', 'atmosphericPressure']) {
    assert.equal(definition.inputs.find((field) => field.key === key)?.engineeringDefault, undefined, `${key} must not be defaulted`);
  }
});

test('RVCalc Imperial sheet (exact API 520 form) reproduces F1, P2, F2 and F4; F3 within its R and g rounding', () => {
  const item = byId.RVCALC_IMPERIAL;
  const result = run(item);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const out = result.outputs;
  close(out.momentumForce / LBF, item.expected.momentumForce, 1e-12);
  close(out.exitPressure / PSI, item.expected.exitPressure_psig, 1e-12);
  close(out.pressureForce / LBF, item.expected.pressureForce, 1e-12);
  close(out.openSystemForce / LBF, item.expected.openSystemForce, 1e-12);
  close(out.dynamicForce / LBF, item.expected.dynamicForce, 1e-12);
  // Sheet uses R = 1545.3/M and g = 32.2 instead of exact values: 0.08 %.
  close(out.closedSystemForce / LBF, item.expected.closedSystemForce, 0.001);
  assert.equal(out.governingCase, 'DYNAMIC_POP');
  assert.equal(result.qualification.designAuthority, false);
});

test('RVCalc Metric sheet agrees within its rounded constants and gives zero pressure force', () => {
  const item = byId.RVCALC_METRIC;
  const result = run(item);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const out = result.outputs;
  // Sheet rounds 129.4 to 129 and 35.95 to 36: 0.32 % and 0.1 %.
  close(out.momentumForce, item.expected.momentumForce, 0.004);
  close(out.dynamicForce, item.expected.dynamicForce, 0.004);
  close(out.exitPressure / 1000, item.expected.exitPressure_kPag, 0.002);
  assert.equal(out.pressureForce, 0);
  close(out.closedSystemForce, item.expected.closedSystemForce, 1e-5);
  assert.ok(result.warnings.some((warning) => warning.code === 'EXIT_PRESSURE_BELOW_ATMOSPHERE'));
});

test('Gas Flow Rev A sheet reproduces F1 and F4; F3 within its R and g rounding', () => {
  const item = byId.GAS_FLOW_REV_A;
  const result = run(item);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  close(result.outputs.momentumForce / LBF, item.expected.momentumForce, 1e-12);
  close(result.outputs.dynamicForce / LBF, item.expected.dynamicForce, 1e-12);
  // Sheet uses R = 1544/M and g = 32.2: 0.17 %.
  close(result.outputs.closedSystemForce / LBF, item.expected.closedSystemForce, 0.002);
});

test('hand case: closed-system force equals density x velocity squared x area', () => {
  // Air-like gas: M = 28.97, T = 300 K, 2 kg/s through 0.001 m2 at 10 bara.
  const inputs = {
    massFlowRate: 2, reliefTemperature: 300, specificHeatRatio: 1.4, molecularWeight: 28.97,
    setPressure: 1e6 - 101325, atmosphericPressure: 101325, dischargeExitArea: 0.01, closedSystemFlowArea: 0.001, dynamicLoadFactor: 1.5,
  };
  const result = calculateEngineering({ calculationId: ID, inputs });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const density = 1e6 / ((8314.462618 / 28.97) * 300);
  const velocity = 2 / (density * 0.001);
  close(result.outputs.closedSystemForce, density * velocity ** 2 * 0.001, 1e-12);
  close(result.outputs.dynamicForce, 1.5 * result.outputs.momentumForce, 1e-12);
});

test('missing dynamic load factor and k of 1 or less fail closed', () => {
  const base = { ...byId.RVCALC_IMPERIAL.inputs };
  delete base.dynamicLoadFactor;
  const missing = calculateEngineering({ calculationId: ID, inputs: base, inputUnits: byId.RVCALC_IMPERIAL.inputUnits });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((error) => error.code === 'INPUT_REQUIRED' && error.field === 'dynamicLoadFactor'));
  const badK = calculateEngineering({
    calculationId: ID,
    inputs: { ...byId.RVCALC_IMPERIAL.inputs, specificHeatRatio: 1 },
    inputUnits: byId.RVCALC_IMPERIAL.inputUnits,
  });
  assert.equal(badK.ok, false);
  assert.ok(badK.errors.some((error) => error.code === 'INPUT_INVALID'));
});

test('docs mirror holds the same gas relief kernel, adapter and registry wiring', () => {
  for (const path of [
    'converters/engineering-calculations/relief/gas-reaction.js',
    'converters/engineering-calculations/adapters/relief-gas-reaction.js',
    'converters/engineering-calculations/default-registry.js',
    'converters/engineering-calculations/pending-definitions.js',
    'converters/engineering-calculations/index.js',
  ]) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    const mirror = readFileSync(new URL(`../docs/${path}`, import.meta.url), 'utf8');
    assert.equal(mirror, source, `docs/${path} differs from ${path}`);
  }
});
