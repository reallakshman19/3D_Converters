// Validation suite: flange leakage by ASME III NC-3658.3 (FLANGE.LEAKAGE.CHECK).
// Cases come from the NC-3658.3 benchmark fixture (Ithaca workbook, owner's TRN-001 sheet, public example)
// plus hand cases for the CAESAR II stress form, eq. 13 and the applicability gate.

const IN_LB_PER_NM = 1 / 0.1129848290276;
const PSI_PER_MPA = 1 / 0.006894757293168361;
const out = (key) => (result) => result.outputs[key];
const kNm = (key) => (result) => result.outputs[key] / 1000;
const inLb = (key) => (result) => result.outputs[key] * IN_LB_PER_NM;

function ithacaCase(item) {
  return {
    id: item.id, label: `Ithaca NC-3658.3 workbook: ${item.label}`, basis: 'WORKBOOK', source: 'ithaca', note: item.inputNotes,
    request: { inputs: item.inputs, inputUnits: item.inputUnits ?? {} },
    checks: [
      { label: 'Allowable moment Mfs', unit: 'N·m', expected: item.expected.allowableMoment_Nm, actual: out('allowableMoment'), tolerance: 1e-12 },
      { label: 'Sy/250 used (not above 1)', unit: '', expected: item.expected.yieldRatio, actual: out('yieldRatio'), tolerance: 1e-12 },
    ],
  };
}

function trnCase(item) {
  const e = item.expected;
  if (e.refusalCode) {
    return {
      id: item.id, label: `TRN-001 NC-3658.3 sheet: ${item.label}`, basis: 'REFUSAL', source: 'trn001',
      request: { inputs: item.inputs, inputUnits: item.inputUnits ?? {} },
      expectFailure: { code: e.refusalCode, note: 'The sheet leaves all outputs blank when a component is missing.' },
    };
  }
  const checks = [
    { label: 'Allowable moment', unit: 'kN·m', expected: e.allowableMoment_kNm, actual: kNm('allowableMoment'), tolerance: 1e-4, note: 'Sheet shows 3 decimals.' },
    { label: 'Equivalent stress S = (250/21.7) M / (C Ab)', unit: 'MPa', expected: e.equivalentStress_MPa, actual: out('equivalentStress'), tolerance: 5e-6 },
    { label: 'Moment utilization', unit: '', expected: e.utilization, actual: out('momentUtilization'), tolerance: 5e-4, note: 'Sheet shows 3 decimals.' },
    { label: 'Pass', expected: e.pass, actual: out('pass') },
  ];
  if (e.governingComponent) checks.push({ label: 'Governing component', expected: e.governingComponent, actual: out('governingComponent') });
  return { id: item.id, label: `TRN-001 NC-3658.3 sheet: ${item.label}`, basis: 'WORKBOOK', source: 'trn001', request: { inputs: item.inputs, inputUnits: item.inputUnits ?? {} }, checks };
}

function publishedCase(item) {
  const e = item.expected;
  const checks = [
    { label: 'Allowable moment Mfs', unit: 'in-lb', expected: e.allowableMoment_inlb, actual: inLb('allowableMoment'), tolerance: 1e-5, note: 'Published value rounded to 1 in-lb.' },
    { label: 'Pass (24,000 in-lb, 450 of 635 psig)', expected: e.pass, actual: out('pass') },
  ];
  if (e.totalBoltRootArea_in2) {
    checks.push({ label: 'Ab = 12 × 0.302', unit: 'in²', expected: e.totalBoltRootArea_in2, actual: (result) => result.outputs.totalBoltRootArea / 645.16, tolerance: 1e-12 });
  }
  return { id: item.id, label: `Published worked example: ${item.label}`, basis: 'PUBLISHED', source: 'pipingtoolset', request: { inputs: item.inputs, inputUnits: item.inputUnits }, checks };
}

// US-unit joint used by the hand cases (C = 10.62 in, Ab = 3.624 in²).
const US_JOINT = Object.freeze({
  boltCircleDiameter: 10.62, totalBoltRootArea: 3.624, boltingAllowableAt38C: 25000, ratedPressure: 635, designPressure: 450, torsionalMoment: 0,
});
const US_UNITS = Object.freeze({
  boltCircleDiameter: 'in', totalBoltRootArea: 'in2', flangeYieldStrength: 'psi', boltingAllowableAt38C: 'psi',
  ratedPressure: 'psig', designPressure: 'psig', bendingMoment: 'lbf*in', torsionalMoment: 'lbf*in',
});

