import test from 'node:test';
import assert from 'node:assert/strict';
import { feaCheckState } from '../converters/engineering-calculations/supports/cl-a1/fea-check-state.mjs';

test('CL-A1 FEA tab mark: solved, warning or unsolved from the solver flags', () => {
  assert.equal(feaCheckState(null), 'unsolved');
  assert.equal(feaCheckState(undefined), 'unsolved');
  assert.equal(feaCheckState({ converged: true }), 'solved');
  assert.equal(feaCheckState({ converged: false }), 'warning');
  assert.equal(feaCheckState({ pinContact: { converged: false } }), 'warning');
  assert.equal(feaCheckState({ pinContact: { converged: true } }), 'solved');
  assert.equal(feaCheckState({ converged: true, pinContact: { converged: false } }), 'warning');
  assert.equal(feaCheckState({ stress: 12 }), 'solved', 'a check with no flag stays solved');
});
