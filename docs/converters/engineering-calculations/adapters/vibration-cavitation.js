import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  PV_LIQUID_KEYS,
  T29_DISCONTINUITY_TYPES,
  T29_PV_BASES,
  T29_VALVE_TYPES,
  calculateT29CavitationFlashing,
} from '../../vibration/cavitation/index.js';

const SCREENING_REASONS = Object.freeze([
  'CONTROLLED_EI_PDF_T29_P69_FLOWCHART_AND_FL_TABLE_TRANSCRIBED',
  'NO_PUBLISHED_WORKED_EXAMPLE_HAND_CASES_LABELLED_HAND',
  'PV_TABLE_COOLPROP_8_1_0_REFERENCE_EOS_CHECKED_AGAINST_EI_FIGURE_B6',
  'NO_INPUT_DEFAULTS',
  'DESIGN_AUTHORITY_FALSE',
]);

function qualification(mode) {
  const screening = mode === 'screening';
  return composeEngineeringQualification({
    method: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    data: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    designAuthority: false,
    reasons: SCREENING_REASONS,
  });
}

function validateInput(input = {}) {
  const errors = [];
  const type = String(input.discontinuityType ?? '').trim().toUpperCase();
  const basis = String(input.vapourPressureBasis ?? '').trim().toUpperCase();
  if (!T29_DISCONTINUITY_TYPES.includes(type)) errors.push(createEngineeringCalculationError('INPUT_REQUIRED', `Choose the discontinuity: ${T29_DISCONTINUITY_TYPES.join(' or ')}.`, {}, 'discontinuityType'));
  if (!T29_PV_BASES.includes(basis)) errors.push(createEngineeringCalculationError('INPUT_REQUIRED', `Choose how Pv is found: ${T29_PV_BASES.join(', ')}.`, {}, 'vapourPressureBasis'));
  return {
    ok: errors.length === 0,
    errors,
    applicability: {
      applicable: errors.length === 0,
      limitations: [
        'EI AVIFF 2nd Ed. T2.9 screening, one discrete pressure drop per run; designAuthority=false.',
        'Absolute pressures only; gauge units are refused.',
      ],
    },
  };
}

// EI scores a drop ratio under 1 as LOF 0 even when P2 is below Pv (possible only close to boiling upstream).
const outletBelowPvAtLofZero = (res) => res.lof === 0 && res.downstreamPressurePa < res.vapourPressurePa;

// The LOF is a likelihood, not a pass or fail; anything above the first limit is left for the engineer to judge.
const NEEDS_REVIEW = 'INDETERMINATE';

function buildChecks(res) {
  const ratio = res.pressureDropRatio;
  return [
    {
      id: 'T29_PRESSURE_DROP_RATIO', title: 'Flowchart T2-9: (P1 - P2) / delta >= 1',
      status: res.regime === 'NO_CAVITATION_OR_FLASHING' && !outletBelowPvAtLofZero(res) ? 'PASS' : NEEDS_REVIEW,
      observed: ratio === null ? null : Number(ratio.toFixed(6)), limit: ratio === null ? null : 1, message: res.flowchartPath,
    },
    {
      id: 'T29_SBC_TRIGGER', title: 'EI T3.1: SBC assessment when the main-line LOF is 0.3 or more',
      status: res.sbcAssessmentTriggered ? NEEDS_REVIEW : 'PASS', observed: res.lof, limit: 0.3,
      message: res.sbcAssessmentTriggered ? 'Assess the small-bore connections within two supports either side.' : 'Below the EI T3.1 trigger.',
    },
  ];
}

