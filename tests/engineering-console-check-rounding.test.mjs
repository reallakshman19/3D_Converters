import test from 'node:test';
import assert from 'node:assert/strict';
import { renderChecks } from '../tabs/engineering-calculation-console-sections.js';
import { renderNozzleRowsHtml, updateNozzleCell } from '../tabs/engineering-nozzle-table-editor.js';

test('checks tab shows actual, allowable and utilization to six figures with the full value on hover', () => {
  const html = renderChecks({ checks: [{ label: 'FX', actual: 4003.42163273, allowable: 2489.1, utilization: 1.6083333333333334, status: 'FAIL' }] });
  assert.match(html, /<td title="4003\.42163273">4003\.42<\/td>/);
  assert.match(html, /<td>2489\.1<\/td>/);
  assert.match(html, /<td title="1\.6083333333333334">1\.60833<\/td>/);
});

test('nozzle table shows load cells to six figures and keeps the stored value until that cell is edited', () => {
  const definition = { id: 'EQUIP.API610.NOZZLE_LOADS' };
  const rows = [{ id: 'Top', nominalSizeIn: 6, centerlineAxis: 'Z', forceN: [4003.42163273, 0, 0], momentNm: [0, 0, 0] }];
  const html = renderNozzleRowsHtml(definition, rows);
  assert.match(html, /data-nozzle-cell="forceN\.0" value="4003\.42" title="4003\.42163273"/);
  assert.equal(rows[0].forceN[0], 4003.42163273);
  const edited = updateNozzleCell(rows, 0, 'forceN.1', '10');
  const row = (Array.isArray(edited) ? edited : JSON.parse(edited))[0];
  assert.equal(row.forceN[0], 4003.42163273);
  assert.equal(row.forceN[1], 10);
});
