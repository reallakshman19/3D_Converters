import { ENGINEERING_CALCULATION_CONTRACT_VERSION } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  deriveLegacyGrePartFactor,
  deriveLegacyGreQualifiedPressure,
  evaluateLegacyGreEquivalentPressureCases,
} from '../flange/legacy-gre-equivalent-pressure.js';

export const FLANGE_GRE_ENGINEERING_CALCULATION_ID = 'FLANGE.GRE.CHECK';

const AUTHORITY = Object.freeze({
  calculationState: 'BENCHMARK_ONLY',
  qualificationState: 'BENCHMARK_ONLY',
  codeCompliance: false,
});

const APPLICABILITY = Object.freeze({
  description: 'Equivalent-pressure check of a GRE (glass-reinforced epoxy) flange joint for design, sustained and hydrotest load cases, as in the recovered FLANGE LEAKAGE CHECK GRE workbook.',
  limitations: Object.freeze([
    'Benchmark-only: the workbook memo KRO/604201v0 that sets the qualified-pressure multiplier and part factors is not in the controlled package, so this is not Code or design authority.',
    'Qualified-pressure multiplier, base part factor and load-category multipliers are entered by the user; no factor is defaulted.',
    'Sustained case uses the design pressure, and the hydrotest case uses the test pressure, as the workbook does.',
    'Axial force counts by magnitude, as the workbook formula does.',
    'No leak rate, gasket contact stress, flange separation or bolt redistribution is modelled.',
    'Loads must already be resolved at the flange face (axial force and resultant bending moment).',
  ]),
});

const WORKBOOK_HELP = Object.freeze({
  multiplier: 'Workbook value: 2 (qualified pressure = 2 × flange rating). Enter the value from your project basis.',
  base: 'Workbook value: 0.56 (f2). Enter the value from your project basis.',
  design: 'Workbook value: 1.24 (design part factor 0.6944 = 0.56 × 1.24).',
  sustained: 'Workbook value: 1.0 (sustained part factor 0.56).',
  hydrotest: 'Workbook value: 1.33 (hydrotest part factor 0.7448 = 0.56 × 1.33).',
});

function pressureField(key, label, bound = { min: 0 }) {
  return { key, label, type: 'number', required: true, quantity: 'pressure', canonicalUnit: 'Pa', pressureReference: 'gauge', ...bound };
}

function factorField(key, label, help) {
  return { key, label, type: 'number', required: true, quantity: 'dimensionless', canonicalUnit: null, minExclusive: 0, help };
}

function loadFields(prefix, label) {
  return [
    { key: `${prefix}AxialForce`, label: `${label} axial force`, type: 'number', required: true, quantity: 'force', canonicalUnit: 'N', help: 'Signed value accepted; the check uses its magnitude.' },
    { key: `${prefix}BendingMoment`, label: `${label} resultant bending moment`, type: 'number', required: true, quantity: 'moment', canonicalUnit: 'N*m', min: 0 },
  ];
}

const INPUTS = Object.freeze([
  pressureField('flangeRating', 'Flange pressure rating', { minExclusive: 0 }),
  factorField('qualifiedPressureMultiplier', 'Qualified-pressure multiplier', WORKBOOK_HELP.multiplier),
  factorField('basePartFactor', 'Base part factor (f2)', WORKBOOK_HELP.base),
  factorField('designCategoryMultiplier', 'Design load-category multiplier', WORKBOOK_HELP.design),
  factorField('sustainedCategoryMultiplier', 'Sustained load-category multiplier', WORKBOOK_HELP.sustained),
  factorField('hydrotestCategoryMultiplier', 'Hydrotest load-category multiplier', WORKBOOK_HELP.hydrotest),
  { key: 'meanGasketDiameter', label: 'Mean gasket diameter', type: 'number', required: true, quantity: 'length', canonicalUnit: 'm', minExclusive: 0 },
  pressureField('designPressure', 'System design pressure'),
  pressureField('hydrotestPressure', 'System hydrotest pressure'),
  ...loadFields('design', 'Design'),
  ...loadFields('sustained', 'Sustained'),
  ...loadFields('hydrotest', 'Hydrotest'),
]);