function warningsFor(res, screening, input) {
  const warnings = [screening
    ? { code: 'SCREENING_ONLY_NOT_DESIGN_AUTHORITY', message: 'EI AVIFF T2.9 screening only; design authority remains false.' }
    : { code: 'BENCHMARK_MODE_ONLY', message: 'Benchmark mode.' }];
  if (res.flSource?.startsWith('EI AVIFF')) warnings.push({ code: 'EI_TYPICAL_FL_USED', message: `FL ${res.fl} is the EI typical value for a ${res.valveType} valve; enter the datasheet FL when you have it.` });
  if (res.vapourPressureBasis === 'LIQUID_TABLE') warnings.push({ code: 'PURE_LIQUID_PV', message: 'Pv is for the pure liquid; a mixture (crude, condensate, glycol solution) needs its own Pv.' });
  if (res.vapourPressureBasis !== 'ENTERED' && ![undefined, null, ''].includes(input.vapourPressurePa)) warnings.push({ code: 'ENTERED_PV_NOT_USED', message: `The typed Pv is not used with the ${res.vapourPressureBasis} choice; choose ENTERED to use it.` });
  if (outletBelowPvAtLofZero(res)) warnings.push({ code: 'P2_BELOW_PV_AT_LOF_ZERO', message: 'EI Flowchart T2-9 gives LOF 0 because the drop ratio is under 1, but P2 is below Pv: some liquid still flashes. Review this line by hand.' });
  return warnings;
}

function successResult(res, mode, input) {
  const screening = mode === 'screening';
  return {
    ok: true,
    outputs: {
      lof: res.lof, regime: res.regime, pressureDropRatio: res.pressureDropRatio, deltaPa: res.deltaPa,
      vapourPressurePa: res.vapourPressurePa ?? null, flUsed: res.fl, sbcAssessmentTriggered: res.sbcAssessmentTriggered,
    },
    intermediates: {
      pressureDropPa: res.pressureDropPa, deltaRule: res.deltaRule ?? null, flSource: res.flSource, pvSource: res.pvSource,
      vapourPressureBasis: res.vapourPressureBasis, flowchartPath: res.flowchartPath, extentOfExcitation: res.extentOfExcitation,
      upstreamPressurePa: res.upstreamPressurePa ?? null, downstreamPressurePa: res.downstreamPressurePa ?? null,
    },
    checks: buildChecks(res),
    assessment: {
      outcome: res.regime, disposition: screening ? 'SCREENING' : 'BENCHMARK',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: { applicable: true, limitations: [res.extentOfExcitation] },
    provenance: {
      domainApi: 'calculateT29CavitationFlashing', methodRevision: 'ei-aviff2-t29-v2',
      benchmarkFixture: 'tests/fixtures/cavitation-t29-benchmark-cases.json', validationRecords: 'ValidationRecords/EngineeringCalculations/VIB.CAVITATION.FLASHING',
    },
    evidence: { domainResult: res },
    warnings: warningsFor(res, screening, input),
  };
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError('ENGINEERING_METHOD_NOT_QUALIFIED', 'Cavitation and flashing needs qualificationMode benchmark or screening.', { allowedQualificationModes: ['benchmark', 'screening'], qualificationIssue: 429 })],
      qualification: qualification('screening'),
    };
  }
  const res = calculateT29CavitationFlashing(input);
  if (!res.ok) {
    return {
      ok: false,
      errors: res.errors.map((err) => createEngineeringCalculationError(/_REQUIRED$/u.test(err.code) ? 'INPUT_REQUIRED' : 'INPUT_INVALID', err.message, { domainCode: err.code }, err.field)),
      qualification: qualification(mode),
      evidence: { domainResult: res },
    };
  }
  return successResult(res, mode, input);
}

