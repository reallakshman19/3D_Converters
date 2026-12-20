// Validation suite: GRE flange equivalent pressure (FLANGE.GRE.CHECK).
// Cases come from the recovered GRE workbook rows fixture plus one closed-form hand case.

const WORKBOOK_FACTORS = Object.freeze({
  qualifiedPressureMultiplier: 2,
  basePartFactor: 0.56,
  designCategoryMultiplier: 1.24,
  sustainedCategoryMultiplier: 1,
  hydrotestCategoryMultiplier: 1.33,
});

const WORKBOOK_UNITS = Object.freeze({
  flangeRating: 'barg',
  designPressure: 'barg',
  hydrotestPressure: 'barg',
  meanGasketDiameter: 'mm',
});

function workbookInputs(row) {
  return {
    ...WORKBOOK_FACTORS,
    flangeRating: row.qualifiedPressureBar / WORKBOOK_FACTORS.qualifiedPressureMultiplier,
    meanGasketDiameter: row.meanGasketDiameterMm,
    designPressure: row.systemDesignPressureBar,
    hydrotestPressure: row.systemTestPressureBar,
    designAxialForce: row.design.axialForceN,
    designBendingMoment: row.design.bendingMomentNm,
    sustainedAxialForce: row.sustained.axialForceN,
    sustainedBendingMoment: row.sustained.bendingMomentNm,
    hydrotestAxialForce: row.hydro.axialForceN,
    hydrotestBendingMoment: row.hydro.bendingMomentNm,
  };
}

const bar = (key) => (result) => result.outputs[key] / 1e5;

function workbookCase(row) {
  return {
    id: `GRE_ROW_${row.row}`,
    label: `Workbook row ${row.row} (node ${row.node})`,
    basis: 'WORKBOOK',
    source: 'gre-workbook',
    request: { inputs: workbookInputs(row), inputUnits: WORKBOOK_UNITS },
    checks: [
      { label: 'Design equivalent pressure', unit: 'bar', expected: row.design.equivalentPressureBar, actual: bar('designEquivalentPressure'), tolerance: 1e-12 },
      { label: 'Sustained equivalent pressure', unit: 'bar', expected: row.sustained.equivalentPressureBar, actual: bar('sustainedEquivalentPressure'), tolerance: 1e-12 },
      { label: 'Hydrotest equivalent pressure', unit: 'bar', expected: row.hydro.equivalentPressureBar, actual: bar('hydrotestEquivalentPressure'), tolerance: 1e-12 },
      { label: 'Qualified pressure', unit: 'bar', expected: row.qualifiedPressureBar, actual: bar('qualifiedPressure'), tolerance: 1e-12 },
      { label: 'All three cases pass (workbook OK)', expected: true, actual: (result) => result.outputs.allCasesPass },
    ],
  };
}

// G = 0.5 m, loads sized to give exactly 1.0 bar bending and 0.5 bar axial equivalent pressure.
function handCase() {
  const g = 0.5;
  const moment = 1e5 * Math.PI * g ** 3 / 16;
  const force = 0.5e5 * Math.PI * g ** 2 / 4;
  return {
    id: 'GRE_HAND_G500',
    label: 'Hand case: G 0.5 m, 1.0 bar bending + 0.5 bar axial',
    basis: 'HAND',
    source: 'hand-closed-form',
    request: {
      inputs: {
        flangeRating: 1.6e6, qualifiedPressureMultiplier: 2, basePartFactor: 0.5,
        designCategoryMultiplier: 1, sustainedCategoryMultiplier: 1, hydrotestCategoryMultiplier: 1,
        meanGasketDiameter: g, designPressure: 1e6, hydrotestPressure: 1.5e6,
        designAxialForce: -force, designBendingMoment: moment,
        sustainedAxialForce: force, sustainedBendingMoment: moment,
        hydrotestAxialForce: force, hydrotestBendingMoment: moment,
      },
    },
    checks: [
      { label: 'Design equivalent pressure', unit: 'bar', expected: 11.5, actual: bar('designEquivalentPressure'), tolerance: 1e-12 },
      { label: 'Hydrotest equivalent pressure', unit: 'bar', expected: 16.5, actual: bar('hydrotestEquivalentPressure'), tolerance: 1e-12 },
      { label: 'Design allowable pressure', unit: 'bar', expected: 16, actual: bar('designAllowablePressure'), tolerance: 1e-12 },
      { label: 'Governing utilization', unit: '-', expected: 1.65 / 1.6, actual: (result) => result.outputs.governingUtilization, tolerance: 1e-12 },
      { label: 'Governing case', expected: 'HYDROTEST', actual: (result) => result.outputs.governingCase },
      { label: 'Overall verdict (hydrotest fails)', expected: 'FAIL', actual: (result) => result.assessment.status },
    ],
  };
}

export const FLANGE_GRE_VALIDATION_SUITE = Object.freeze({
  calculationId: 'FLANGE.GRE.CHECK',
  title: 'GRE flange equivalent pressure',
  summary: 'Equivalent pressure P + 16M/(πG³) + 4|F|/(πG²) for design, sustained and hydrotest, checked against the recovered GRE workbook rows and a closed-form case.',
  fixtures: Object.freeze({ rows: 'flange-gre-equivalent-pressure-workbook-rows.json' }),
  sources: Object.freeze([
    { id: 'gre-workbook', label: 'Recovered FLANGE LEAKAGE CHECK GRE workbook', detail: '10 filled rows (design, sustained, hydrotest), workbook factors f2 0.56 and 1.24 / 1.0 / 1.33 entered as inputs.' },
    { id: 'hand-closed-form', label: 'Closed-form hand case', detail: 'Loads chosen so bending gives exactly 1.0 bar and axial 0.5 bar on G = 0.5 m.' },
  ]),
  scope: Object.freeze({
    covered: ['Equivalent pressure for three load categories', 'Allowable = part factor × qualified pressure', 'Governing case and utilization'],
    outOfScope: ['Memo KRO/604201v0 (sets the qualified-pressure multiplier and part factors) is not in the package, so factors are user-entered and the calc stays benchmark-only', 'Flange stress or leakage beyond the equivalent-pressure check'],
  }),
  toleranceNote: 'Workbook rows and hand case: 1e-12 relative.',
  buildCases: (fixtures) => [...fixtures.rows.map(workbookCase), handCase()],
});
