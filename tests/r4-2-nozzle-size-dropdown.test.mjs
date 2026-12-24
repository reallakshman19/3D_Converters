import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateEngineering, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { API610_NOMINAL_SIZES } from '../converters/engineering-calculations/equipment/api610.js';
import { listPipeSizes } from '../converters/engineering-calculations/catalog/pipe-catalog.js';
import { renderNozzleRowsHtml, updateNozzleCell } from '../tabs/engineering-nozzle-table-editor.js';
import { nozzleSizeChoices, renderNozzleSizeSelect } from '../tabs/engineering-nozzle-size-options.js';

const IDS = ['EQUIP.API610.NOZZLE_LOADS', 'EQUIP.API617.LOAD_CHECK', 'EQUIP.NEMA_SM23.LOAD_CHECK'];
const optionValues = (html) => [...html.matchAll(/<option value="([^"]*)"/gu)].map((m) => m[1]);

test('R4.2: API 610 offers exactly its Table 5 sizes', () => {
  assert.deepEqual(nozzleSizeChoices('EQUIP.API610.NOZZLE_LOADS').values, [...API610_NOMINAL_SIZES]);
});

test('R4.2: NEMA SM 23 offers pipe master NPS, API 617 offers pipe master DN, each with its source', () => {
  const sizes = listPipeSizes();
  const nema = nozzleSizeChoices('EQUIP.NEMA_SM23.LOAD_CHECK');
  const api617 = nozzleSizeChoices('EQUIP.API617.LOAD_CHECK');
  assert.deepEqual(nema.values, sizes.map((s) => Number(s.nps)));
  assert.deepEqual(api617.values, sizes.map((s) => Number(s.dn)));
  for (const c of [nema, api617]) assert.match(c.source, /B36\.10M/u);
});

for (const id of IDS) {
  test(`R4.2: ${id} nozzle table shows a size dropdown, not a typed number`, () => {
    const def = getEngineeringCalculationDefinition(id);
    const sizeKey = id === 'EQUIP.API617.LOAD_CHECK' ? 'nominalDiameterMm' : 'nominalSizeIn';
    const html = renderNozzleRowsHtml(def, [{ id: 'N1', [sizeKey]: id === 'EQUIP.API617.LOAD_CHECK' ? 150 : 4, centerlineAxis: 'Z', positionMm: [0, 0, 0], forceN: [0, 0, 0], momentNm: [0, 0, 0] }]);
    assert.match(html, new RegExp(`<select[^>]+data-nozzle-cell="${sizeKey}"`, 'u'));
    assert.doesNotMatch(html, new RegExp(`<input[^>]+data-nozzle-cell="${sizeKey}"`, 'u'));
    assert.match(html, /<option value="(4|150)" selected>/u);
  });
}

test('R4.2: an off-list or blank size stays selectable and is not changed', () => {
  const offList = renderNozzleSizeSelect('EQUIP.API610.NOZZLE_LOADS', 0, 'nominalSizeIn', 5);
  assert.match(offList, /<option value="5" selected>5 \(typed, not on the list\)<\/option>/u);
  const blank = renderNozzleSizeSelect('EQUIP.API610.NOZZLE_LOADS', 0, 'nominalSizeIn', '');
  assert.equal(optionValues(blank)[0], '');
  assert.match(blank, /<option value="" selected>Pick NPS<\/option>/u);
});

test('R4.2: picking a size updates the row and the calc runs with it', () => {
  const rows = updateNozzleCell(JSON.stringify([{ id: 'N1', nominalSizeIn: 4, centerlineAxis: 'Z', forceN: [100, 0, 0], momentNm: [0, 0, 0] }]), 0, 'nominalSizeIn', '6');
  assert.equal(rows[0].nominalSizeIn, 6);
  const result = calculateEngineering({
    calculationId: 'EQUIP.API610.NOZZLE_LOADS',
    inputs: { nozzles: rows, modelVerticalAxis: 'Y', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1 },
    options: { qualificationMode: 'screening' },
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
});