// No input has a default. The user picks the discontinuity, valve type and Pv basis; FL and Pv come from the
// EI table and the CoolProp liquid table with their sources shown, or from the user.
const absPa = (key, label, extra = {}) => ({ key, label, type: 'number', quantity: 'pressure', canonicalUnit: 'Pa', pressureReference: 'absolute', required: false, ...extra });
const PRESSURE_HELP = 'Needed unless Pv is NOT_KNOWN_EI_B5. Absolute.';
const inputs = Object.freeze([
  { key: 'discontinuityType', label: 'Discrete pressure drop', type: 'enum', values: T29_DISCONTINUITY_TYPES, required: true, help: 'VALVE: delta = FL^2 (P1 - 0.96 Pv). RESTRICTION (orifice, reducer, other): delta = P1 - Pv.' },
  { key: 'valveType', label: 'Valve type (EI T2.9.2 typical FL)', type: 'enum', values: T29_VALVE_TYPES, required: false, help: 'Needed for VALVE. Ball 0.6, Butterfly 0.62, Globe 0.9, Gate 0.6 (EI p. 69). OTHER needs FL from the datasheet.' },
  { key: 'liquidPressureRecoveryFactor', label: 'FL from the valve datasheet (overrides the EI value)', type: 'number', quantity: 'dimensionless', canonicalUnit: null, minExclusive: 0, max: 1, required: false, help: 'Needed for valve type OTHER; blank uses the EI typical value.' },
  { key: 'vapourPressureBasis', label: 'Vapour pressure Pv from', type: 'enum', values: T29_PV_BASES, required: true, help: 'LIQUID_TABLE: pick the liquid and temperature. ENTERED: type Pv. NOT_KNOWN_EI_B5: oil, glycol or condensate with no known Pv scores LOF 1 (EI Appendix B.5).' },
  { key: 'liquid', label: 'Liquid (pure-liquid Pv table)', type: 'enum', values: PV_LIQUID_KEYS, required: false, help: 'Needed for LIQUID_TABLE. CoolProp 8.1.0 saturation pressures; pure liquids only.' },
  { key: 'upstreamTemperatureC', label: 'Upstream liquid temperature', type: 'number', quantity: 'temperature', canonicalUnit: 'C', required: false, help: 'Needed for LIQUID_TABLE.' },
  absPa('vapourPressurePa', 'Vapour pressure Pv (entered)', { minExclusive: 0, help: 'Needed for ENTERED. Absolute.' }),
  absPa('upstreamPressurePa', 'Upstream pressure P1', { minExclusive: 0, help: PRESSURE_HELP }),
  absPa('downstreamPressurePa', 'Downstream pressure P2', { min: 0, help: PRESSURE_HELP }),
  { key: 'tag', label: 'Valve or restriction tag', type: 'string', required: false },
]);

const dim = (key, label) => Object.freeze({ key, label, type: 'number', quantity: 'dimensionless', canonicalUnit: null });
export const VIBRATION_CAVITATION_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: 'VIB.CAVITATION.FLASHING',
  family: 'VIB',
  name: 'Cavitation / Flashing Screening',
  shortName: 'Cavitation & Flashing',
  methodRevision: 'ei-aviff2-t29-v2',
  purpose: 'EI AVIFF 2nd Ed. Module T2.9 (Flowchart T2-9): main-line LOF for cavitation or flashing at a valve or restriction.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: 'EI AVIFF 2nd Edition T2.9 for liquid and multiphase lines, one discrete pressure drop per run.',
    limitations: Object.freeze([
      'Screening only; designAuthority=false.',
      'EI publishes no worked example for T2.9: the benchmarks are hand cases, labelled HAND.',
      'Pure-liquid Pv only from the table; mixtures need an entered Pv or the EI B.5 rule.',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    dim('lof', 'Cavitation / flashing LOF'),
    Object.freeze({ key: 'regime', label: 'Flowchart T2-9 outcome', type: 'string' }),
    dim('pressureDropRatio', 'Drop ratio (P1 - P2) / delta'),
    Object.freeze({ key: 'deltaPa', label: 'Critical pressure drop delta', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' }),
    Object.freeze({ key: 'vapourPressurePa', label: 'Vapour pressure Pv used', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' }),
    dim('flUsed', 'Liquid pressure recovery factor FL used'),
    Object.freeze({ key: 'sbcAssessmentTriggered', label: 'SBC assessment triggered (LOF 0.3 or more)', type: 'boolean' }),
  ]),
  qualificationIssue: 429,
  ui: Object.freeze({
    visible: true,
    productSurface: 'ENGINEERING_CALCULATIONS',
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY: EI AVIFF 2nd Ed. T2.9 (printed p. 69); designAuthority=false.',
  }),
  validateInput,
  calculate,
});
