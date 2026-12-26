import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMasterValue } from '../converters/engineering-calculations/supports/cl-a1/fea-master-fields.mjs';

const numberField = ['fl', 'Left cut-face force Fₗ (N)', 'split', 'number'];
const jsonField = ['history', 'Twist history', 'friction', 'json'];

test('All inputs shows filled numbers to ten figures', () => {
  assert.equal(formatMasterValue(numberField, 13335.000000000002), '13335');
  assert.equal(formatMasterValue(numberField, 127.27900000000001), '127.279');
  assert.equal(formatMasterValue(numberField, 0.0001), '0.0001');
  assert.equal(formatMasterValue(numberField, 210000), '210000');
});

test('blank, text and list values are shown as before', () => {
  assert.equal(formatMasterValue(numberField, null), '');
  assert.equal(formatMasterValue(numberField, 'plane-stress'), 'plane-stress');
  assert.equal(formatMasterValue(jsonField, [0, 0.0002, 0.001]), '[0,0.0002,0.001]');
});
