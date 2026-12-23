import test from 'node:test';
import assert from 'node:assert/strict';
import { exactOutsideDiameter } from '../converters/engineering-calculations/catalog/pipe-catalog.js';
import { listPipeSizes, lookupPipeDimensions } from '../converters/engineering-calculations/index.js';
import { PIPE_WALL_MASTER_SIZE_ROWS } from '../converters/pipe-wall-master/default-pipe-wall-master-rows.js';

// Inch ODs as printed in NRC ADAMS ML12090A666 (ASME B36.10 steel pipe dimensions).
const PUBLISHED_IN = { 0.5: 0.84, 0.75: 1.05, 1: 1.315, 1.25: 1.66, 1.5: 1.9, 2: 2.375, 2.5: 2.875, 3: 3.5, 3.5: 4, 4: 4.5, 5: 5.563, 6: 6.625, 8: 8.625, 10: 10.75, 12: 12.75, 14: 14 };

test('R9.9: every pipe-size OD is the published inch value x 25.4 for the sizes in the public table', () => {
  for (const [nps, inches] of Object.entries(PUBLISHED_IN)) {
    assert.equal(exactOutsideDiameter(nps).mm, Number((inches * 25.4).toFixed(3)), `NPS ${nps}`);
  }
});

test('R9.9: the exact OD stays within the master whole-mm rounding for every size', () => {
  for (const size of PIPE_WALL_MASTER_SIZE_ROWS) {
    const od = exactOutsideDiameter(size.nps);
    assert.ok(Math.abs(od.mm - size.outsideDiameterMm) <= 0.5, `NPS ${size.nps}: ${od.mm} vs ${size.outsideDiameterMm}`);
    assert.match(od.source, /x 25\.4|2\.375 in/u);
  }
});

test('R9.9: NPS 2 is corrected only while the master inch column still reads 1.9 (falsifier)', () => {
  const row = PIPE_WALL_MASTER_SIZE_ROWS.find((s) => s.nps === '2');
  assert.equal(row.outsideDiameterInSource, 1.9, 'if the master is fixed, drop OD_INCH_CORRECTIONS');
  assert.match(exactOutsideDiameter('2').source, /ML12090A666/u);
});

test('R9.9: size picks carry the exact OD and its source; bore follows from it', () => {
  const dim = lookupPipeDimensions('6', '40');
  assert.equal(dim.outsideDiameterMm, 168.275);
  assert.ok(Math.abs(dim.insideDiameterMm - (168.275 - 2 * 7.112)) < 1e-9);
  assert.match(dim.source, /OD\(in\) 6\.625 in x 25\.4/u);
  assert.equal(listPipeSizes().find((s) => s.nps === '2').outsideDiameterMm, 60.325);
});
