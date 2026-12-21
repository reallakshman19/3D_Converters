// Validation suite: API 617 Annex E compressor nozzle loads (EQUIP.API617.LOAD_CHECK).
// Cases come from the two API 617 workbooks in the fixture plus one closed-form hand case.

const percent = (read) => (result) => read(result) * 100;
const AXES = ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'];

function masterNozzles(master, loadCase) {
  const toMm = (positionM) => positionM.map((value) => value * 1000);
  return [
    { id: 'Suction', nominalDiameterMm: master.suction.nominalDiameterMm, positionMm: toMm(master.suction.positionM), forceN: loadCase.suction.forceN, momentNm: loadCase.suction.momentNm },
    { id: 'Discharge', nominalDiameterMm: master.discharge.nominalDiameterMm, positionMm: toMm(master.discharge.positionM), forceN: loadCase.discharge.forceN, momentNm: loadCase.discharge.momentNm },
  ];
}

function masterCase(master, loadCase) {
  const combined = loadCase.combined;
  // The workbook's combined cell uses 1.6·Mc; Annex E uses 1.64·Mc, so the expected value is rebuilt from the workbook's Fc and Mc.
  const annexE = (combined.FcN + 1.64 * combined.McNm) / (master.allowableMultiplier * 40.4 * master.combinedEquivalentDiameterMm) * 100;
  const components = combined.componentPercentSigned.map((value, index) => ({
    label: `Combined component ${AXES[index]}`,
    unit: '% of limit',
    expected: Math.abs(value),
    actual: percent((result) => result.intermediates.combined.components[index].utilization),
    tolerance: 1e-12,
  }));
  return {
    id: `API617_MASTER_${loadCase.loadCase.split(' ')[0]}`,
    label: `MASTER workbook load case ${loadCase.loadCase}`,
    basis: 'WORKBOOK',
    source: 'api617-master',
    request: { inputs: { modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableMultiplier: master.allowableMultiplier, nozzles: masterNozzles(master, loadCase) } },
    checks: [
      { label: 'Suction individual', unit: '% of limit', expected: loadCase.suction.individualPercent, actual: percent((result) => result.intermediates.individual[0].utilization), tolerance: 1e-12 },
      { label: 'Discharge individual', unit: '% of limit', expected: loadCase.discharge.individualPercent, actual: percent((result) => result.intermediates.individual[1].utilization), tolerance: 1e-12 },
      { label: 'Combined resultant force Fc', unit: 'N', expected: combined.FcN, actual: (result) => result.intermediates.combined.resultantForce, tolerance: 1e-12 },
      { label: 'Combined resultant moment Mc', unit: 'N·m', expected: combined.McNm, actual: (result) => result.intermediates.combined.resultantMoment, tolerance: 1e-12 },
      ...components,
      { label: 'Combined Fc + 1.64 Mc (from workbook Fc, Mc)', unit: '% of limit', expected: annexE, actual: percent((result) => result.outputs.combinedResultantUtilization), tolerance: 1e-12, note: `Workbook cell uses 1.6·Mc: ${combined.workbookResultantPercent_1p6.toFixed(4)} %` },
    ],
  };
}

