import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  EQUIP_NEMA_SM23_ENGINEERING_CALCULATION_ID,
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listEngineeringCalculations,
} from '../converters/engineering-calculations/index.js';

const workbook = JSON.parse(readFileSync(new URL('./fixtures/nema-sm23-workbook-cases.json', import.meta.url), 'utf8'));
const LBF_N = 4.4482216152605;
const ID = EQUIP_NEMA_SM23_ENGINEERING_CALCULATION_ID;

// The workbook converts with 0.224808 lbf/N and 0.737562 lbf·ft/N·m; the kernel uses exact factors.
const WORKBOOK_TOLERANCE = 1e-5;

function close(actual, expected, tolerance = 1e-12) {
  assert(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
}

function run(inputs) {
  return calculateEngineering({ calculationId: ID, inputs });
}

test('NEMA SM23 is registered as an available, non-authorizing benchmark-only EQUIP calculation', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition?.family, 'EQUIP');
  assert.equal(definition?.authority?.calculationState, 'BENCHMARK_ONLY');
  assert.equal(definition?.authority?.codeCompliance, false);
  assert.ok(listEngineeringCalculations({ availableOnly: true }).some((item) => item.id === ID));
  assert.equal(definition.inputs.find((field) => field.key === 'allowableIncreaseFactor')?.engineeringDefault, undefined);
});

for (const loadCase of workbook.cases) {
  test(`central engine reproduces NEMA SM23 workbook load case ${loadCase.loadCase}`, () => {
    const result = run({
      modelVerticalAxis: workbook.modelVerticalAxis,
      equipmentCenterlineAxis: workbook.equipmentCenterlineAxis,
      allowableIncreaseFactor: workbook.allowableIncreaseFactor,
      nozzles: loadCase.nozzles.map((nozzle) => ({
        id: String(nozzle.node),
        nominalSizeIn: nozzle.nps,
        positionMm: nozzle.positionMm,
        forceN: nozzle.forceN,
        momentNm: nozzle.momentNm,
      })),
    });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    const individual = result.intermediates.individual;
    loadCase.nozzles.forEach((nozzle, index) => {
      close(individual[index].utilization * 100, nozzle.individualPercent, WORKBOOK_TOLERANCE);
    });
    close(result.outputs.combinedComponentUtilization * 100, loadCase.combinedComponentPercent, WORKBOOK_TOLERANCE);
    close(result.outputs.combinedResultantUtilization * 100, loadCase.combined2FcMcPercent, WORKBOOK_TOLERANCE);
    close(result.outputs.combinedEquivalentDiameterIn, workbook.combinedEquivalentDiameterIn, 1e-12);
    assert.equal(result.outputs.allChecksPass, true);
    assert.equal(result.qualification.designAuthority, false);
  });
}

// Independent hand cases in NEMA axes (Y vertical, centerline +X leaves vectors unchanged).
function handNozzle(id, nominalSizeIn, positionMm, forceN, momentNm = [0, 0, 0]) {
  return { id, nominalSizeIn, positionMm, forceN, momentNm };
}

test('hand case: single NPS 6 nozzle with 500 lbf vertical force', () => {
  const result = run({
    modelVerticalAxis: 'Y',
    equipmentCenterlineAxis: '+X',
    allowableIncreaseFactor: 1,
    nozzles: [handNozzle('A', 6, [0, 0, 0], [0, 500 * LBF_N, 0])],
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  close(result.outputs.individualUtilization, 1500 / 3000);
  close(result.outputs.combinedResultantUtilization, 1000 / 1500);
  close(result.outputs.combinedComponentUtilization, 500 / 750);
  close(result.outputs.combinedEquivalentDiameterIn, 6);
  assert.equal(result.outputs.allChecksPass, true);
});

test('hand case: force at 1 m from the resolution point adds r x F to the combined moment', () => {
  const result = run({
    modelVerticalAxis: 'Y',
    equipmentCenterlineAxis: '+X',
    allowableIncreaseFactor: 1,
    nozzles: [
      handNozzle('Exhaust', 12, [0, 0, 0], [0, 0, 0]),
      handNozzle('Inlet', 8, [1000, 0, 0], [0, 1000, 0]),
    ],
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const combined = result.intermediates.combined;
  close(combined.combinedMomentNm[2], 1000);
  close(combined.areaEquivalentDiameterIn, Math.sqrt(12 ** 2 + 8 ** 2));
  close(combined.combinedEquivalentDiameterIn, (18 + Math.sqrt(208)) / 3);
  close(result.intermediates.individual[1].equivalentDiameterIn, 8);
  close(result.intermediates.individual[0].equivalentDiameterIn, (16 + 12) / 3);
});

test('rotating the model leaves the result unchanged when the centerline is rotated with it', () => {
  const nemaAxes = run({
    modelVerticalAxis: 'Y',
    equipmentCenterlineAxis: '+X',
    allowableIncreaseFactor: 1,
    nozzles: [handNozzle('A', 10, [0, 0, 0], [100, 200, 300], [10, 20, 30]), handNozzle('B', 6, [300, 0, -400], [50, -60, 70], [5, 6, 7])],
  });
  // Same physical case with the shaft along model +Z: NEMA (x, y, z) = model (z, y, -x), so model = (-z, y, x).
  const toModel = ([x, y, z]) => [-z, y, x];
  const zModel = run({
    modelVerticalAxis: 'Y',
    equipmentCenterlineAxis: '+Z',
    allowableIncreaseFactor: 1,
    nozzles: [
      handNozzle('A', 10, toModel([0, 0, 0]), toModel([100, 200, 300]), toModel([10, 20, 30])),
      handNozzle('B', 6, toModel([300, 0, -400]), toModel([50, -60, 70]), toModel([5, 6, 7])),
    ],
  });
  assert.equal(zModel.ok, true, JSON.stringify(zModel.errors));
  for (const key of ['individualUtilization', 'combinedResultantUtilization', 'combinedComponentUtilization']) {
    close(zModel.outputs[key], nemaAxes.outputs[key]);
  }
});

test('a vertical centerline and a missing factor fail closed', () => {
  const nozzles = [handNozzle('A', 6, [0, 0, 0], [0, 1, 0])];
  const vertical = run({ modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+Y', allowableIncreaseFactor: 1, nozzles });
  assert.equal(vertical.ok, false);
  assert.ok(vertical.errors.some((error) => error.code === 'INPUT_INVALID'));
  const missing = run({ modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', nozzles });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((error) => error.code === 'INPUT_REQUIRED' && error.field === 'allowableIncreaseFactor'));
});

test('docs mirror holds the same NEMA SM23 kernel, adapter and registry wiring', () => {
  for (const path of [
    'converters/engineering-calculations/equipment/nema-sm23.js',
    'converters/engineering-calculations/equipment/nema-axes.js',
    'converters/engineering-calculations/adapters/equipment-nema-sm23.js',
    'converters/engineering-calculations/default-registry.js',
    'converters/engineering-calculations/pending-definitions.js',
    'converters/engineering-calculations/index.js',
    'tabs/engineering-calculation-console-json-guidance.js',
  ]) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    const mirror = readFileSync(new URL(`../docs/${path}`, import.meta.url), 'utf8');
    assert.equal(mirror, source, `docs/${path} differs from ${path}`);
  }
});
