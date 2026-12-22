import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  T28_OPERATION_CASES,
  calculateT28SurgeMomentum,
} from '../../vibration/transients/index.js';

const SCREENING_REASONS = Object.freeze([
  'CONTROLLED_EI_PDF_T28_RECONCILED_2E_P63_TO_68',
  'EI_D25_D42_PUBLISHED_AND_EIT_L7_L8_L12_ORACLE_PASS',
  'D42_PRINTED_PSURGE_ARITHMETIC_SLIP_EXCLUDED_WITH_REASON',
  'ALL_FOUR_VALVE_OPERATING_CASES_VERIFIED',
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
  const op = String(input.operationCase || '').trim().toUpperCase();
  if (!T28_OPERATION_CASES.includes(op)) {
    errors.push(createEngineeringCalculationError(
      'INPUT_REQUIRED',
      `operationCase must be one of ${T28_OPERATION_CASES.join(', ')}.`,
      {},
      'operationCase',
    ));
  }
  return {
    ok: errors.length === 0,
    errors,
    applicability: {
      applicable: errors.length === 0,
      limitations: [
        'Screening authority bounded to EI AVIFF 2nd Ed. Module T2.8 (printed pp. 63–68); designAuthority=false.',
        'Flowchart T2-7 liquid closure applies to Tclose <= 30 s and Lup <= 100 m; Lup > 100 m or Ptotal > Pdesign triggers detailed surge analysis (LOF=1.0).',
        'Liquid opening requires companion Section T2.9 Cavitation & Flashing screening.',
      ],
    },
  };
}

function buildChecks(res) {
  return [
    {
      id: 'T28_SURGE_MOMENTUM_BRANCH',
      title: 'EI AVIFF T2.8 Governing Transient Gate',
      status: res.lof >= 1.0 ? 'REVIEW' : 'PASS',
      observed: Number((res.lof ?? 0).toFixed(4)),
      limit: 1.0,
      message: `${res.operationCase} evaluated via ${res.branch}.`,
    },
    {
      id: 'T28_SBC_TRIGGER',
      title: 'EI T3.1 SBC Assessment Trigger (LOF >= 0.3)',
      status: res.sbcAssessmentTriggered ? 'REVIEW' : 'PASS',
      observed: res.lof,
      limit: 0.3,
      message: res.sbcAssessmentTriggered ? 'Main-line transient LOF >= 0.3 triggers SBC assessment.' : 'Below SBC trigger threshold.',
    },
  ];
}

function domainOutputs(res) {
  return {
    lof: res.lof,
    operationCase: res.operationCase,
    branch: res.branch,
    peakForceKn: res.peakForceKn ?? res.initialForceKn ?? 0,
    limitForceKn: res.limitForceKn ?? null,
    speedOfSoundMS: res.speedOfSoundMS ?? null,
    closureAdjustedSurgePa: res.closureAdjustedSurgePa ?? null,
    pTotalPa: res.pTotalPa ?? null,
    sbcAssessmentTriggered: res.sbcAssessmentTriggered,
  };
}

function buildSurgeSuccessResult(res, mode) {
  const screening = mode === 'screening';
  const warnings = screening ? [{ code: 'SCREENING_ONLY_NOT_DESIGN_AUTHORITY', message: 'EI AVIFF 2nd Ed. T2.8 screening only; design authority remains false.' }] : [];
  if (res.cavitationFlashingAssessmentRequired) {
    warnings.push({ code: 'COMPANION_T29_CAVITATION_REQUIRED', message: 'Per EI T2.8.1.2, evaluate Section T2.9 Cavitation & Flashing for liquid valve opening.' });
  }
  return {
    ok: true,
    outputs: domainOutputs(res),
    intermediates: {
      psi: res.psi ?? null, theta: res.theta ?? null, velocityMS: res.velocityMS ?? null,
      initialPressureSurgePa: res.initialPressureSurgePa ?? null, initialForceKn: res.initialForceKn ?? null,
      phi: res.phi ?? null, omega: res.omega ?? null, closureAdjustedSurgePa: res.closureAdjustedSurgePa ?? null,
      pTotalPa: res.pTotalPa ?? null, extentOfExcitation: res.extentOfExcitation,
      suddenClosureThresholdS: res.suddenClosureThresholdS ?? null,
      suddenClosureApplied: res.suddenClosureApplied ?? false, joukowskyCapped: res.joukowskyCapped ?? false,
    },
    checks: buildChecks(res),
    assessment: {
      outcome: res.branch, disposition: screening ? 'SCREENING' : 'BENCHMARK',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: {
      applicable: true,
      limitations: [screening ? 'Bounded EI T2.8 screening authority only (designAuthority=false).' : 'Benchmark mode only.', res.extentOfExcitation],
    },
    provenance: {
      domainApi: 'calculateT28SurgeMomentum', methodRevision: 'ei-aviff2-t28-v1',
      benchmarkFixture: 'tests/fixtures/surge-t28-benchmark-cases.json', validationRecords: 'ValidationRecords/EngineeringCalculations/VIB.SURGE.MOMENTUM',
    },
    evidence: { domainResult: res },
    warnings,
  };
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError(
        'ENGINEERING_METHOD_NOT_QUALIFIED',
        'Surge & Momentum execution requires explicit qualificationMode=benchmark or qualificationMode=screening.',
        { allowedQualificationModes: ['benchmark', 'screening'], qualificationIssue: 564 },
      )],
      qualification: qualification('screening'),
    };
  }
  const res = calculateT28SurgeMomentum(input);
  if (!res.ok) {
    return {
      ok: false,
      errors: res.errors.map((err) => createEngineeringCalculationError('INPUT_INVALID', err.message, { domainCode: err.code })),
      qualification: qualification(mode),
      evidence: { domainResult: res },
    };
  }
  return buildSurgeSuccessResult(res, mode);
}

