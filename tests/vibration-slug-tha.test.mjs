import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  SLUG_MODES,
  calculateSingleElbowSlugLoad,
  calculateSlugTimeHistory,
  computeTrapezoidalPulseDlf,
} from '../converters/vibration/slug/index.js';
import { calculateEngineering } from '../converters/engineering-calculations/index.js';

const ROOT = new URL('../', import.meta.url);
const BENCH = JSON.parse(fs.readFileSync(new URL('../Benchmarks/VibrationSlug/slug-tha-benchmarks-v1.json', import.meta.url), 'utf8'));

test('Slug THA modules stay under 300 lines, use named exports, and match docs mirrors', () => {
  assert.deepEqual(SLUG_MODES, ['TRAVELING_WAVE_THA', 'SINGLE_ELBOW_MOMENTUM']);
  for (const rel of [
    'converters/vibration/slug/single-elbow.js',
    'converters/vibration/slug/traveling-wave.js',
    'converters/vibration/slug/caesar-pulse.js',
    'converters/vibration/slug/calculate-slug.js',
    'converters/vibration/slug/index.js',
    'converters/engineering-calculations/adapters/vibration-slug.js',
    'tabs/vibration-slug-view.js',
    'tabs/vibration-slug-workspace.js',
  ]) {
    const src = fs.readFileSync(new URL(rel, ROOT), 'utf8');
    const doc = fs.readFileSync(new URL(`docs/${rel}`, ROOT), 'utf8');
    assert.equal(src, doc, `${rel} out of sync with docs/${rel}`);
    assert(src.split(/\r?\n/u).length < 300, `${rel} exceeds 300 lines`);
    assert.equal(/\bexport\s+default\b/u.test(src), false, `${rel} uses forbidden default export`);
  }
});

test('Slugflow Time History master Rev A Long & Short Slug match all 7 bends (force, components, tn1..tn4)', () => {
  for (const sheet of ['Time-History - Long Slug', 'Time-History - Short Slug']) {
    const data = BENCH.masterRevA[sheet];
    const res = calculateSlugTimeHistory({
      mode: 'TRAVELING_WAVE_THA',
      ...data.baseInput,
      bends: data.bends.map(({ expected, ...b }) => b),
      naturalFrequencyHz: 14.0,
    });
    assert.equal(res.ok, true, sheet);
    assert(Math.abs(res.baseCsaMm2 - data.baseInput.baseCsaMm2) < 1e-4, `${sheet} baseCSA`);
    assert.equal(res.bends.length, 7);
    assert.equal(res.caesarExportRows.length, 28);
    if (sheet.includes('Long')) {
      assert(res.sdofEnvelope.dlfMax > 1.75 && res.sdofEnvelope.dlfMax <= 2.02, `Long DLF=${res.sdofEnvelope.dlfMax}`);
    } else {
      assert(res.sdofEnvelope.dlfMax > 0.2 && res.sdofEnvelope.dlfMax < 1.0, `Short impulsive DLF=${res.sdofEnvelope.dlfMax}`);
    }
    data.bends.forEach((b, idx) => {
      const actual = res.bends[idx];
      const exp = b.expected;
      assert(Math.abs(actual.comp1ForceN - exp.comp1ForceN) < 1e-5, `${sheet} B${b.bendNo} F1`);
      assert(Math.abs(actual.comp2ForceN - exp.comp2ForceN) < 1e-5, `${sheet} B${b.bendNo} F2`);
      assert(Math.abs(actual.tn1Ms - exp.tn1Ms) <= 0.6, `${sheet} B${b.bendNo} tn1: ${actual.tn1Ms} vs ${exp.tn1Ms}`);
      assert(Math.abs(actual.tn2Ms - exp.tn2Ms) <= 0.6, `${sheet} B${b.bendNo} tn2: ${actual.tn2Ms} vs ${exp.tn2Ms}`);
      assert(Math.abs(actual.tn3Ms - exp.tn3Ms) <= 0.6, `${sheet} B${b.bendNo} tn3: ${actual.tn3Ms} vs ${exp.tn3Ms}`);
      assert(Math.abs(actual.tn4Ms - exp.tn4Ms) <= 0.6, `${sheet} B${b.bendNo} tn4: ${actual.tn4Ms} vs ${exp.tn4Ms}`);
      assert(Math.abs(actual.rampTimeMs - exp.rampTimeMs) <= 0.6, `${sheet} B${b.bendNo} ramp: ${actual.rampTimeMs} vs ${exp.rampTimeMs}`);
      assert(Math.abs(actual.fullLoadTimeMs - exp.fullLoadTimeMs) <= 0.6, `${sheet} B${b.bendNo} fullLoad: ${actual.fullLoadTimeMs} vs ${exp.fullLoadTimeMs}`);
    });
  }
});

