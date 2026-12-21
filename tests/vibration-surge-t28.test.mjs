import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  calculateEngineering,
  getEngineeringCalculationDefinition,
  resolveCatalogPrefill,
  unsourcedPrefillKeys,
} from '../converters/engineering-calculations/index.js';
import { PENDING_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/pending-definitions.js';
import { calculateT28SurgeMomentum } from '../converters/vibration/transients/index.js';

const ID = 'VIB.SURGE.MOMENTUM';
const run = (inputs, inputUnits = {}) => calculateEngineering({ calculationId: ID, inputs, inputUnits, options: { qualificationMode: 'screening' } });
const D42 = Object.freeze({
  operationCase: 'LIQUID_CLOSURE', densityKgM3: 1000, velocityMS: 2.9, outsideDiameterMm: 273, wallThicknessMm: 9.271,
  schedule40ThicknessMm: 9.271, closureTimeS: 5, upstreamPressurePa: 650000, bulkModulusPa: 2.19e9, youngsModulusPa: 2.07e11,
  upstreamLengthM: 2, valveType: 'GLOBE', supportStiffness: 'FLEXIBLE',
});

test('surge is a registered calc, out of pending, and runs only in an explicit qualification mode', () => {
  assert.equal(PENDING_ENGINEERING_CALCULATION_DEFINITIONS.some((item) => item.id === ID), false);
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition.authority.designAuthority, false);
  const result = calculateEngineering({ calculationId: ID, inputs: { operationCase: 'DRY_GAS_CLOSURE' } });
  assert.equal(result.ok, false);
  assert.equal(result.errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');
});

test('no surge input carries a default value (audit A494-03)', () => {
  for (const field of getEngineeringCalculationDefinition(ID).inputs) {
    assert.equal('default' in field, false, field.key);
    assert.equal('engineeringDefault' in field, false, field.key);
  }
});

test('wave speed includes pipe wall elasticity: EI D.4.2 gives 1293 m/s (falsifier for the rigid-pipe 1480 m/s)', () => {
  const result = run(D42);
  assert.equal(result.ok, true);
  assert.ok(Math.abs(result.outputs.speedOfSoundMS - 1293) / 1293 < 0.001, String(result.outputs.speedOfSoundMS));
  const rigid = Math.sqrt(2.19e9 / 1000);
  assert.ok(result.outputs.speedOfSoundMS < rigid - 100);
});

test('a blank closure valve type is refused; UNKNOWN or the opt-in applies the EI Globe, 1 s per inch rule', () => {
  const { valveType, closureTimeS, ...rest } = D42;
  const blank = calculateT28SurgeMomentum({ ...rest });
  assert.equal(blank.ok, false);
  assert.equal(blank.errors[0].code, 'T28_VALVE_TYPE_REQUIRED');
  const unknown = calculateT28SurgeMomentum({ ...rest, valveType: 'UNKNOWN' });
  assert.equal(unknown.ok, true);
  assert.equal(unknown.assumedUnknownValveDefaults, true);
  assert.ok(Math.abs(unknown.closureTimeS - 273 / 25.4) < 1e-12);
  assert.equal(calculateT28SurgeMomentum({ ...rest, assumeUnknownValveDefaults: true }).ok, true);
});

test('a pipe size fills Dext, T and the Sch 40 wall of that size, each with its source', () => {
  const result = resolveCatalogPrefill(ID, { nps: '4', schedule: '120' });
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result.values).sort(), ['outsideDiameterMm', 'schedule40ThicknessMm', 'wallThicknessMm']);
  assert.deepEqual(unsourcedPrefillKeys(result), []);
  assert.match(result.fieldSources.schedule40ThicknessMm, /Sch 40/u);
});

test('transient modules stay small, use named exports and match their docs mirrors', () => {
  for (const rel of ['calculate-t28.js', 'index.js', 'limit-force.js', 'liquid-closure.js', 'liquid-opening.js']) {
    const src = fs.readFileSync(new URL(`../converters/vibration/transients/${rel}`, import.meta.url), 'utf8');
    assert.equal(fs.readFileSync(new URL(`../docs/converters/vibration/transients/${rel}`, import.meta.url), 'utf8'), src, rel);
    assert.ok(src.split('\n').length < 300, rel);
    assert.equal(/export\s+default/u.test(src), false, rel);
  }
});