// No input has a default: every value comes from the user, a basis pick (with its source) or a benchmark load.
const length = (key, label, extra = {}) => ({ key, label, type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0, ...extra });
const inputs = Object.freeze([
  { key: 'operationCase', label: 'Transient scenario', type: 'enum', values: T28_OPERATION_CASES, required: true },
  length('outsideDiameterMm', 'Outside diameter Dext'),
  length('insideDiameterMm', 'Inside diameter Dint', { help: 'Leave blank to use Dext - 2T.' }),
  length('wallThicknessMm', 'Wall thickness T'),
  length('schedule40ThicknessMm', 'Schedule 40 wall thickness of the same size T_sch40'),
  { key: 'supportStiffness', label: 'Support arrangement (EI T2-1)', type: 'enum', values: ['STIFF', 'MEDIUM_STIFF', 'MEDIUM', 'FLEXIBLE'] },
  { key: 'massFlowKgS', label: 'Mass flow rate W', type: 'number', quantity: 'mass_flow', canonicalUnit: 'kg/s', minExclusive: 0 },
  { key: 'densityKgM3', label: 'Fluid density rho', type: 'number', quantity: 'density', canonicalUnit: 'kg/m3', minExclusive: 0 },
  { key: 'velocityMS', label: 'Steady fluid velocity v', type: 'number', quantity: 'velocity', canonicalUnit: 'm/s', minExclusive: 0, help: 'Leave blank to derive v from W, rho and Dint.' },
  { key: 'upstreamPressurePa', label: 'Upstream static pressure P1', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa', pressureReference: 'absolute', minExclusive: 0 },
  { key: 'bulkModulusPa', label: 'Fluid bulk modulus K', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa', minExclusive: 0 },
  { key: 'youngsModulusPa', label: "Pipe material Young's modulus Eml", type: 'number', quantity: 'pressure', canonicalUnit: 'Pa', minExclusive: 0 },
  { key: 'upstreamLengthM', label: 'Upstream length to first large volume Lup', type: 'number', quantity: 'length', canonicalUnit: 'm', minExclusive: 0 },
  { key: 'closureTimeS', label: 'Valve closure time Tclose', type: 'number', quantity: 'time', canonicalUnit: 's', minExclusive: 0 },
  { key: 'valveType', label: 'Closure valve type', type: 'enum', values: ['FULL_BORE_BALL', 'REDUCED_BORE_BALL', 'BUTTERFLY', 'GLOBE', 'GATE', 'UNKNOWN'], required: false },
  { key: 'assumeUnknownValveDefaults', label: 'Use the EI unknown-valve rule (Globe, 1 s per inch)', type: 'boolean', required: false },
  { key: 'isDownstreamOfPump', label: 'Valve is downstream of a pump', type: 'boolean', required: false },
  { key: 'pumpShutInPressurePa', label: 'Pump shut-in pressure', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa', pressureReference: 'absolute', min: 0 },
  { key: 'designPressurePa', label: 'Piping design pressure', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa', pressureReference: 'absolute', minExclusive: 0 },
  { key: 'gamma', label: 'Gas ratio of specific heats gamma (Cp/Cv)', type: 'number', quantity: 'dimensionless', canonicalUnit: null, minExclusive: 1 },
  { key: 'gasConstantJPerKmolK', label: 'Universal gas constant R (J/(kmol K))', type: 'number', quantity: 'dimensionless', canonicalUnit: null, minExclusive: 0, required: false, help: 'Physical constant; blank uses 8314 J/(kmol K) as in EI D.2.5.' },
  { key: 'upstreamTemperatureK', label: 'Upstream gas temperature Te', type: 'number', quantity: 'temperature', canonicalUnit: 'K', minExclusive: 0 },
  { key: 'molecularWeightKgPerKmol', label: 'Gas molecular weight Mw (kg/kmol)', type: 'number', quantity: 'dimensionless', canonicalUnit: null, minExclusive: 0 },
  { key: 'staticPressureDropPa', label: 'Static pressure drop across the valve dP', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa', minExclusive: 0 },
]);

export const VIBRATION_SURGE_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: 'VIB.SURGE.MOMENTUM',
  family: 'VIB',
  name: 'Surge / Momentum Load Screening',
  shortName: 'Surge & Momentum',
  methodRevision: 'ei-aviff2-t28-v1',
  purpose: 'Execute EI AVIFF 2nd Ed. Module T2.8 (Flowcharts T2-6, T2-7, T2-8) screening across Dry Gas Opening/Closure and Liquid Closure/Opening.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: 'Bounded EI AVIFF 2nd Edition Section T2.8 fast-acting valve surge & momentum change screening.',
    limitations: Object.freeze([
      'Bounded screening authority only; designAuthority=false.',
      'Liquid valve closure applies only for Tclose <= 30 s and Lup <= 100 m.',
      'Liquid opening requires companion Section T2.9 Cavitation & Flashing check.',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    Object.freeze({ key: 'lof', label: 'Surge / Momentum LOF', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'operationCase', label: 'Transient Case', type: 'string' }),
    Object.freeze({ key: 'branch', label: 'Flowchart Decision Branch', type: 'string' }),
    Object.freeze({ key: 'peakForceKn', label: 'Peak Dynamic Force Fmax (kN)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'limitForceKn', label: 'Limit Force Flim (kN)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'speedOfSoundMS', label: 'Acoustic Wave Speed c (m/s)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'closureAdjustedSurgePa', label: 'Closure Surge Psurge', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' }),
    Object.freeze({ key: 'sbcAssessmentTriggered', label: 'SBC Triggered (LOF >= 0.3)', type: 'boolean' }),
  ]),
  qualificationIssue: 564,
  ui: Object.freeze({
    visible: true,
    productSurface: 'VIBRATION_SURGE_WORKSPACE',
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY — EI AVIFF 2nd Ed. Module T2.8 (pp. 63–68); designAuthority=false.',
  }),
  validateInput,
  calculate,
});