test('ITHACA single-elbow slug model reproduces Ka, Kp, and 30/45/78/90 deg elbow factors', () => {
  const { input, workbookApproxPi3142 } = BENCH.ithacaElbow;
  const res78 = calculateSingleElbowSlugLoad(input);
  assert.equal(res78.ok, true);
  assert(Math.abs(res78.ka - workbookApproxPi3142.ka) < 1e-6);
  assert(Math.abs(res78.kp - workbookApproxPi3142.kp) < 1e-6);
  // Note: workbook cell AO43 uses 3.142/4*D^2 (~0.096169 vs exact pi*D^2/4=0.096211)
  assert(Math.abs(res78.fxKn - workbookApproxPi3142.fxKn) < 0.05);
  assert(Math.abs(res78.fyKn - workbookApproxPi3142.fyKn) < 0.05);

  const deg90 = calculateSingleElbowSlugLoad({ ...input, elbowAngleDeg: 90 });
  assert(Math.abs(deg90.ka - 2.0) < 1e-12 && Math.abs(deg90.kp - 2.0) < 1e-12);
  const deg45 = calculateSingleElbowSlugLoad({ ...input, elbowAngleDeg: 45 });
  assert(Math.abs(deg45.ka - 0.5857864376269049) < 1e-12);
  assert(Math.abs(deg45.kp - Math.SQRT2) < 1e-12);
  const deg30 = calculateSingleElbowSlugLoad({ ...input, elbowAngleDeg: 30 });
  assert(Math.abs(deg30.kp - 1.0) < 1e-12);
});

test('CAESAR II SDOF trapezoidal pulse DLF matches theoretical step (2.0), triangular (td/Tn=1), and impulsive asymptotes', () => {
  // Fast ramp step-like long dwell -> approaches theoretical undamped step DLF = 2.0
  const stepPulse = computeTrapezoidalPulseDlf({ rampTimeMs: 0.5, fullLoadTimeMs: 500, naturalFrequencyHz: 10, dampingRatio: 0 });
  assert(stepPulse.dlfMax > 1.98 && stepPulse.dlfMax <= 2.01);

  // Symmetric triangle td/Tn = 1.0 (tr=50ms, tf=0, fn=10Hz -> Tn=100ms): analytical DLF ~ 1.523
  const triUnit = computeTrapezoidalPulseDlf({ rampTimeMs: 50, fullLoadTimeMs: 0, naturalFrequencyHz: 10, dampingRatio: 0 });
  assert(Math.abs(triUnit.dlfMax - 1.523) < 0.02, `triUnit=${triUnit.dlfMax}`);

  // Short impulsive triangle td/Tn = 0.05 -> DLF ~ pi * td / Tn = 0.157 (actually half area: pi/2 * 0.05 -> area=0.5*td -> max = wn*I = 2*pi*(0.5*td/Tn) = pi*td/Tn = 0.1571)
  const impulseTri = computeTrapezoidalPulseDlf({ rampTimeMs: 2.5, fullLoadTimeMs: 0, naturalFrequencyHz: 10, dampingRatio: 0 });
  assert(Math.abs(impulseTri.dlfMax - Math.PI * 0.05) < 0.01, `impulseTri=${impulseTri.dlfMax}`);

  // Extreme long-duration / fast-rise stability (must stay bounded <= 2.0 via analytical piecewise Duhamel solver)
  const longFastRise = computeTrapezoidalPulseDlf({ rampTimeMs: 0.01, fullLoadTimeMs: 5000, naturalFrequencyHz: 50, dampingRatio: 0 });
  assert.equal(Number.isFinite(longFastRise.dlfMax), true);
  assert(longFastRise.dlfMax > 1.98 && longFastRise.dlfMax <= 2.001, `longFastRise=${longFastRise.dlfMax}`);

  const ultraLong = computeTrapezoidalPulseDlf({ rampTimeMs: 1, fullLoadTimeMs: 100000, naturalFrequencyHz: 10, dampingRatio: 0 });
  assert.equal(Number.isFinite(ultraLong.dlfMax), true);
  assert(ultraLong.dlfMax > 1.95 && ultraLong.dlfMax <= 2.001, `ultraLong=${ultraLong.dlfMax}`);
});