function metricCase(xls) {
  const tolerance = 0.005;
  return {
    id: 'API617_METRIC_KG',
    label: 'API 617 calculation spread sheet (kg units, NEMA × f = 6)',
    basis: 'WORKBOOK',
    source: 'api617-metric',
    note: 'f = 6 on NEMA equals 6 / 1.85 on API 617; the workbook kg constants differ from 54.1, 16.1 … by up to 0.34 %.',
    request: {
      inputs: {
        modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableMultiplier: xls.nemaMultiplierF / 1.85,
        nozzles: xls.nozzles.map((nozzle) => ({
          id: nozzle.id, nominalDiameterMm: nozzle.nominalDiameterMm,
          positionMm: nozzle.offsetToBalancePointMm.map((value) => -value), forceN: nozzle.forceN, momentNm: nozzle.momentNm,
        })),
      },
    },
    checks: [
      ...xls.nozzles.map((nozzle, index) => ({ label: `${nozzle.id} individual`, unit: '% of limit', expected: nozzle.individualPercent, actual: percent((result) => result.intermediates.individual[index].utilization), tolerance })),
      ...xls.componentPercent.map((value, index) => ({ label: `Combined component ${AXES[index]}`, unit: '% of limit', expected: value, actual: percent((result) => result.intermediates.combined.components[index].utilization), tolerance })),
      { label: 'Combined resultant', unit: '% of limit', expected: xls.combinedPercent, actual: percent((result) => result.outputs.combinedResultantUtilization), tolerance },
    ],
  };
}

function handCase() {
  return {
    id: 'API617_HAND_DN150',
    label: 'Hand case: DN 150 nozzle at the multiplier 1.0 limit',
    basis: 'HAND',
    source: 'hand-closed-form',
    request: {
      inputs: {
        modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableMultiplier: 1,
        nozzles: [{ id: 'A', nominalDiameterMm: 150, positionMm: [0, 0, 0], forceN: [0, 0, 54.1 * 150], momentNm: [0, 0, 0] }],
      },
    },
    checks: [
      { label: 'Individual (FR = 54.1 × 150 N)', unit: '-', expected: 1, actual: (result) => result.outputs.individualUtilization, tolerance: 1e-12 },
      { label: 'Combined resultant (54.1 / 40.4)', unit: '-', expected: 54.1 / 40.4, actual: (result) => result.outputs.combinedResultantUtilization, tolerance: 1e-12 },
      { label: 'Combined component (54.1 / 32.4)', unit: '-', expected: 54.1 / 32.4, actual: (result) => result.outputs.combinedComponentUtilization, tolerance: 1e-12 },
      { label: 'Verdict', expected: 'FAIL', actual: (result) => result.assessment.status },
    ],
  };
}

export const API617_VALIDATION_SUITE = Object.freeze({
  calculationId: 'EQUIP.API617.LOAD_CHECK',
  title: 'API 617 nozzle loads (Annex E, SI)',
  summary: 'Annex E individual, combined resultant and component checks (1.85 × NEMA SM 23 in SI form), compared with both API 617 workbooks.',
  fixtures: Object.freeze({ workbook: 'api617-workbook-cases.json' }),
  sources: Object.freeze([
    { id: 'api617-master', label: 'API-617-Result Check-MASTER.xlsx', detail: 'CRF-4-1, Enhanced stress report. 13 load cases, suction DN 200 and discharge DN 150, multiplier 3.24.' },
    { id: 'api617-metric', label: 'API 617 calculation spread sheet.xls', detail: 'CRF-4-1, Stress tool box/API 617. 4 nozzles in kg units, NEMA multiplier f = 6.' },
    { id: 'hand-closed-form', label: 'Closed-form hand case', detail: 'DN 150 nozzle loaded to exactly 54.1 × D.' },
  ]),
  scope: Object.freeze({
    covered: ['Individual nozzle check', 'Combined Fc + 1.64 Mc', 'Six combined component limits', 'Moment transfer to the combined point'],
    outOfScope: ['Inch (NPS) sizes, refused: Annex E SI form takes DN in mm', 'MASTER workbook combined cell with 1.6·Mc (shown as a note, not compared)', 'Manufacturer-specific allowables'],
  }),
  toleranceNote: 'MASTER workbook and hand case: 1e-12. Metric kg workbook: 0.5 % (its kg constants are rounded).',
  buildCases: (fixtures) => [
    ...fixtures.workbook.master.cases.map((loadCase) => masterCase(fixtures.workbook.master, loadCase)),
    metricCase(fixtures.workbook.metricKgWorkbook),
    handCase(),
  ],
});
