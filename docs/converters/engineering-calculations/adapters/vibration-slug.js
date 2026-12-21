import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { SLUG_MODES, calculateSlugTimeHistory } from '../../vibration/slug/index.js';

const SCREENING_REASONS = Object.freeze([
  'SLUGFLOW_MASTER_REVA_LONG_SHORT_7_BENDS_PASS',
  'ITHACA_SINGLE_ELBOW_MOMENTUM_PARITY_PASS',
  'CAESAR_II_SDOF_TRAPEZOIDAL_DLF_VERIFIED',
  'EI_AVIFF_T1_SPECIALIST_SLUG_FLOW_BOUNDED_SCREENING',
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
  const mode = String(input.mode || (Array.isArray(input.bends) ? 'TRAVELING_WAVE_THA' : 'SINGLE_ELBOW_MOMENTUM')).trim().toUpperCase();
  if (!SLUG_MODES.includes(mode)) {
    errors.push(createEngineeringCalculationError('INPUT_INVALID', `mode must be one of ${SLUG_MODES.join(', ')}.`, {}, 'mode'));
  }
  if (mode === 'TRAVELING_WAVE_THA' && (!Array.isArray(input.bends) || input.bends.length === 0)) {
    errors.push(createEngineeringCalculationError('INPUT_REQUIRED', 'TRAVELING_WAVE_THA requires non-empty bends[] geometry.', {}, 'bends'));
  }
  return {
    ok: errors.length === 0,
    errors,
    applicability: {
      applicable: errors.length === 0,
      limitations: [
        'Bounded slug momentum / CAESAR II time-history pulse screening only; designAuthority=false.',
        'Traveling-wave generator assumes constant slug density across bends with continuity velocity V * A0 / Ai.',
        'EI AVIFF Table T1-1 Item 9 recommends specialist follow-up / detailed THA for sustained slugging.',
      ],
    },
  };
}

function domainOutputs(res) {
  if (res.mode === 'SINGLE_ELBOW_MOMENTUM') {
    return {
      mode: res.mode,
      maxTotalForceKn: res.resultantKn,
      maxTotalForceN: res.resultantKn * 1000,
      totalDurationMs: null,
      bendCount: 1,
      dlfMax: res.dynamicFactor,
      dlfRegime: 'STATIC_ELBOW_DLF',
      fxKn: res.fxKn,
      fyKn: res.fyKn,
    };
  }
  return {
    mode: res.mode,
    maxTotalForceKn: res.maxTotalForceKn,
    maxTotalForceN: res.maxTotalForceN,
    totalDurationMs: res.totalDurationMs,
    bendCount: res.bends.length,
    dlfMax: res.sdofEnvelope?.dlfMax ?? null,
    dlfRegime: res.sdofEnvelope?.regime ?? 'NOT_EVALUATED',
    fxKn: null,
    fyKn: null,
  };
}

function buildChecks(res) {
  const fKn = res.maxTotalForceKn ?? res.resultantKn ?? 0;
  return [
    {
      id: 'SLUG_PULSE_FORCE_LEVEL',
      title: 'Peak Unbalanced Slug Force (kN)',
      status: fKn >= 5.0 ? 'REVIEW' : 'PASS',
      observed: Number(fKn.toFixed(3)),
      limit: 5.0,
      message: `${res.mode} peak force ${fKn.toFixed(3)} kN (${res.bends?.length ?? 1} bend(s)).`,
    },
  ];
}

function buildSlugSuccessResult(res, mode) {
  const screening = mode === 'screening';
  return {
    ok: true,
    outputs: domainOutputs(res),
    intermediates: {
      baseCsaMm2: res.baseCsaMm2 ?? null, bends: res.bends ?? null,
      sdofEnvelope: res.sdofEnvelope ?? null, caesarExportRows: res.caesarExportRows ?? [],
      ka: res.ka ?? null, kp: res.kp ?? null,
    },
    checks: buildChecks(res),
    assessment: {
      outcome: res.mode, disposition: screening ? 'SCREENING' : 'BENCHMARK',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: {
      applicable: true,
      limitations: [
        screening ? 'Bounded slug THA pulse generation & SDOF screening only (designAuthority=false).' : 'Benchmark mode only.',
        'Per EI AVIFF T1-1 Item 9, export time-history force table into full piping FEA/CAESAR II dynamic modal solver.',
      ],
    },
    provenance: {
      domainApi: 'calculateSlugTimeHistory', methodRevision: 'slug-tha-revA-caesar-v1',
      benchmarkSuite: 'Benchmarks/VibrationSlug/slug-tha-benchmarks-v1.json',
    },
    evidence: { domainResult: res },
    warnings: screening ? [{
      code: 'SCREENING_ONLY_NOT_DESIGN_AUTHORITY',
      message: 'Slug Load THA pulse & SDOF screening only; verify final stresses in CAESAR II Time-History Analysis.',
    }] : [{ code: 'BENCHMARK_MODE_ONLY', message: 'Benchmark execution mode.' }],
  };
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError(
        'ENGINEERING_METHOD_NOT_QUALIFIED',
        'Slug Load Time History requires explicit qualificationMode=benchmark or qualificationMode=screening.',
        { allowedQualificationModes: ['benchmark', 'screening'], qualificationIssue: 429 },
      )],
      qualification: qualification('screening'),
    };
  }
  const res = calculateSlugTimeHistory(input);
  if (!res.ok) {
    return {
      ok: false,
      errors: res.errors.map((err) => createEngineeringCalculationError('INPUT_INVALID', err.message, { domainCode: err.code })),
      qualification: qualification(mode),
      evidence: { domainResult: res },
    };
  }
  return buildSlugSuccessResult(res, mode);
}