function pressureOutput(key, label) {
  return { key, label, type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' };
}

const OUTPUTS = Object.freeze([
  { key: 'allCasesPass', label: 'All load cases pass', type: 'boolean' },
  { key: 'governingCase', label: 'Governing load case', type: 'string' },
  { key: 'governingUtilization', label: 'Governing utilization', type: 'number', quantity: 'dimensionless', canonicalUnit: null },
  pressureOutput('qualifiedPressure', 'Qualified pressure'),
  pressureOutput('designEquivalentPressure', 'Design equivalent pressure'),
  pressureOutput('designAllowablePressure', 'Design allowable equivalent pressure'),
  pressureOutput('sustainedEquivalentPressure', 'Sustained equivalent pressure'),
  pressureOutput('sustainedAllowablePressure', 'Sustained allowable equivalent pressure'),
  pressureOutput('hydrotestEquivalentPressure', 'Hydrotest equivalent pressure'),
  pressureOutput('hydrotestAllowablePressure', 'Hydrotest allowable equivalent pressure'),
]);

const CATEGORIES = Object.freeze([
  { id: 'DESIGN', prefix: 'design', loadCategory: 'DESIGN_LONG_TERM', pressureKey: 'designPressure' },
  { id: 'SUSTAINED', prefix: 'sustained', loadCategory: 'SUSTAINED_LONG_TERM', pressureKey: 'designPressure' },
  { id: 'HYDROTEST', prefix: 'hydrotest', loadCategory: 'HYDROTEST_SHORT_TERM', pressureKey: 'hydrotestPressure' },
]);

function qualification() {
  return composeEngineeringQualification({
    method: 'BENCHMARK_ONLY',
    data: 'BENCHMARK_ONLY',
    designAuthority: false,
    reasons: [
      'GRE_WORKBOOK_ROWS_REPRODUCED',
      'MEMO_KRO_604201V0_NOT_IN_CONTROLLED_PACKAGE',
      'FACTORS_USER_SUPPLIED',
      'NOT_DESIGN_AUTHORITY',
    ],
  });
}

function buildCases(input, qualifiedPressurePa) {
  return CATEGORIES.map((category) => ({
    id: category.id,
    loadCategory: category.loadCategory,
    systemPressurePa: input[category.pressureKey],
    qualifiedPressurePa,
    partFactor: deriveLegacyGrePartFactor({
      baseFactor: input.basePartFactor,
      loadCategoryMultiplier: input[`${category.prefix}CategoryMultiplier`],
    }).partFactor,
    meanGasketDiameterM: input.meanGasketDiameter,
    axialForceN: input[`${category.prefix}AxialForce`],
    bendingMomentNm: input[`${category.prefix}BendingMoment`],
  }));
}

function caseCheck(result) {
  return {
    id: `GRE_EQUIVALENT_PRESSURE_${result.id}`,
    label: `${result.id.charAt(0)}${result.id.slice(1).toLowerCase()} equivalent pressure`,
    actual: result.equivalentPressurePa,
    allowable: result.allowableEquivalentPressurePa,
    comparator: '<=',
    utilization: result.utilization,
    status: result.passesRecoveredWorkbookCheck ? 'PASS' : 'FAIL',
    authority: 'BENCHMARK_ONLY',
    basis: 'FLANGE_LEAKAGE_CHECK_GRE_WORKBOOK_RECOVERED',
    satisfied: result.passesRecoveredWorkbookCheck,
    designAuthority: false,
  };
}

function resultOutputs(envelope, qualifiedPressurePa) {
  const byId = Object.fromEntries(envelope.cases.map((item) => [item.id, item]));
  return {
    allCasesPass: envelope.allCasesPassRecoveredWorkbookCheck,
    governingCase: envelope.governingCaseId,
    governingUtilization: envelope.governingUtilization,
    qualifiedPressure: qualifiedPressurePa,
    designEquivalentPressure: byId.DESIGN.equivalentPressurePa,
    designAllowablePressure: byId.DESIGN.allowableEquivalentPressurePa,
    sustainedEquivalentPressure: byId.SUSTAINED.equivalentPressurePa,
    sustainedAllowablePressure: byId.SUSTAINED.allowableEquivalentPressurePa,
    hydrotestEquivalentPressure: byId.HYDROTEST.equivalentPressurePa,
    hydrotestAllowablePressure: byId.HYDROTEST.allowableEquivalentPressurePa,
  };
}

function intermediates(envelope) {
  return Object.fromEntries(envelope.cases.map((item) => [item.id, {
    partFactor: item.inputs.partFactor,
    bendingEquivalentPressure: item.bendingEquivalentPressurePa,
    axialEquivalentPressure: item.axialEquivalentPressurePa,
    margin: item.marginPa,
  }]));
}

function assessment(pass) {
  return {
    status: pass ? 'PASS' : 'FAIL',
    outcome: pass ? 'PASS' : 'FAIL',
    disposition: pass ? 'ALL_CASES_WITHIN_FACTORED_QUALIFIED_PRESSURE' : 'FACTORED_QUALIFIED_PRESSURE_EXCEEDED',
    governingEligible: false,
    designAuthority: false,
    codeCompliance: false,
  };
}

function calculate(input) {
  const qualified = deriveLegacyGreQualifiedPressure({
    flangeRatingPa: input.flangeRating,
    qualifiedPressureMultiplier: input.qualifiedPressureMultiplier,
  });
  const envelope = evaluateLegacyGreEquivalentPressureCases({ cases: buildCases(input, qualified.qualifiedPressurePa) });
  return {
    ok: true,
    outputs: resultOutputs(envelope, qualified.qualifiedPressurePa),
    intermediates: intermediates(envelope),
    checks: envelope.cases.map(caseCheck),
    assessment: assessment(envelope.allCasesPassRecoveredWorkbookCheck),
    qualification: qualification(),
    provenance: {
      domainApi: 'flange/legacy-gre-equivalent-pressure:evaluateLegacyGreEquivalentPressureCases',
      validationBasis: 'FLANGE_LEAKAGE_CHECK_GRE_WORKBOOK_ROWS_13_TO_22',
      controlledMemoBasis: 'UNRESOLVED_KRO_604201V0',
    },
    evidence: { domainResult: envelope, authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
  };
}

function definition() {
  return {
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    id: FLANGE_GRE_ENGINEERING_CALCULATION_ID,
    family: 'FLANGE',
    name: 'GRE Flange Assessment — Equivalent Pressure',
    shortName: 'GRE Flange',
    methodRevision: 'gre-equivalent-pressure-benchmark-v1',
    purpose: 'Check a GRE flange joint by converting bending moment and axial force to an equivalent pressure and comparing it with the factored qualified pressure for design, sustained and hydrotest cases.',
    authority: AUTHORITY,
    applicability: APPLICABILITY,
    inputs: INPUTS,
    outputs: OUTPUTS,
    calculate,
  };
}

export function createFlangeGreEngineeringCalculationDefinition() {
  return definition();
}

export const FLANGE_GRE_ENGINEERING_CALCULATION_DEFINITION = definition();
