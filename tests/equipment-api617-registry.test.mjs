import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  EQUIP_API617_ENGINEERING_CALCULATION_ID,
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listEngineeringCalculations,
} from '../converters/engineering-calculations/index.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/api617-workbook-cases.json', import.meta.url), 'utf8'));
const ID = EQUIP_API617_ENGINEERING_CALCULATION_ID;

function close(actual, expected, tolerance = 1e-12) {
  assert(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
}

function run(inputs) {
  return calculateEngineering({ calculationId: ID, inputs });
}

test('API 617 is registered as an available, non-authorizing benchmark-only EQUIP calculation', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition?.family, 'EQUIP');
  assert.equal(definition?.authority?.calculationState, 'BENCHMARK_ONLY');
  assert.equal(definition?.authority?.codeCompliance, false);
  assert.ok(listEngineeringCalculations({ availableOnly: true }).some((item) => item.id === ID));
  assert.equal(definition.inputs.find((field) => field.key === 'allowableMultiplier')?.engineeringDefault, undefined);
});

const master = fixture.master;

function masterNozzles(loadCase) {
  const toMm = (positionM) => positionM.map((value) => value * 1000);
  return [
    { id: 'Suction', nominalDiameterMm: master.suction.nominalDiameterMm, positionMm: toMm(master.suction.positionM), forceN: loadCase.suction.forceN, momentNm: loadCase.suction.momentNm },
    { id: 'Discharge', nominalDiameterMm: master.discharge.nominalDiameterMm, positionMm: toMm(master.discharge.positionM), forceN: loadCase.discharge.forceN, momentNm: loadCase.discharge.momentNm },
  ];
}

for (const loadCase of master.cases) {
  test(`central engine reproduces API-617 Result Check MASTER load case ${loadCase.loadCase}`, () => {
    const result = run({
      modelVerticalAxis: 'Y',
      equipmentCenterlineAxis: '+X',
      allowableMultiplier: master.allowableMultiplier,
      nozzles: masterNozzles(loadCase),
    });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    const { individual, combined } = result.intermediates;
    close(individual[0].utilization * 100, loadCase.suction.individualPercent);
    close(individual[1].utilization * 100, loadCase.discharge.individualPercent);
    close(combined.resultantForce, loadCase.combined.FcN);
    close(combined.resultantMoment, loadCase.combined.McNm);
    combined.components.forEach((component, index) => {
      close(component.utilization * 100, Math.abs(loadCase.combined.componentPercentSigned[index]));
    });
    close(combined.combinedEquivalentDiameter, master.combinedEquivalentDiameterMm);
    // The workbook's combined cell uses 1.6·Mc; API 617 Annex E uses 1.64·Mc. Check against the workbook's own Fc and Mc with 1.64.
    const annexE = (loadCase.combined.FcN + 1.64 * loadCase.combined.McNm)
      / (master.allowableMultiplier * 40.4 * master.combinedEquivalentDiameterMm) * 100;
    close(result.outputs.combinedResultantUtilization * 100, annexE);
    assert.ok(result.outputs.combinedResultantUtilization * 100 >= loadCase.combined.workbookResultantPercent_1p6);
  });
}

test('second workbook (metric kg, NEMA x f = 6) agrees within the rounding of its constants', () => {
  const xls = fixture.metricKgWorkbook;
  const result = run({
    modelVerticalAxis: 'Y',
    equipmentCenterlineAxis: '+X',
    // f = 6 on NEMA equals 6 / 1.85 on API 617; the workbook's kg constants differ from 54.1, 16.1 ... by up to 0.34 %.
    allowableMultiplier: xls.nemaMultiplierF / 1.85,
    nozzles: xls.nozzles.map((nozzle) => ({
      id: nozzle.id,
      nominalDiameterMm: nozzle.nominalDiameterMm,
      positionMm: nozzle.offsetToBalancePointMm.map((value) => -value),
      forceN: nozzle.forceN,
      momentNm: nozzle.momentNm,
    })),
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const tolerance = 0.005;
  result.intermediates.individual.forEach((item, index) => close(item.utilization * 100, xls.nozzles[index].individualPercent, tolerance));
  result.intermediates.combined.components.forEach((item, index) => close(item.utilization * 100, xls.componentPercent[index], tolerance));
  close(result.outputs.combinedResultantUtilization * 100, xls.combinedPercent, tolerance);
  close(result.outputs.combinedEquivalentDiameterMm, (460 + Math.sqrt(300 ** 2 + 200 ** 2 + 200 ** 2 + 150 ** 2)) / 3);
});

test('hand case: DN 150 nozzle at the multiplier 1.0 limit', () => {
  // FR = 54.1 x 150 N exactly with no moment gives 100 % individual utilization.
  const result = run({
    modelVerticalAxis: 'Y',
    equipmentCenterlineAxis: '+X',
    allowableMultiplier: 1,
    nozzles: [{ id: 'A', nominalDiameterMm: 150, positionMm: [0, 0, 0], forceN: [0, 0, 54.1 * 150], momentNm: [0, 0, 0] }],
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  close(result.outputs.individualUtilization, 1);
  close(result.outputs.combinedResultantUtilization, (54.1 * 150) / (40.4 * 150));
  close(result.outputs.combinedComponentUtilization, (54.1 * 150) / (32.4 * 150));
  assert.equal(result.outputs.allChecksPass, false);
  assert.equal(result.assessment.status, 'FAIL');
});

test('API 617 limits stay within 1 % of 1.85 x NEMA SM 23 for an 8 in / DN 200 nozzle', () => {
  const nema = calculateEngineering({
    calculationId: 'EQUIP.NEMA_SM23.LOAD_CHECK',
    inputs: {
      modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableIncreaseFactor: 1.85,
      nozzles: [{ id: 'A', nominalSizeIn: 8, positionMm: [0, 0, 0], forceN: [0, 0, 5000], momentNm: [0, 0, 0] }],
    },
  });
  const api = run({
    modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableMultiplier: 1,
    nozzles: [{ id: 'A', nominalDiameterMm: 200, positionMm: [0, 0, 0], forceN: [0, 0, 5000], momentNm: [0, 0, 0] }],
  });
  // DN 200 is 7.87 in, so the SI form allows 1.6 % less on diameter; constants differ by under 0.4 %.
  const ratio = api.outputs.individualUtilization / nema.outputs.individualUtilization;
  assert.ok(ratio > 1 && ratio < 1.02, `ratio ${ratio}`);
});

test('missing multiplier and inch sizes fail closed', () => {
  const missing = run({
    modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X',
    nozzles: [{ id: 'A', nominalDiameterMm: 150, positionMm: [0, 0, 0], forceN: [0, 1, 0], momentNm: [0, 0, 0] }],
  });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((error) => error.code === 'INPUT_REQUIRED' && error.field === 'allowableMultiplier'));
  const inches = run({
    modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableMultiplier: 1,
    nozzles: [{ id: 'A', nominalSizeIn: 6, positionMm: [0, 0, 0], forceN: [0, 1, 0], momentNm: [0, 0, 0] }],
  });
  assert.equal(inches.ok, false);
  assert.ok(inches.errors.some((error) => error.code === 'INPUT_INVALID'));
});

test('docs mirror holds the same API 617 adapter, shared builder and registry wiring', () => {
  for (const path of [
    'converters/engineering-calculations/equipment/nema-sm23.js',
    'converters/engineering-calculations/adapters/equipment-nozzle-loads.js',
    'converters/engineering-calculations/adapters/equipment-api617.js',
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