const inputs = Object.freeze([
  { key: 'mode', label: 'Calculation mode', type: 'enum', values: SLUG_MODES, default: 'TRAVELING_WAVE_THA' },
  { key: 'initialSlugVelocityMS', label: 'Slug velocity V (m/s)', type: 'number', quantity: 'dimensionless', canonicalUnit: null, default: 86.9 },
  { key: 'baseOutsideDiameterMm', label: 'Base pipe OD (mm)', type: 'number', quantity: 'length', canonicalUnit: 'mm', default: 219.1 },
  { key: 'baseWallThicknessMm', label: 'Base pipe wall thickness (mm)', type: 'number', quantity: 'length', canonicalUnit: 'mm', default: 8.18 },
  { key: 'slugDensityKgM3', label: 'Slug mixture density (kg/m^3)', type: 'number', quantity: 'dimensionless', canonicalUnit: null, default: 33.3 },
  { key: 'slugLengthM', label: 'Slug length L (m)', type: 'number', quantity: 'length', canonicalUnit: 'm', default: 100 },
  { key: 'naturalFrequencyHz', label: 'Pipe span natural frequency fn (Hz)', type: 'number', quantity: 'dimensionless', canonicalUnit: null, default: 14 },
  { key: 'dampingRatio', label: 'SDOF damping ratio zeta', type: 'number', quantity: 'dimensionless', canonicalUnit: null, min: 0, maxExclusive: 0.5 },
  { key: 'bends', label: 'Traveling-wave bend array (JSON)', type: 'array' },
  { key: 'densityKgM3', label: 'Single-elbow density (kg/m^3)', type: 'number', quantity: 'dimensionless', canonicalUnit: null },
  { key: 'insideDiameterM', label: 'Single-elbow ID (m)', type: 'number', quantity: 'length', canonicalUnit: 'm' },
  { key: 'velocityMS', label: 'Single-elbow velocity (m/s)', type: 'number', quantity: 'dimensionless', canonicalUnit: null },
  { key: 'elbowAngleDeg', label: 'Single-elbow bend angle (deg)', type: 'number', quantity: 'dimensionless', canonicalUnit: null },
  { key: 'dynamicFactor', label: 'Single-elbow dynamic factor (DLF)', type: 'number', quantity: 'dimensionless', canonicalUnit: null, default: 2.0 },
]);

export const VIBRATION_SLUG_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: 'VIB.SLUG.TIME_HISTORY',
  family: 'VIB',
  name: 'Slug Load / Time-History Assessment',
  shortName: 'Slug Load THA',
  methodRevision: 'slug-tha-revA-caesar-v1',
  purpose: 'Generate multi-bend trapezoidal slug time-history pulses, single-elbow momentum forces, and CAESAR II SDOF dynamic load factors.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: 'Bounded slug impulse-momentum screening and CAESAR II time-history force-profile export (ITHACA / Slugflow Master Rev A).',
    limitations: Object.freeze([
      'Bounded screening authority only; designAuthority=false.',
      'Requires verified multiphase slug length/density from transient multiphase simulation (e.g. OLGA).',
      'Import generated CSV time-history pulses into CAESAR II THA for modal structural stress verification.',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    Object.freeze({ key: 'maxTotalForceKn', label: 'Peak Slug Resultant Force (kN)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'totalDurationMs', label: 'Wave Train Span (ms)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'bendCount', label: 'Evaluated Bends', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'dlfMax', label: 'SDOF Trapezoidal DLF', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'dlfRegime', label: 'Dynamic Response Regime', type: 'string' }),
  ]),
  qualificationIssue: 429,
  ui: Object.freeze({
    visible: true,
    productSurface: 'VIBRATION_SLUG_WORKSPACE',
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY — Export CAESAR II THA pulses for structural stress verification; designAuthority=false.',
  }),
  validateInput,
  calculate,
});
