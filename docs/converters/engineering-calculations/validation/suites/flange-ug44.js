// Validation suite: ASME VIII-1 UG-44(b) rated flange with external loads (FLANGE.RATED_LOAD.UG44B).
// Cases come from the Rev.3 flange rating workbook fixture (84 rows) plus two closed-form hand cases.

const WORKBOOK_UNITS = Object.freeze({
  ratedPressure: 'kPa',
  designPressure: 'kPa',
  gasketReactionDiameter: 'm',
  bendingMoment: 'kN*m',
  openingAxialForce: 'kN',
});

function workbookCase(row) {
  return {
    id: `UG44_${row.sheet.replace('#', 'CL')}_R${row.row}`,
    label: `Class ${row.pressureClass} NPS ${row.nps} (sheet ${row.sheet}, row ${row.row})`,
    basis: 'WORKBOOK',
    source: 'ug44-workbook',
    note: row.manualRow ? 'Workbook row with a hand-entered resolved moment.' : '',
    request: {
      inputs: {
        ratedPressure: row.prKPa, designPressure: row.pdKPa, gasketReactionDiameter: row.gM,
        momentFactor: row.fm, bendingMoment: row.meResolvedKNm, openingAxialForce: row.feKN,
      },
      inputUnits: WORKBOOK_UNITS,
    },
    checks: [
      {
        label: 'Verdict (workbook LHS ≤ RHS gives OK)',
        expected: row.workbookWarning === 'OK' ? 'OK' : 'ERROR',
        actual: (result) => (result.outputs.equationSatisfied ? 'OK' : 'ERROR'),
        note: `Workbook LHS ${row.workbookLhsKNm.toFixed(3)} kN·m, RHS ${row.workbookRhsKNm.toFixed(3)} kN·m (π = 3.14)`,
      },
    ],
  };
}

const momentFor = (pressurePa, diameterM) => pressurePa * Math.PI * diameterM ** 3 / 16;

function handPassCase() {
  return {
    id: 'UG44_HAND_PASS',
    label: 'Hand case: 3 MPa bending-equivalent pressure on G 100 mm, passes',
    basis: 'HAND',
    source: 'hand-closed-form',
    request: {
      inputs: {
        ratedPressure: 4000, designPressure: 1000, gasketReactionDiameter: 100, momentFactor: 0.5,
        bendingMoment: momentFor(3e6, 0.1), openingAxialForce: 0,
      },
      inputUnits: { ratedPressure: 'kPa', designPressure: 'kPa', gasketReactionDiameter: 'mm', bendingMoment: 'N*m', openingAxialForce: 'N' },
    },
    checks: [
      { label: 'Bending-equivalent pressure', unit: 'MPa', expected: 3, actual: (result) => result.outputs.bendingEquivalentPressure / 1e6, tolerance: 1e-12 },
      { label: 'Maximum pressure', unit: 'MPa', expected: 3, actual: (result) => result.outputs.maximumPressure / 1e6, tolerance: 1e-12 },
      { label: 'Utilization (4 / 6)', unit: '-', expected: 4 / 6, actual: (result) => result.outputs.utilization, tolerance: 1e-12 },
      { label: 'Equation satisfied', expected: true, actual: (result) => result.outputs.equationSatisfied },
    ],
  };
}

function handFailCase() {
  return {
    id: 'UG44_HAND_FAIL',
    label: 'Hand case: design pressure above rating, fails',
    basis: 'HAND',
    source: 'hand-closed-form',
    request: {
      inputs: {
        ratedPressure: 4e6, designPressure: 5e6, gasketReactionDiameter: 0.1, momentFactor: 0.5,
        bendingMoment: momentFor(2e6, 0.1), openingAxialForce: 0,
      },
    },
    checks: [
      { label: 'Equation satisfied', expected: false, actual: (result) => result.outputs.equationSatisfied },
      { label: 'Utilization above 1', expected: true, actual: (result) => result.outputs.utilization > 1 },
      { label: 'Verdict', expected: 'FAIL', actual: (result) => result.assessment.status },
    ],
  };
}

export const FLANGE_UG44_VALIDATION_SUITE = Object.freeze({
  calculationId: 'FLANGE.RATED_LOAD.UG44B',
  title: 'UG-44(b) rated flange with external loads',
  summary: 'UG-44(b) relationship 16M + 4FG ≤ πG³[(PR − PD) + FM·PR], checked for the OK / ERROR verdict on all 84 rows of the Rev.3 flange rating workbook.',
  fixtures: Object.freeze({ workbook: 'flange-ug44-workbook-rows.json' }),
  sources: Object.freeze([
    { id: 'ug44-workbook', label: 'Flange Rating Vs Nozzle loads -Rev.3.xlsx', detail: 'In this repo under docs/flange. Sheets #150, #300, #600, #900; 84 rows; workbook uses π = 3.14.' },
    { id: 'hand-closed-form', label: 'Closed-form hand cases', detail: 'Moment sized to a known bending-equivalent pressure on G = 100 mm.' },
  ]),
  scope: Object.freeze({
    covered: ['Acceptance verdict for each rated class and size in the workbook', 'Bending and axial equivalent pressure', 'Unit conversion kPa, kN, kN·m'],
    outOfScope: ['LHS and RHS values are checked at kernel level (tests/flange-ug44-workbook-benchmark.test.mjs), not repeated here', 'Governed lookup of rating and gasket diameter (user-entered)', 'Flange stress (Appendix 2) and leakage'],
  }),
  toleranceNote: 'Workbook rows: exact verdict match. Hand cases: 1e-12.',
  buildCases: (fixtures) => [...fixtures.workbook.rows.map(workbookCase), handPassCase(), handFailCase()],
});
