// Validation suite: ASME B31.3 304.3.3 branch reinforcement (PIPE.BRANCH.REINFORCEMENT).
// Cases come from the PEC-EN-VSS-L-3478 workbook fixture: the filled case, recalculated rows, and rows the calc must refuse.

const domain = (key) => (result) => result.evidence.domainResult[key];

const COMPARED = Object.freeze([
  ['th', 'headerPressureDesignThicknessMm', 'Header pressure design thickness th', 'mm'],
  ['tb', 'branchPressureDesignThicknessMm', 'Branch pressure design thickness tb', 'mm'],
  ['d2', 'zoneHalfWidthD2Mm', 'Reinforcement zone half width d2', 'mm'],
  ['L4', 'zoneHeightL4Mm', 'Reinforcement zone height L4', 'mm'],
  ['A1', 'requiredAreaA1Mm2', 'Required area A1', 'mm²'],
  ['A2', 'runExcessAreaA2Mm2', 'Run excess area A2', 'mm²'],
  ['A3', 'branchExcessAreaA3Mm2', 'Branch excess area A3', 'mm²'],
  ['A4', 'otherAreaA4Mm2', 'Pad and weld area A4', 'mm²'],
  ['A2_A3_A4', 'availableAreaMm2', 'Available area A2 + A3 + A4', 'mm²'],
]);

function describe(item) {
  const w = item.workbookInputs;
  return `${w.NPS_header} in ${w.header_wall} × ${w.NPS_branch} in ${w.branch_wall} at ${w.beta_deg}°`;
}

function inScopeCase(item) {
  const filled = item.source === 'ORIGINAL_FILLED_CASE';
  return {
    id: item.id,
    label: `${filled ? 'Filled case' : 'Recalculated row'} ${item.id}: ${describe(item)}`,
    basis: 'WORKBOOK',
    source: filled ? 'branch-filled' : 'branch-recalculated',
    workbookRaw: item.workbookInputs ?? null,
    request: { inputs: item.inputs },
    checks: [
      ...COMPARED.map(([key, field, label, unit]) => ({ label, unit, expected: item.expected[key], actual: domain(field), tolerance: 1e-9 })),
      { label: 'Adequate (A2 + A3 + A4 ≥ A1)', expected: item.expected.adequate, actual: (result) => result.outputs.adequate },
    ],
  };
}

function refusalCase(item) {
  return {
    id: item.id,
    label: `Outside 304.3.1(b): ${describe(item)}`,
    basis: 'REFUSAL',
    source: 'branch-recalculated',
    note: 'The workbook computes this row with no guard; B31.3 304.3.1(b) needs Db/Dh < 0.5 when Dh/Th ≥ 100.',
    workbookRaw: item.workbookInputs ?? null,
    request: { inputs: item.inputs },
    expectFailure: { code: 'OUTSIDE_METHOD_SCOPE' },
  };
}

export const BRANCH_REINFORCEMENT_VALIDATION_SUITE = Object.freeze({
  calculationId: 'PIPE.BRANCH.REINFORCEMENT',
  title: 'Branch reinforcement (ASME B31.3 304.3.3)',
  summary: 'Area replacement A1 against A2 + A3 + A4 with pad, welds and zone limits, compared with every intermediate of the PEC-EN-VSS-L-3478 validated workbook.',
  fixtures: Object.freeze({ workbook: 'branch-reinforcement-workbook-cases.json' }),
  sources: Object.freeze([
    { id: 'branch-filled', label: 'PEC-EN-VSS-L-3478 Rev 0, row 35 (filled case)', detail: 'CRF-4-1, Stress tool box/Branch Pipe Reinforcement, sheet Appendix 1. Calculation. DC-28014;S1A, 6 in × 4 in Sch10 at 45°, 3.5 barg.' },
    { id: 'branch-recalculated', label: 'PEC-EN-VSS-L-3478, rows 35 to 41 recalculated', detail: 'New inputs written into the workbook’s own cells and recalculated by LibreOffice from its formulas (scripts/branch-reinforcement-workbook-recalc.py).' },
  ]),
  scope: Object.freeze({
    covered: ['Pressure design thickness (304.1.2 Eq. 3a)', 'Zone limits d2 and L4 (d2 capped at Dh)', 'A1 to A4, pad stress ratio, weld trimming', 'Rows outside 304.3.1(b) refused'],
    outOfScope: ['Extruded outlets (304.3.4)', 'Multiple openings (304.3.3(e))', 'Branches beyond 304.3.1(b) limits', 'External loads'],
  }),
  toleranceNote: 'All compared values: 1e-9 relative (absolute below 1 mm or 1 mm²). Verdicts must match exactly.',
  buildCases: (fixtures) => fixtures.workbook.cases.map((item) => (item.expectOutsideScope ? refusalCase(item) : inScopeCase(item))),
});
