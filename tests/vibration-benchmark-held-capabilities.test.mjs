import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ACTIVE_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/default-registry.js';
import { HELD_BENCHMARK_CAPABILITIES, heldActiveCapabilityIds } from '../converters/vibration/benchmark-held-capabilities.js';
import {
  VIBRATION_BENCHMARK_REGISTRY, evaluateVibrationBenchmarkRegistry, vibrationBenchmarkRegistryFingerprint,
} from '../converters/vibration/benchmark-registry.js';
import { EI_MAIN_LINE_MECHANISM_IDS, evaluateEiMainLineAggregation } from '../converters/vibration/ei-mainline-aggregation.js';
import { createVibrationMechanismAssessmentItem, createVibrationMechanismAssessmentSet } from '../converters/vibration/mechanisms/contracts.js';

const CAVITATION = 'VIB.CAVITATION.FLASHING';
const ACTIVE = ACTIVE_ENGINEERING_CALCULATION_DEFINITIONS.map((definition) => definition.id);
const SCOPE = Object.freeze({ line: 'L-1', caseId: 'NORMAL', canonicalId: 'L-1' });
const UNIT = { deadlegPulsation: 'DEADLEG_BRANCH', aiv: 'AIV_SOURCE_ASSESSMENT_PAIR', valveTransients: 'TRANSIENT_EVENT_PATH' };

function assessmentSet(mechanismId, governingLof) {
  return createVibrationMechanismAssessmentSet({
    mechanismId, scope: SCOPE,
    items: [createVibrationMechanismAssessmentItem({
      mechanismId, scope: SCOPE, childKey: 'a', childOrdinal: 0, implementationState: 'IMPLEMENTED_SCREENING',
      assessmentState: 'CALCULATED', resultState: 'CURRENT_RESULT', readiness: {}, result: { calculated: true, governingLof },
      qualification: { effective: 'SCREENING' }, evidence: { fixture: true },
    })],
  });
}

function aggregate(lofs) {
  const identifications = EI_MAIN_LINE_MECHANISM_IDS.map((mechanismId) => ({
    mechanismId, scope: SCOPE, assessmentUnitType: UNIT[mechanismId] ?? 'MAIN_LINE_SECTION',
    disposition: mechanismId in lofs ? 'REQUIRED' : 'NOT_APPLICABLE', evidence: { sourceId: 'TEST' }, reason: 'Test input.',
  }));
  return evaluateEiMainLineAggregation({ scope: SCOPE, identifications, assessmentSets: Object.entries(lofs).map(([id, lof]) => assessmentSet(id, lof)) });
}

test('cavitation is held: known to the registry, not executable there, and the registry stays READY', () => {
  assert.deepEqual(HELD_BENCHMARK_CAPABILITIES.map((row) => row.capabilityId), [CAVITATION]);
  const result = evaluateVibrationBenchmarkRegistry({ activeCapabilityIds: ACTIVE });
  assert.equal(result.state, 'READY');
  assert.deepEqual(result.heldCapabilityIds, [CAVITATION]);
  const mechanism = result.mechanisms.find((item) => item.mechanismId === 'cavitationFlashing');
  assert.equal(mechanism.executable, false);
  assert.equal(mechanism.state, 'NOT_REQUIRED');
});

test('a held calc never reaches the EI line total: that line gets no total, other lines are unaffected', () => {
  const plain = aggregate({ fit: 0.34 });
  assert.equal(plain.state, 'COMPLETE');
  assert.equal(plain.eiMainLineLof, 0.34);
  const cavitating = aggregate({ fit: 0.34, cavitationFlashing: 1 });
  assert.equal(cavitating.state, 'INCOMPLETE');
  assert.equal(cavitating.eiMainLineLof, null);
  assert.deepEqual(cavitating.reasons, ['BENCHMARK_NOT_READY:cavitationFlashing']);
});

test('a hold excuses only its own calc, and nothing once its mechanism is executable', () => {
  const other = evaluateVibrationBenchmarkRegistry({ activeCapabilityIds: [...ACTIVE, 'VIB.FUTURE.UNMAPPED'] });
  assert.equal(other.state, 'BLOCKED');
  assert.deepEqual(other.unmappedActiveCapabilityIds, ['VIB.FUTURE.UNMAPPED']);
  const executable = [{ mechanismId: 'cavitationFlashing', executionRequirement: 'EXECUTABLE' }];
  assert.deepEqual(heldActiveCapabilityIds([CAVITATION], executable), []);
  const promoted = structuredClone(VIBRATION_BENCHMARK_REGISTRY);
  const surge = promoted.mechanisms.find((item) => item.mechanismId === 'valveTransients');
  Object.assign(promoted.mechanisms.find((item) => item.mechanismId === 'cavitationFlashing'), {
    capabilityId: CAVITATION, executionRequirement: 'EXECUTABLE', benchmarkStatus: 'FROZEN_CUSTODY', branchCoverage: surge.branchCoverage, families: [],
  });
  promoted.fingerprint = vibrationBenchmarkRegistryFingerprint(promoted.mechanisms);
  const blocked = evaluateVibrationBenchmarkRegistry({ registry: promoted, activeCapabilityIds: ACTIVE });
  assert.equal(blocked.state, 'BLOCKED');
  assert.ok(blocked.mechanisms.find((item) => item.mechanismId === 'cavitationFlashing').reasons.includes('B1_CONTROLLED_FAMILY_MISSING'));
});

test('the held list and the registry match their docs mirrors', () => {
  for (const rel of ['converters/vibration/benchmark-held-capabilities.js', 'converters/vibration/benchmark-registry.js']) {
    const src = fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.equal(fs.readFileSync(new URL(`../docs/${rel}`, import.meta.url), 'utf8'), src, rel);
    assert.ok(src.split('\n').length < 300, rel);
  }
});
