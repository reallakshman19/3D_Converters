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
import {
  calculateSingleElbowSlugLoad,
  calculateSlugTimeHistory,
  computeTrapezoidalPulseDlf,
} from '../converters/vibration/slug/index.js';

const ID = 'VIB.SLUG.TIME_HISTORY';
const run = (inputs) => calculateEngineering({ calculationId: ID, inputs, options: { qualificationMode: 'screening' } });
const BEND = Object.freeze({ outsideDiameterMm: 219.1, wallThicknessMm: 8.18, bendRadiusMm: 305, bendAngleDeg: 90 });
const WAVE = Object.freeze({
  mode: 'TRAVELING_WAVE_THA', initialSlugVelocityMS: 86.9, baseOutsideDiameterMm: 219.1, baseWallThicknessMm: 8.18,
  slugDensityKgM3: 33.3, slugLengthM: 100, bends: [BEND, { ...BEND, tanToTanMm: 4255 }],
});

test('slug loads are a registered calc, out of pending, and run only in an explicit qualification mode', () => {
  assert.equal(PENDING_ENGINEERING_CALCULATION_DEFINITIONS.some((item) => item.id === ID), false);
  assert.equal(getEngineeringCalculationDefinition(ID).authority.designAuthority, false);
  const result = calculateEngineering({ calculationId: ID, inputs: WAVE });
  assert.equal(result.ok, false);
  assert.equal(result.errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');
});

test('no slug input carries a default value (audit A494-02: velocity, density, fn and DLF were prefilled)', () => {
  for (const field of getEngineeringCalculationDefinition(ID).inputs) {
    assert.equal('default' in field, false, field.key);
    assert.equal('engineeringDefault' in field, false, field.key);
  }
});

test('the elbow dynamic load factor and the damping ratio are never assumed (falsifiers for DLF 2.0 and zeta 0.02)', () => {
  const elbow = { densityKgM3: 900, insideDiameterM: 0.35, velocityMS: 20, elbowAngleDeg: 78 };
  assert.equal(calculateSingleElbowSlugLoad(elbow).ok, false);
  assert.equal(calculateSingleElbowSlugLoad({ ...elbow, dynamicFactor: 2 }).ok, true);
  const noDamping = calculateSlugTimeHistory({ ...WAVE, naturalFrequencyHz: 14 });
  assert.equal(noDamping.ok, false);
  assert.equal(noDamping.errors[0].code, 'SLUG_DAMPING_RATIO_REQUIRED');
  assert.equal(calculateSlugTimeHistory({ ...WAVE, naturalFrequencyHz: 14, dampingRatio: 0 }).ok, true);
});

test('no method is guessed from the inputs, and no invented force limit is applied', () => {
  const { mode, ...noMode } = WAVE;
  assert.equal(calculateSlugTimeHistory(noMode).ok, false);
  const result = run(WAVE);
  assert.equal(result.ok, true);
  assert.equal(result.checks.some((c) => c.status === 'FAIL' || c.limit !== undefined), false);
});

test('a second bend needs its tangent-to-tangent length, and overlapping bends are refused', () => {
  const missing = calculateSlugTimeHistory({ ...WAVE, bends: [BEND, BEND] });
  assert.equal(missing.errors[0].code, 'SLUG_TAN_TO_TAN_REQUIRED');
  const overlap = calculateSlugTimeHistory({ ...WAVE, bends: [BEND, { ...BEND, tanToTanMm: 500 }] });
  assert.equal(overlap.errors[0].code, 'SLUG_BENDS_OVERLAP');
});

test('bend force is 2 rho A v^2 sin(theta/2) and the next bend starts after the straight between tangents', () => {
  const r = calculateSlugTimeHistory(WAVE);
  const a = (Math.PI / 4) * (219.1 - 2 * 8.18) ** 2 / 1e6;
  assert.ok(Math.abs(r.bends[0].totalForceN - 2 * a * 33.3 * 86.9 ** 2 * Math.SQRT1_2) < 1e-9);
  assert.ok(Math.abs(r.bends[1].tn1Ms - (r.bends[0].tn2Ms + (4255 - 2 * 305) / 86.9)) < 1e-12);
});

test('DLF matches the closed forms: step 2, damped step 1 + exp(-zeta pi / sqrt(1 - zeta^2)), ramped step', () => {
  const step = (zeta) => computeTrapezoidalPulseDlf({ rampTimeMs: 0, fullLoadTimeMs: 1000, naturalFrequencyHz: 10, dampingRatio: zeta }).dlfMax;
  assert.ok(Math.abs(step(0) - 2) < 1e-4);
  assert.ok(Math.abs(step(0.05) - (1 + Math.exp(-0.05 * Math.PI / Math.sqrt(1 - 0.0025)))) < 1e-4);
  const ramp = computeTrapezoidalPulseDlf({ rampTimeMs: 50, fullLoadTimeMs: 1000, naturalFrequencyHz: 10, dampingRatio: 0 }).dlfMax;
  assert.ok(Math.abs(ramp - (1 + 2 / Math.PI)) < 1e-4);
});

test('a base pipe size fills OD, wall and bore, each with its source', () => {
  const result = resolveCatalogPrefill(ID, { nps: '8', schedule: '40' });
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result.values).sort(), ['baseOutsideDiameterMm', 'baseWallThicknessMm', 'insideDiameterMm']);
  assert.deepEqual(unsourcedPrefillKeys(result), []);
});

test('slug modules stay small, use named exports and match their docs mirrors', () => {
  for (const rel of ['caesar-pulse.js', 'calculate-slug.js', 'index.js', 'single-elbow.js', 'traveling-wave.js']) {
    const src = fs.readFileSync(new URL(`../converters/vibration/slug/${rel}`, import.meta.url), 'utf8');
    assert.equal(fs.readFileSync(new URL(`../docs/converters/vibration/slug/${rel}`, import.meta.url), 'utf8'), src, rel);
    assert.ok(src.split('\n').length < 300, rel);
    assert.equal(/export\s+default/u.test(src), false, rel);
  }
});
