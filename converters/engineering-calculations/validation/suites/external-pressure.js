// Validation suite: ASME VIII Div 1 UG-28(c) external pressure of a cylinder (PIPE.EXTERNAL_PRESSURE.CHECK).
// Cases come from tests/fixtures/external-pressure-ug28-cases.json: the CRF-4-1 workbook columns and recalculated
// variants, public COMPRESS and worked examples, public Table G values for the Factor A equation, public chart
// points for the Annex 3-D Factor B estimate, and one refusal.

import { PSI_PA } from './units.js';

const PSI_MPA = PSI_PA / 1e6;
const domain = (key) => (result) => result.evidence.domainResult[key];

// The workbook's Do/t >= 10 branch converts psi to bar with 14.5; feed B on the same basis so like is compared with like.
function workbookInputs(item) {
  if (!(item.expected.Do_t >= 10) || !item.inputs.factorB) return item.inputs;
  return { ...item.inputs, factorB: item.inputs.factorB * (14.5038 / 14.5) };
}

function describeWorkbook(item) {
  const c = item.workbookColumn;
  return `NPS ${c.NPS} (${c.T_nominal_mm} mm wall), Do/t ${item.expected.Do_t.toFixed(1)}`;
}

function workbookCase(item) {
  const recalculated = item.source === 'WORKBOOK_RECALCULATED';
  return {
    id: item.id,
    label: `${recalculated ? 'Recalculated variant' : 'Workbook column'}: ${describeWorkbook(item)}`,
    basis: 'WORKBOOK',
    source: recalculated ? 'ug28-workbook-recalculated' : 'ug28-workbook',
    note: 'Workbook A and B entered as read in the workbook.',
    request: { inputs: workbookInputs(item) },
    checks: [
      { label: 'Allowable external pressure Pa', unit: 'bar', expected: item.expected.Pa_bar, actual: (r) => r.outputs.allowableExternalPressure * 10, tolerance: 1e-5 },
      { label: 'Do/t', expected: item.expected.Do_t, actual: (r) => r.outputs.diameterRatio, tolerance: 1e-12 },
      { label: 'L/Do used', expected: item.expected.L_Do, actual: (r) => r.outputs.lengthRatio, tolerance: 1e-12 },
      { label: 'Wall t used', unit: 'mm', expected: item.expected.t_mm, actual: (r) => r.outputs.wallThickness, tolerance: 1e-12 },
      { label: 'Adequate at 1 bar (test value)', expected: item.expected.Pa_bar >= 1, actual: (r) => r.outputs.adequate },
    ],
  };
}

function publicWorkedCase(item) {
  const compress = item.source === 'LIGO_PSI_COMPRESS_1996';
  return {
    id: `UG28_${item.id}`,
    label: `${compress ? 'COMPRESS output' : 'Class worked example'} ${item.id}: Do ${item.usc.Do_in} in, t ${item.usc.t_in} in, L ${item.usc.L_in} in`,
    basis: 'PUBLISHED',
    source: compress ? 'ligo-compress' : 'class-slides',
    note: item.note,
    request: { inputs: item.inputs },
    checks: [{
      label: 'Allowable external pressure Pa = 4B/(3·Do/t)', unit: 'psi', expected: item.expected.Pa_psi,
      actual: (r) => r.outputs.allowableExternalPressure / PSI_MPA, tolerance: compress ? 2e-4 : 0.02,
      note: compress ? '' : 'The slides round Do/t before dividing.',
    }],
  };
}

const SOURCE_BY_REF = Object.freeze({ ENG_TIPS_TABLE_G: 'eng-tips', LIGO_PSI_COMPRESS_1996: 'ligo-compress', PVENG_2010: 'pveng', API_PREP_SLIDES: 'class-slides' });

function factorACase(ref, band) {
  const outside = 1000;
  return {
    id: `UG28_FACTOR_A_${ref.id}`,
    label: `Factor A equation vs ${ref.kind.replaceAll('_', ' ').toLowerCase()}: Do/t ${ref.Do_t}, L/Do ${ref.L_Do}`,
    basis: 'PUBLISHED',
    source: SOURCE_BY_REF[ref.source],
    note: ref.note || '',
    request: {
      inputs: {
        designExternalPressure: 0.001, outsideDiameter: outside, nominalThickness: outside / ref.Do_t, millTolerancePercent: 0,
        corrosionAllowance: 0, unsupportedLength: ref.L_Do * outside, factorAMethod: 'WINDENBURG_TRILLING_EQUATION',
        factorBMethod: 'ELASTIC_LEFT_OF_MATERIAL_LINE', elasticModulus: 200000,
      },
    },
    checks: [{ label: 'Factor A (equation)', expected: ref.A, actual: (r) => r.outputs.factorAEquation, tolerance: band, note: 'Band ±10 %: chart reading and interpolation precision.' }],
  };
}

