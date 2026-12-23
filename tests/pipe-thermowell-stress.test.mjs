import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateEngineering } from '../converters/engineering-calculations/index.js';
import { evaluateThermowellStress, THERMOWELL_STRESS_FIELDS } from '../converters/vibration/thermowell/stress-ptc193.js';
import { ASME_EXAMPLE_INPUTS } from '../converters/engineering-calculations/validation/suites/pipe-thermowell-stress.js';

const PSI = 6894.757293168361;
const run = (inputs) => calculateEngineering({ calculationId: 'PIPE.THERMOWELL.STRESS', inputs, inputUnits: {}, options: { qualificationMode: 'screening' } });
const near = (actual, expected, rel = 0.003) => assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${actual} vs ${expected}`);

test('ASME worked example: frequencies, stresses and verdict match the published values', () => {
  const r = run(ASME_EXAMPLE_INPUTS);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  near(r.outputs.naturalFrequencyApproxHz, 2095); near(r.outputs.naturalFrequencyMountedHz, 2176); near(r.outputs.sheddingFrequencyHz, 778.8);
  near(r.outputs.vonMisesStressMPa * 1e6 / PSI, 191.0); near(r.outputs.peakOscillatingStressMPa * 1e6 / PSI, 348.9);
  near(r.outputs.fatigueStressLimitMPa * 1e6 / PSI, 2816);
  assert.equal(r.assessment.outcome, 'PASS'); assert.equal(r.assessment.designAuthority, false);
});

test('every standard factor is required: blanking any one refuses with INPUT_REQUIRED and no default', () => {
  for (const [key] of THERMOWELL_STRESS_FIELDS) {
    const { [key]: _drop, ...rest } = ASME_EXAMPLE_INPUTS;
    const r = run(rest);
    assert.equal(r.ok, false, key);
    assert.equal(r.errors[0].code, 'INPUT_REQUIRED', key);
  }
});

test('frequency check is indeterminate, not a pass or fail, at or above 0.4 fc', () => {
  const r = evaluateThermowellStress({ ...ASME_EXAMPLE_INPUTS, velocityMS: ASME_EXAMPLE_INPUTS.velocityMS * 1.2 });
  assert.ok(r.flow.r >= 0.4);
  assert.equal(r.checks.find((c) => c.id === 'FREQUENCY_LIMIT').status, 'INDETERMINATE');
  assert.equal(r.verdict, 'INDETERMINATE');
});

test('above in-line resonance the dynamic check is indeterminate and the pass-through stress is checked', () => {
  const r = evaluateThermowellStress({ ...ASME_EXAMPLE_INPUTS, velocityMS: ASME_EXAMPLE_INPUTS.velocityMS * 1.6 });
  assert.equal(r.flow.fmIn, null);
  assert.equal(r.checks.find((c) => c.id === 'DYNAMIC_STRESS').status, 'INDETERMINATE');
  assert.equal(r.checks.find((c) => c.id === 'IN_LINE_RESONANCE').status, 'FAIL');
});
