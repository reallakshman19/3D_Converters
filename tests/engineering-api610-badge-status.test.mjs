import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nozzleStatusKind, renderEquipmentNozzleSvg } from '../tabs/engineering-schematics/equipment-schematic.js';

const nozzles = [{ id: 'Top', nps: 6, axis: 'Z', forceN: [4003.4, 889.644, 1779.29], momentNm: [1355.82, 677.909, 1084.65] }];
const values = { modelVerticalAxis: 'Z', pumpArrangement: 'HORIZONTAL', shaftAxis: 'X', allowableMultiplier: 1, nozzles };

test('a failing API 610 case gets an amber badge, a passing one green', () => {
  assert.equal(nozzleStatusKind({ allChecksPass: false, governingUtilization: 1.60779 }), 'warn');
  assert.equal(nozzleStatusKind({ allChecksPass: true, governingUtilization: 0.9 }), 'ok');
  assert.equal(nozzleStatusKind({ governingUtilization: 1.2 }), 'warn');
  assert.equal(nozzleStatusKind({ combinedResultantUtilization: 1.34 }), 'warn');
  assert.equal(nozzleStatusKind({ combinedPercent: 66.7 }), 'ok');
  assert.equal(nozzleStatusKind({}), 'ok');
});

test('the pictorial badge uses the warn class on the FX 900 lbf case', () => {
  const fail = renderEquipmentNozzleSvg('EQUIP.API610.NOZZLE_LOADS', values, { outputs: { allChecksPass: false, governingUtilization: 1.60779 } });
  assert.match(fail, /engineering-schematic-badge warn">Max Util 160\.8%/);
  const pass = renderEquipmentNozzleSvg('EQUIP.API610.NOZZLE_LOADS', values, { outputs: { allChecksPass: true, governingUtilization: 0.6 } });
  assert.match(pass, /engineering-schematic-badge ok">Max Util 60\.0%/);
});

test('the sticky preview stays put where a full-width nozzle table follows it', () => {
  const css = readFileSync(new URL('../tabs/engineering-calculations.css', import.meta.url), 'utf8');
  assert.match(css, /\.engineering-datasheet-grid:has\(\.engineering-datasheet-nozzle-row\) \.engineering-datasheet-visual\{position:static\}/);
});
