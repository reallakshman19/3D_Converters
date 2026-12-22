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
import { calculateBlastLoad, interpolateDnvTable31DragBar } from '../converters/hazard/blast/index.js';

const ID = 'HAZARD.BLAST.SCREENING';
const run = (inputs) => calculateEngineering({ calculationId: ID, inputs, options: { qualificationMode: 'screening' } });
const BASE = Object.freeze({
  regime: 'OVERPRESSURE_AND_DRAG', dragBasis: 'ENTERED', dragPressureBar: 0.06, overpressureBar: 0.06,
  fdlf: 1.25, dragCoefficient: 1, referenceWindPressureKpa: 10, pipeOutsideDiameterMm: 323.9,
});

test('blast loads are a registered calc, out of pending, and run only in an explicit qualification mode', () => {
  assert.equal(PENDING_ENGINEERING_CALCULATION_DEFINITIONS.some((item) => item.id === ID), false);
  assert.equal(getEngineeringCalculationDefinition(ID).authority.designAuthority, false);
  const result = calculateEngineering({ calculationId: ID, inputs: BASE });
  assert.equal(result.errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');
});

test('no blast input carries a default (audit A494-02: FDLF 1.25, Cd 1.0 and 10 kN/m2 were assumed)', () => {
  for (const field of getEngineeringCalculationDefinition(ID).inputs) {
    assert.equal('default' in field, false, field.key);
    assert.equal('engineeringDefault' in field, false, field.key);
  }
  for (const key of ['fdlf', 'dragCoefficient', 'referenceWindPressureKpa', 'pipeOutsideDiameterMm']) {
    const input = { ...BASE };
    delete input[key];
    assert.equal(calculateBlastLoad(input).errors[0].code, 'BLAST_FACTOR_REQUIRED', key);
  }
});

test('the drag basis is the user\'s choice; nothing falls back to overpressure / 3 (audit A494-03)', () => {
  const { dragBasis, ...noBasis } = BASE;
  assert.equal(calculateBlastLoad(noBasis).errors[0].code, 'BLAST_DRAG_BASIS_REQUIRED');
  const { dragPressureBar, ...noDrag } = BASE;
  assert.equal(calculateBlastLoad(noDrag).errors[0].code, 'BLAST_DRAG_REQUIRED');
  const third = calculateBlastLoad({ ...noDrag, dragBasis: 'ONE_THIRD_OF_CRITICALITY_1_DRAG', criticality1DragPressureBar: 0.3 });
  assert.ok(Math.abs(third.dragBar - 0.1) < 1e-15);
  const result = run({ ...noDrag, dragBasis: 'ONE_THIRD_OF_CRITICALITY_1_DRAG', criticality1DragPressureBar: 0.3 });
  assert.ok(result.warnings.some((w) => w.code === 'WORKBOOK_CONVENTION_DRAG'));
});

test('Table 3-1 interpolates between rows, hits the end rows exactly and refuses to extrapolate', () => {
  assert.ok(Math.abs(interpolateDnvTable31DragBar(0.5).dragBar - 0.075) < 1e-15);
  assert.equal(interpolateDnvTable31DragBar(0).dragBar, 0);
  assert.equal(interpolateDnvTable31DragBar(4).dragBar, 2.05);
  assert.equal(interpolateDnvTable31DragBar(4.01).code, 'BLAST_OVERPRESSURE_ABOVE_TABLE');
});

test('overpressure counts only for OD 300 mm or more; the line load is Cd P OD', () => {
  const big = calculateBlastLoad(BASE);
  assert.equal(big.activeBranch, 'OD_GE_300MM');
  assert.ok(Math.abs(big.equivalentPressureKpa - 15) < 1e-12);
  assert.ok(Math.abs(big.lineLoadKnPerM - 15 * 323.9 / 1000) < 1e-12);
  const small = calculateBlastLoad({ ...BASE, pipeOutsideDiameterMm: 168.3 });
  assert.equal(small.activeBranch, 'OD_LT_300MM');
  assert.ok(Math.abs(small.equivalentPressureKpa - 7.5) < 1e-12);
});

test('a pipe size fills the outside diameter with its source', () => {
  const result = resolveCatalogPrefill(ID, { nps: '12', schedule: '40' });
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result.values), ['pipeOutsideDiameterMm']);
  assert.deepEqual(unsourcedPrefillKeys(result), []);
});

test('blast modules stay small, use named exports and match their docs mirrors', () => {
  for (const rel of ['calculate.js', 'index.js', 'table-d101.js']) {
    const src = fs.readFileSync(new URL(`../converters/hazard/blast/${rel}`, import.meta.url), 'utf8');
    assert.equal(fs.readFileSync(new URL(`../docs/converters/hazard/blast/${rel}`, import.meta.url), 'utf8'), src, rel);
    assert.ok(src.split('\n').length < 300, rel);
    assert.equal(/export\s+default/u.test(src), false, rel);
  }
});
