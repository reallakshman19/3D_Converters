// Validation suite: blast loads on piping (HAZARD.BLAST.SCREENING).
// Reference workbook: FPF1-HC-009 Rev C (peak, average and criticality 2 sheets), as transcribed into PR 494 and
// re-derived by hand on 22 Dec 2026. Hand: DNV-RP-D101 Table 3-1 interpolation, the small-pipe branch, refusals.

const out = (key) => (result) => result.outputs[key];
const mid = (key) => (result) => result.intermediates[key];
const SCREENING = Object.freeze({ qualificationMode: 'screening' });
const EXACT = 1e-9;

const LABELS = Object.freeze({
  dragBar: ['Drag pressure used', 'bar', out('dragPressureBar')],
  equivalentPressureKpa: ['Equivalent pressure P = drag x FDLF', 'kPa', out('equivalentPressureKpa')],
  windShapeFactorCw: ['Wind shape factor Cw = Cd P / 10', '', out('windShapeFactorCw')],
  pequivGe300Kpa: ['P, OD 300 mm or more = (overpressure + drag) x FDLF', 'kPa', mid('pequivGe300Kpa')],
  pequivLt300Kpa: ['P, OD under 300 mm = drag x FDLF', 'kPa', mid('pequivLt300Kpa')],
  cwGe300: ['Cw, OD 300 mm or more', '', mid('cwGe300')],
  cwLt300: ['Cw, OD under 300 mm', '', mid('cwLt300')],
});

function workbookCase(item) {
  return {
    id: item.id, label: item.label, basis: 'ORACLE', source: 'fpf1-hc009', note: `Sheet "${item.sheet}", columns ${item.columns}.`,
    request: { inputs: item.inputs, inputUnits: item.inputUnits, options: SCREENING },
    checks: Object.entries(item.expected).map(([key, expected]) => {
      const [label, unit, actual] = LABELS[key];
      return { label, unit, expected, actual, tolerance: EXACT };
    }),
  };
}

const FACTORS = Object.freeze({ fdlf: 1.25, dragCoefficient: 1.0, referenceWindPressureKpa: 10 });
const refusal = (id, label, inputs, code) => ({ id, label, basis: 'REFUSAL', source: 'hand-closed-form', request: { inputs, options: SCREENING }, expectFailure: { code } });

function handCases() {
  // 0.5 bar lies between the 0.4 (0.05) and 0.6 (0.10) rows: drag 0.075 bar, P = 0.075 x 1.25 x 100, w = Cd P OD.
  const p = 0.075 * 1.25 * 100;
  const table = { regime: 'DRAG_ONLY', dragBasis: 'DNV_RP_D101_TABLE_3_1', overpressureBar: 0.5, pipeOutsideDiameterMm: 219.1, ...FACTORS };
  const small = { regime: 'OVERPRESSURE_AND_DRAG', dragBasis: 'ENTERED', dragPressureBar: 0.04, overpressureBar: 0.16, pipeOutsideDiameterMm: 168.3, ...FACTORS };
  const noFdlf = { ...table };
  delete noFdlf.fdlf;
  return [
    {
      id: 'HAND_TABLE_3_1_AT_0_5_BAR', label: 'Hand case: Table 3-1 at 0.5 bar, 8" pipe', basis: 'HAND', source: 'hand-closed-form',
      request: { inputs: table, options: SCREENING },
      checks: [
        { label: 'Drag = 0.05 + (0.5 - 0.4) / 0.2 x (0.10 - 0.05)', unit: 'bar', expected: 0.075, actual: out('dragPressureBar'), tolerance: 1e-12 },
        { label: 'P = drag x FDLF', unit: 'kPa', expected: p, actual: out('equivalentPressureKpa'), tolerance: 1e-12 },
        { label: 'Line load w = Cd P OD', unit: 'kN/m', expected: p * 219.1 / 1000, actual: out('lineLoadKnPerM'), tolerance: 1e-12 },
      ],
    },
    {
      id: 'HAND_SMALL_PIPE_DRAG_ONLY', label: 'Hand case: OD under 300 mm takes drag only, even with overpressure', basis: 'HAND', source: 'hand-closed-form',
      request: { inputs: small, options: SCREENING },
      checks: [
        { label: 'P = drag x FDLF (overpressure left out)', unit: 'kPa', expected: 0.04 * 1.25 * 100, actual: out('equivalentPressureKpa'), tolerance: 1e-12 },
        { label: 'Cw = Cd P / 10', unit: '', expected: 0.5, actual: out('windShapeFactorCw'), tolerance: 1e-12 },
      ],
    },
    refusal('REFUSE_NO_FDLF', 'Refusal: no FDLF entered', noFdlf, 'INPUT_REQUIRED'),
    refusal('REFUSE_ABOVE_TABLE', 'Refusal: 4.5 bar is above the end of Table 3-1', { ...table, overpressureBar: 4.5 }, 'INPUT_INVALID'),
    refusal('REFUSE_NO_DRAG_BASIS', 'Refusal: no drag basis chosen', { regime: 'DRAG_ONLY', ...FACTORS }, 'INPUT_REQUIRED'),
  ];
}

export const HAZARD_BLAST_VALIDATION_SUITE = Object.freeze({
  calculationId: 'HAZARD.BLAST.SCREENING',
  title: 'Blast loads on piping (equivalent wind load)',
  summary: 'Drag pressure, equivalent pressure and CAESAR wind shape factor against the FPF1-HC-009 Rev C workbook, with hand cases for Table 3-1 and the small-pipe branch.',
  fixtures: Object.freeze({ bench: 'blast-benchmark-cases.json' }),
  sources: Object.freeze([
    { id: 'fpf1-hc009', label: 'FPF1-HC-009 Rev C, Blast Pressures for Caesar Input (workbook)', detail: 'Values as transcribed into PR 494 (Benchmarks/HazardBlast/fpf1-hc009-blast-benchmarks-v1.json); workbook not in the repo; re-derived by hand.' },
    { id: 'hand-closed-form', label: 'Closed-form hand cases', detail: 'Table 3-1 interpolation, small-pipe branch and refusals, computed in the suite file.' },
  ]),
  scope: Object.freeze({
    covered: ['Criticality 1 drag as entered', 'Criticality 2 drag as one third of criticality 1 (workbook convention)', 'Overpressure plus drag for OD 300 mm or more, drag only below', 'Table 3-1 interpolation', 'Refusals for missing factors and out-of-table pressure'],
    outOfScope: [
      'Blast pressures: these come from the explosion study.',
      'DNV-RP-D101 drag coefficients for other shapes (data gap D-11): Cd is an input.',
      'Stresses: Cw goes into CAESAR as a wind shape factor.',
    ],
  }),
  toleranceNote: 'Workbook values are stored at full precision: 1e-9. Hand cases: 1e-12.',
  buildCases: (fixtures) => [...fixtures.bench.cases.map(workbookCase), ...handCases()],
});
