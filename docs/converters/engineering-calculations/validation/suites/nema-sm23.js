// Validation suite: NEMA SM 23 steam turbine nozzle loads (EQUIP.NEMA_SM23.LOAD_CHECK).
// Cases come from the 4.1 NEMA SM23 workbook fixture plus two closed-form hand cases.

import { LBF_N } from './units.js';

const WORKBOOK_TOLERANCE = 1e-5; // workbook converts with 0.224808 lbf/N and 0.737562 lbf·ft/N·m

const percent = (read) => (result) => read(result) * 100;

function workbookCase(workbook, loadCase) {
  const nozzleChecks = loadCase.nozzles.map((nozzle, index) => ({
    label: `Nozzle ${nozzle.node} (NPS ${nozzle.nps}) individual 3F + M`,
    unit: '% of limit',
    expected: nozzle.individualPercent,
    actual: percent((result) => result.intermediates.individual[index].utilization),
    tolerance: WORKBOOK_TOLERANCE,
  }));
  return {
    id: `NEMA_LC_${loadCase.loadCase}`,
    label: `Workbook load case ${loadCase.loadCase}`,
    basis: 'WORKBOOK',
    source: 'nema-workbook',
    request: {
      inputs: {
        modelVerticalAxis: workbook.modelVerticalAxis,
        equipmentCenterlineAxis: workbook.equipmentCenterlineAxis,
        allowableIncreaseFactor: workbook.allowableIncreaseFactor,
        nozzles: loadCase.nozzles.map((nozzle) => ({
          id: String(nozzle.node), nominalSizeIn: nozzle.nps, positionMm: nozzle.positionMm, forceN: nozzle.forceN, momentNm: nozzle.momentNm,
        })),
      },
    },
    checks: [
      ...nozzleChecks,
      { label: 'Combined components (worst)', unit: '% of limit', expected: loadCase.combinedComponentPercent, actual: percent((result) => result.outputs.combinedComponentUtilization), tolerance: WORKBOOK_TOLERANCE },
      { label: 'Combined 2Fc + Mc', unit: '% of limit', expected: loadCase.combined2FcMcPercent, actual: percent((result) => result.outputs.combinedResultantUtilization), tolerance: WORKBOOK_TOLERANCE },
      { label: 'Combined equivalent diameter Dc', unit: 'in', expected: workbook.combinedEquivalentDiameterIn, actual: (result) => result.outputs.combinedEquivalentDiameterIn, tolerance: 1e-12 },
    ],
  };
}

function handSingleNozzle() {
  return {
    id: 'NEMA_HAND_NPS6',
    label: 'Hand case: one NPS 6 nozzle, 500 lbf vertical',
    basis: 'HAND',
    source: 'hand-closed-form',
    request: {
      inputs: {
        modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableIncreaseFactor: 1,
        nozzles: [{ id: 'A', nominalSizeIn: 6, positionMm: [0, 0, 0], forceN: [0, 500 * LBF_N, 0], momentNm: [0, 0, 0] }],
      },
    },
    checks: [
      { label: 'Individual 3F + M (1500 / 3000)', unit: '-', expected: 0.5, actual: (result) => result.outputs.individualUtilization, tolerance: 1e-12 },
      { label: 'Combined 2Fc + Mc (1000 / 1500)', unit: '-', expected: 1000 / 1500, actual: (result) => result.outputs.combinedResultantUtilization, tolerance: 1e-12 },
      { label: 'Combined component Fy (500 / 750)', unit: '-', expected: 500 / 750, actual: (result) => result.outputs.combinedComponentUtilization, tolerance: 1e-12 },
      { label: 'Dc', unit: 'in', expected: 6, actual: (result) => result.outputs.combinedEquivalentDiameterIn, tolerance: 1e-12 },
    ],
  };
}

function handMomentTransfer() {
  return {
    id: 'NEMA_HAND_R_X_F',
    label: 'Hand case: 1 kN at 1 m adds r × F to the combined moment',
    basis: 'HAND',
    source: 'hand-closed-form',
    request: {
      inputs: {
        modelVerticalAxis: 'Y', equipmentCenterlineAxis: '+X', allowableIncreaseFactor: 1,
        nozzles: [
          { id: 'Exhaust', nominalSizeIn: 12, positionMm: [0, 0, 0], forceN: [0, 0, 0], momentNm: [0, 0, 0] },
          { id: 'Inlet', nominalSizeIn: 8, positionMm: [1000, 0, 0], forceN: [0, 1000, 0], momentNm: [0, 0, 0] },
        ],
      },
    },
    checks: [
      { label: 'Combined Mz', unit: 'N·m', expected: 1000, actual: (result) => result.intermediates.combined.combinedMomentNm[2], tolerance: 1e-12 },
      { label: 'Dc = (18 + √208) / 3', unit: 'in', expected: (18 + Math.sqrt(208)) / 3, actual: (result) => result.intermediates.combined.combinedEquivalentDiameter, tolerance: 1e-12 },
      { label: 'De of 12 in nozzle = (16 + 12) / 3', unit: 'in', expected: 28 / 3, actual: (result) => result.intermediates.individual[0].equivalentDiameter, tolerance: 1e-12 },
    ],
  };
}

export const NEMA_SM23_VALIDATION_SUITE = Object.freeze({
  calculationId: 'EQUIP.NEMA_SM23.LOAD_CHECK',
  title: 'NEMA SM 23 nozzle loads',
  summary: 'Individual 3F + M and combined 2Fc + Mc and component checks, run through the registry and compared with the cached values of the 4.1 NEMA SM23 workbook.',
  fixtures: Object.freeze({ workbook: 'nema-sm23-workbook-cases.json' }),
  sources: Object.freeze([
    { id: 'nema-workbook', label: '4.1 NEMA SM23_B-unp.xlsx (Rev B), sheet NEMA SM-23', detail: 'CRF-4-1, Enhanced stress report/extended calc. 20 load cases, 4 nozzles, allowable increase factor 21.5 from the sample project.' },
    { id: 'hand-closed-form', label: 'Closed-form hand cases', detail: 'NPS 6 single nozzle; r × F moment transfer and Dc rule.' },
  ]),
  scope: Object.freeze({
    covered: ['Individual nozzle check', 'Combined resultant 2Fc + Mc', 'Six combined component limits', 'Moment transfer Σ(M + r × F)', 'Y-up and Z-up model axes'],
    outOfScope: ['Manufacturer-specific allowables', 'NEMA-IN.xlsx (states no De, not used)', 'Vertical equipment centerline (refused)'],
  }),
  toleranceNote: 'Workbook: 1e-5 relative (the workbook rounds its lbf and lbf·ft factors). Hand cases: 1e-12.',
  buildCases: (fixtures) => [
    ...fixtures.workbook.cases.map((loadCase) => workbookCase(fixtures.workbook, loadCase)),
    handSingleNozzle(),
    handMomentTransfer(),
  ],
});