function factorBCase(set, point, index, band) {
  return {
    id: `UG28_FACTOR_B_${set.id}_${index + 1}`,
    label: `Factor B estimate vs ${set.chart} at ${set.temperature}: A = ${point.A}`,
    basis: set.source === 'WORKBOOK' ? 'WORKBOOK' : 'PUBLISHED',
    source: set.source === 'WORKBOOK' ? 'ug28-workbook' : SOURCE_BY_REF[set.source],
    note: set.note,
    request: {
      inputs: {
        designExternalPressure: 0.001, outsideDiameter: 1000, nominalThickness: 10, millTolerancePercent: 0, corrosionAllowance: 0,
        unsupportedLength: 50000, factorAMethod: 'ENTERED_FIG_G', factorA: point.A, factorBMethod: 'DIV2_ANNEX_3D_TANGENT_MODULUS',
        elasticModulus: set.elasticModulusMPa, yieldStress: set.yieldStressMPa, tensileStrength: set.tensileStrengthMPa, materialClass: set.materialClass,
      },
    },
    checks: [
      { label: 'Factor B (Annex 3-D estimate)', unit: 'psi', expected: point.B_chart_psi, actual: (r) => r.outputs.factorB / PSI_MPA, tolerance: -band.low },
      { label: `Not more than ${band.high * 100} % above the chart`, expected: true, actual: (r) => r.outputs.factorB <= point.B_chart_MPa * (1 + band.high) },
    ],
  };
}

function refusalCase() {
  return {
    id: 'UG28_REFUSE_DO_T_ABOVE_1000',
    label: 'Do/t above 1000 (outside Fig. G) is refused',
    basis: 'REFUSAL',
    source: 'ug28-workbook',
    request: {
      inputs: {
        designExternalPressure: 0.1, outsideDiameter: 2000, nominalThickness: 1.5, millTolerancePercent: 0, corrosionAllowance: 0,
        unsupportedLength: 2000, factorAMethod: 'WINDENBURG_TRILLING_EQUATION', factorBMethod: 'ELASTIC_LEFT_OF_MATERIAL_LINE', elasticModulus: 200000,
      },
    },
    expectFailure: { code: 'OUTSIDE_SCOPE', note: 'Fig. G covers Do/t up to 1000.' },
  };
}

function buildCases({ cases: f }) {
  const bCases = f.factorBReferences.filter((set) => set.asserted)
    .flatMap((set) => set.points.map((point, index) => factorBCase(set, point, index, f.factorBBand)));
  return [
    ...f.workbookCases.map(workbookCase),
    ...f.publicWorkedCases.map(publicWorkedCase),
    ...f.factorAReferences.map((ref) => factorACase(ref, f.factorAAcceptanceBand)),
    ...bCases,
    refusalCase(),
  ];
}

export const EXTERNAL_PRESSURE_VALIDATION_SUITE = Object.freeze({
  calculationId: 'PIPE.EXTERNAL_PRESSURE.CHECK',
  title: 'External pressure (ASME VIII Div 1 UG-28)',
  summary: 'Allowable external pressure Pa of a cylinder for Do/t ≥ 10 and < 10, the Factor A buckling equation against public Table G values, and the chart-free Factor B estimate against public chart points.',
  fixtures: Object.freeze({ cases: 'external-pressure-ug28-cases.json' }),
  sources: Object.freeze([
    { id: 'ug28-workbook', label: 'CRF-4-1 External Pressure Calculation to ASME VIII Div1 (13 columns)', detail: 'Extended calc2/External Pressure Calculation to ASME VIII Div1.xls, A333 Gr 6 at 180 °C, A and B read by hand in the workbook.' },
    { id: 'ug28-workbook-recalculated', label: 'Same workbook, 5 recalculated variants', detail: 'Thick wall (Pa1 and Pa2 governing) and elastic B = 0 columns recalculated by LibreOffice from the workbook formulas (scripts/external-pressure-ug28-workbook-fixture.py).' },
    { id: 'ligo-compress', label: 'COMPRESS output, LIGO vacuum spools (1996)', detail: 'https://dcc-llo.ligo.org/public/0048/C960964/000/C960964-00-V%20%28Att.3%29.pdf' },
    { id: 'pveng', label: 'Pressure Vessel Engineering calculation set (2010)', detail: 'https://www.slideshare.net/IOANNISTZOURALAS1/externalpressurecalculationspdf' },
    { id: 'class-slides', label: 'UG-28 class slides (worked examples)', detail: 'https://www.slideshare.net/ssuser3f7c9c/external-pressure-calcppt' },
    { id: 'eng-tips', label: 'Eng-Tips: Table G values at L/Do = 50', detail: 'https://eng-tips.com/threads/factor-a-in-asme-section-ii-thk-for-external-pressure.500481' },
  ]),
  scope: Object.freeze({
    covered: ['Pa for Do/t ≥ 10 and Do/t < 10 (Pa1, Pa2)', 'Wall less mill tolerance and corrosion; L/Do limits', 'Factor A by equation (Table G comparison)', 'Factor B by Annex 3-D tangent modulus (chart comparison)', 'Do/t above 1000 refused'],
    outOfScope: ['Stiffening rings (UG-29)', 'Cones and heads (UG-33)', 'Required-thickness search', 'Section II-D chart data (not copied)'],
  }),
  toleranceNote: 'Workbook Pa 1e-5 (workbook psi/bar 14.5 matched), geometry 1e-12; COMPRESS Pa 2e-4; class slides 2 %; Factor A ±10 %; Factor B within 20 % below and at most 2 % above each chart point.',
  buildCases,
});