function handCases() {
  const CAb = 10.62 * 3.624;
  const M = 100000; // in-lb
  return [
    {
      id: 'HAND_CAESAR_STRESS_FORM_SUSTAINED', label: 'CAESAR II stress form: S = 36,000 Mfs / (C Ab 3125) ≤ min(Sy, 36,000)', basis: 'HAND', source: 'caesar',
      request: { inputs: { ...US_JOINT, constantsBasis: 'US_CUSTOMARY', momentCategory: 'SUSTAINED_MFS', flangeYieldStrength: 30000, bendingMoment: M }, inputUnits: US_UNITS },
      checks: [
        { label: 'Equivalent stress', unit: 'psi', expected: (36000 * M) / (CAb * 3125), actual: (r) => r.outputs.equivalentStress * PSI_PER_MPA, tolerance: 1e-9 },
        { label: 'Allowable equivalent stress', unit: 'psi', expected: 30000, actual: (r) => r.outputs.allowableEquivalentStress * PSI_PER_MPA, tolerance: 1e-9 },
        { label: 'Allowable moment 3125 (30,000/36,000) C Ab', unit: 'in-lb', expected: 3125 * (30000 / 36000) * CAb, actual: inLb('allowableMoment'), tolerance: 1e-9 },
      ],
    },
    {
      id: 'HAND_EQ13_INCLUDING_DYNAMIC', label: 'Eq. 13: Mfd limit 6250 (Sy/36,000) C Ab, CAESAR II occasional ≤ 2 min(Sy, 36,000)', basis: 'HAND', source: 'caesar',
      request: { inputs: { ...US_JOINT, constantsBasis: 'US_CUSTOMARY', momentCategory: 'INCLUDING_DYNAMIC_MFD', flangeYieldStrength: 30000, bendingMoment: M }, inputUnits: US_UNITS },
      checks: [
        { label: 'Allowable moment 6250 (30,000/36,000) C Ab', unit: 'in-lb', expected: 6250 * (30000 / 36000) * CAb, actual: inLb('allowableMoment'), tolerance: 1e-9 },
        { label: 'Allowable equivalent stress 2 × 30,000', unit: 'psi', expected: 60000, actual: (r) => r.outputs.allowableEquivalentStress * PSI_PER_MPA, tolerance: 1e-9 },
      ],
    },
    {
      id: 'HAND_PRESSURE_ABOVE_RATING', label: 'Pressure above the flange rating fails even with no moment', basis: 'HAND', source: 'caesar',
      request: { inputs: { ...US_JOINT, constantsBasis: 'US_CUSTOMARY', momentCategory: 'SUSTAINED_MFS', flangeYieldStrength: 30000, bendingMoment: 0, designPressure: 700 }, inputUnits: US_UNITS },
      checks: [
        { label: 'Pressure utilization 700/635', unit: '', expected: 700 / 635, actual: out('pressureUtilization'), tolerance: 1e-12 },
        { label: 'Pass', expected: false, actual: out('pass') },
      ],
    },
    {
      id: 'REFUSE_LOW_STRENGTH_BOLTING', label: 'Bolting allowable below 20,000 psi (137.895 MPa) at 38 °C is outside NC-3658.3', basis: 'REFUSAL', source: 'caesar',
      request: { inputs: { ...US_JOINT, constantsBasis: 'US_CUSTOMARY', momentCategory: 'SUSTAINED_MFS', flangeYieldStrength: 30000, bendingMoment: M, boltingAllowableAt38C: 15000 }, inputUnits: US_UNITS },
      expectFailure: { code: 'METHOD_NOT_APPLICABLE', note: 'NC-3658.1 or NC-3658.2 applies instead.' },
    },
  ];
}

const BUILDERS = Object.freeze({ ithaca: ithacaCase, trn001: trnCase, pipingtoolset: publishedCase });

export const FLANGE_LEAKAGE_NC3658_VALIDATION_SUITE = Object.freeze({
  calculationId: 'FLANGE.LEAKAGE.CHECK',
  title: 'Flange leakage (ASME III NC-3658.3)',
  summary: 'Moment limit 3125 (Sy/36,000) C Ab, or 21.7 (Sy/250) C Ab in SI, doubled for moments with dynamic loads, plus pressure against the flange rating, compared with the Ithaca NC-3658.3 workbook, the TRN-001 sheet and a published example.',
  fixtures: Object.freeze({ cases: 'flange-leakage-nc3658-cases.json' }),
  sources: Object.freeze([
    { id: 'ithaca', label: 'Ithaca NC-3658.3 Flange Allowables-D15C.xlsx', detail: 'CRF-4-1, Stress tool box/Flange leakage. FPF1-065A Rev 2: NPS 3 Class 1500 at 50 and 60 °C; NC-3658.3 sheet NPS 12 Class 2500 at 200 °C.' },
    { id: 'trn001', label: 'TRN-001_NC3658_Kellogg_SourceData_Benchmarks_Rev1.xlsx, sheet 02_NC3658_BENCHMARK', detail: "Owner's Drive workbook. NPS 4 Class 300, 8 × 3/4 in bolts at root area, Sy 250 MPa (synthetic), cases N01 to N04." },
    { id: 'pipingtoolset', label: 'pipingtoolset.com, Bolted Flange External Loads guide (NC-3658.3 worked example)', detail: 'https://pipingtoolset.com/guides/bolted-flange-external-loads/ — NPS 6 Class 300, C 10.62 in, 12 × 0.302 in².' },
    { id: 'caesar', label: 'CAESAR II Users Guide v13, NC-3658.3 flange check', detail: 'https://docs.hexagonppm.com/r/en-US/CAESAR-II-Users-Guide/Version-13/335599 — Mfs and Mfd limits, stress form, bolting S ≥ 20,000 psi at 100 °F.' },
  ]),
  scope: Object.freeze({
    covered: ['Eq. 12 (Mfs) and eq. 13 (Mfd = 2 × limit)', 'Sy/36,000 or Sy/250 not above 1', 'Bending and torsion checked separately, larger governs', 'US and SI equation forms with unit conversion', 'Pressure against the flange rating (Level A)', 'Bolting below 20,000 psi refused; missing moment component refused'],
    outOfScope: ['Level B pressure allowance and the Level C / D equation', 'Blick (FPF1-HC-008), Kellogg, EN 1591 and Div 2 Part 4.16 leakage methods', 'Axial force and shear (not in NC-3658.3)', 'Flange body stresses and gasket seating'],
  }),
  toleranceNote: 'Ithaca workbook and hand cases: 1e-12 / 1e-9. TRN-001 sheet values shown to 3 decimals: up to 5e-4. Published moment rounded to 1 in-lb: 1e-5.',
  buildCases: (fixtures) => [
    ...fixtures.cases.cases.filter((item) => BUILDERS[item.source]).map((item) => BUILDERS[item.source](item)),
    ...handCases(),
  ],
});