test('VIB.SLUG.TIME_HISTORY registered adapter enforces bounded screening authority and executes Rev A + ITHACA modes', () => {
  const blockedStrict = calculateEngineering({
    calculationId: 'VIB.SLUG.TIME_HISTORY',
    inputs: { mode: 'SINGLE_ELBOW_MOMENTUM', densityKgM3: 900, insideDiameterM: 0.35, velocityMS: 20, elbowAngleDeg: 78, dynamicFactor: 2 },
    options: { qualificationMode: 'strict' },
  });
  assert.equal(blockedStrict.ok, false);
  assert.equal(blockedStrict.errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');

  const ithaca = calculateEngineering({
    calculationId: 'VIB.SLUG.TIME_HISTORY',
    inputs: { mode: 'SINGLE_ELBOW_MOMENTUM', densityKgM3: 900, insideDiameterM: 0.35, velocityMS: 20, elbowAngleDeg: 78, dynamicFactor: 2 },
    options: { qualificationMode: 'screening', includeEvidence: true },
  });
  assert.equal(ithaca.ok, true);
  assert.equal(ithaca.outputs.maxTotalForceKn.toFixed(3), '87.189');
  assert.equal(ithaca.assessment.designAuthority, false);
  assert.equal(ithaca.assessment.screeningAuthority, 'AUTHORIZED_BOUNDED');

  const baseLongInputs = {
    mode: 'TRAVELING_WAVE_THA',
    ...BENCH.masterRevA['Time-History - Long Slug'].baseInput,
    bends: BENCH.masterRevA['Time-History - Long Slug'].bends.map(({ expected, ...b }) => b),
    naturalFrequencyHz: 14,
  };
  const longSlug = calculateEngineering({
    calculationId: 'VIB.SLUG.TIME_HISTORY',
    inputs: baseLongInputs,
    options: { qualificationMode: 'screening' },
  });
  assert.equal(longSlug.ok, true);
  assert.equal(longSlug.outputs.maxTotalForceKn.toFixed(3), '11.481');
  assert.equal(longSlug.outputs.bendCount, 7);

  const dampedSlug = calculateEngineering({
    calculationId: 'VIB.SLUG.TIME_HISTORY',
    inputs: { ...baseLongInputs, dampingRatio: 0.25 },
    options: { qualificationMode: 'screening' },
  });
  assert.equal(dampedSlug.ok, true);
  assert(dampedSlug.outputs.dlfMax < longSlug.outputs.dlfMax - 0.3, `Expected zeta=0.25 to reduce DLF cleanly (got ${dampedSlug.outputs.dlfMax} vs ${longSlug.outputs.dlfMax})`);
});
