// Validation suite: flow-induced turbulence (VIB.FIV.FLOW_TURBULENCE), EI AVIFF 2nd edition T2.6.
// Two sources, both owner-supplied at reallakshman19/Common@1b31aeb9 and extracted by scripts/extract-eit-fit-fixture.mjs:
// the printed EI D.2.1 Step 5 table (eight lines, published) and the Veridian .eit results (ten FIT lines, an
// independent implementation that stores LOF to two decimals, so those checks allow half a unit of that decimal).

const ROUNDING = 0.005;
const lof = (result) => result.outputs.standardLof;
const inter = (path) => (result) => path.reduce((value, key) => value?.[key], result.intermediates);
// EI prints rho v^2 and Fv as integers that differ from exact arithmetic on its own stated pipe sizes by up to
// 0.4 %, and the inputs here are the .eit pipe sizes; 0.5 % covers that, and the record shows each difference.
const EI_REL = 0.005;
const band = (abs, expected) => abs / Math.max(1, Math.abs(expected));

function veridianCase(item) {
  const expected = item.expected.veridianFitLof;
  return {
    id: item.id,
    label: `Line ${item.rid}: ${item.description} (${item.figure})`,
    basis: 'ORACLE',
    source: 'veridian-eit',
    note: `${item.pipe}, ${item.stream}, ${item.inputs.phase.toLowerCase()} phase.`,
    request: { inputs: item.inputs, inputUnits: item.inputUnits, options: { qualificationMode: 'screening' } },
    checks: [
      // The runner allows tolerance x max(1, |expected|); this keeps the band at 0.005 absolute for every LOF.
      { label: 'FIT likelihood of failure (LOF)', unit: '', expected, actual: lof, tolerance: ROUNDING / Math.max(1, Math.abs(expected)), note: 'Veridian value rounded to two decimals.' },
    ],
  };
}

function eiCase(item) {
  const ei = item.expected.eiPublished;
  return {
    id: item.id.replace('EIT_LINE_', 'EI_D21_LINE_'),
    label: `EI D.2.1 Step 5, line ${item.rid}: ${item.description}`,
    basis: 'PUBLISHED',
    source: 'ei-d21',
    note: `${item.pipe}, ${item.stream}. Same inputs as the Veridian case; compared with the EI printed table.`,
    request: { inputs: item.inputs, inputUnits: item.inputUnits, options: { qualificationMode: 'screening' } },
    checks: [
      { label: 'rho v^2', unit: 'kg/(m s2)', expected: ei.rhoV2, actual: inter(['excitation', 'rhoV2']), tolerance: EI_REL },
      { label: 'Fluid viscosity factor FVF', unit: '', expected: ei.fvf, actual: inter(['standard', 'fluidViscosityFactor']), tolerance: band(0.0005, ei.fvf), note: 'EI prints 3 decimals.' },
      { label: 'Flow-induced vibration factor Fv', unit: '', expected: ei.fv, actual: inter(['standardCorrelation', 'fv']), tolerance: EI_REL },
      { label: 'FIT LOF', unit: '', expected: ei.lof, actual: lof, tolerance: band(0.0005 + EI_REL * ei.lof, ei.lof), note: 'EI prints 3 decimals; band is that rounding plus 0.5 %.' },
    ],
  };
}

export const VIBRATION_FIT_VALIDATION_SUITE = Object.freeze({
  calculationId: 'VIB.FIV.FLOW_TURBULENCE',
  title: 'Flow-induced turbulence (EI AVIFF T2.6)',
  summary: 'Standard FIT likelihood of failure for the EI AVIFF worked examples: eight lines against the printed EI D.2.1 table and all ten FIT lines against the Veridian .eit results.',
  fixtures: Object.freeze({ eit: 'ei-aviff-veridian-fit-cases.json' }),
  sources: Object.freeze([
    {
      id: 'ei-d21',
      label: 'EI AVIFF Guidelines 2nd edition, Appendix D.2.1 (Flow induced turbulence)',
      detail: 'Step 5 results table, printed page 180 of the owner-supplied worked examples PDF (reallakshman19/Common at 1b31aeb9).',
      url: 'https://github.com/reallakshman19/Common/tree/1b31aeb9c63bd075465ad696bb8c19cba471cfb6',
    },
    {
      id: 'veridian-eit',
      label: 'Energy-Institute-AVIFF---Worked-Examples.eit (Veridian)',
      detail: 'Owner-supplied Veridian project of the EI AVIFF 2nd edition worked examples, git blob aaf3afe2, repository reallakshman19/Common at 1b31aeb9.',
      url: 'https://github.com/reallakshman19/Common/tree/1b31aeb9c63bd075465ad696bb8c19cba471cfb6',
    },
  ]),
  scope: Object.freeze({
    covered: ['Standard FIT LOF for gas, liquid and aggregate multiphase lines', 'Pipe size, span, mass flow and density as stored in the .eit'],
    outOfScope: ['Refined LOF with a measured natural frequency (the .eit stores none)', 'Separated two-phase inputs', 'Small-bore, AIV, pulsation and surge mechanisms (their own calcs)'],
  }),
  toleranceNote: 'Veridian: half a unit of the second decimal (0.005 absolute). EI D.2.1: 0.5 % on rho v^2 and Fv, and 3-decimal rounding plus 0.5 % on LOF, because EI prints rounded intermediates computed from its own pipe sizes.',
  buildCases: (fixtures) => [
    ...fixtures.eit.cases.filter((item) => item.expected.eiPublished).map(eiCase),
    ...fixtures.eit.cases.map(veridianCase),
  ],
});
