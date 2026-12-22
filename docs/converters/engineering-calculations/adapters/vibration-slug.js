import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { SLUG_MODES, calculateSlugTimeHistory } from '../../vibration/slug/index.js';

const SCREENING_REASONS = Object.freeze([
  'SLUGFLOW_MASTER_REVA_LONG_AND_SHORT_SLUG_PASS',
  'ITHACA_SINGLE_ELBOW_PASS',
  'SDOF_DLF_MATCHES_CLOSED_FORM_STEP_AND_RAMP',
  'EI_AVIFF_T1_SLUG_FLOW_NEEDS_SPECIALIST_FOLLOW_UP',
  'DESIGN_AUTHORITY_FALSE',
]);

const MODE_FIELDS = Object.freeze({
  TRAVELING_WAVE_THA: Object.freeze(['initialSlugVelocityMS', 'baseOutsideDiameterMm', 'baseWallThicknessMm', 'slugDensityKgM3', 'slugLengthM', 'bends']),
  SINGLE_ELBOW_MOMENTUM: Object.freeze(['densityKgM3', 'insideDiameterMm', 'velocityMS', 'elbowAngleDeg', 'dynamicFactor']),
});

const blank = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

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
  const mode = String(input.mode ?? '').trim().toUpperCase();
  if (!SLUG_MODES.includes(mode)) {
    errors.push(createEngineeringCalculationError('INPUT_REQUIRED', `Choose the method: ${SLUG_MODES.join(' or ')}.`, {}, 'mode'));
  } else {
    for (const key of MODE_FIELDS[mode]) {
      if (blank(input[key])) errors.push(createEngineeringCalculationError('INPUT_REQUIRED', `${key} is required for ${mode}.`, {}, key));
    }
    if (mode === 'TRAVELING_WAVE_THA' && !blank(input.naturalFrequencyHz) && blank(input.dampingRatio)) {
      errors.push(createEngineeringCalculationError('INPUT_REQUIRED', 'Enter the damping ratio for the natural frequency check (0 for undamped).', {}, 'dampingRatio'));
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    applicability: {
      applicable: errors.length === 0,
      limitations: [
        'Slug loads for a time-history analysis; no stress check and no design authority.',
        'One slug density along the line; velocity and slug length follow continuity at each bend size.',
        'EI AVIFF Table T1-1 sends sustained slugging to a specialist or a detailed time-history analysis.',
      ],
    },
  };
}

function domainOutputs(res) {
  const elbow = res.mode === 'SINGLE_ELBOW_MOMENTUM';
  return {
    mode: res.mode,
    maxTotalForceKn: elbow ? res.resultantKn : res.maxTotalForceKn,
    fxKn: elbow ? res.fxKn : null,
    fyKn: elbow ? res.fyKn : null,
    totalDurationMs: elbow ? null : res.totalDurationMs,
    bendCount: elbow ? 1 : res.bends.length,
    dlfMax: res.sdofEnvelope?.dlfMax ?? null,
    dlfBendNo: res.sdofEnvelope?.bendNo ?? null,
    dlfRegime: res.sdofEnvelope?.regime ?? null,
  };
}

// No pass or fail: the calc produces loads for a time-history model, so its one check reports
// whether the natural frequency check was run.
function buildChecks(res) {
  const env = res.sdofEnvelope;
  return [{
    id: 'SLUG_SDOF_DLF',
    title: 'Dynamic load factor at the governing bend',
    status: env ? 'NOT_APPLICABLE' : 'NOT_EVALUATED',
    observed: env ? env.dlfMax : null,
    message: env
      ? `DLF ${env.dlfMax.toFixed(3)} at bend ${env.bendNo}, td/Tn ${env.ratioTdToTn.toFixed(3)}. Informative; the time-history model governs.`
      : 'No natural frequency entered, so no DLF.',
  }];
}

function warningsFor(res, screening) {
  const warnings = [screening
    ? { code: 'SCREENING_ONLY_NOT_DESIGN_AUTHORITY', message: 'Slug loads only; check stresses in the time-history model.' }
    : { code: 'BENCHMARK_MODE_ONLY', message: 'Benchmark mode.' }];
  if (res.shortSlugBends?.length) {
    warnings.push({ code: 'SLUG_SHORTER_THAN_BEND_ARC', message: `Slug is shorter than the bend arc at bend(s) ${res.shortSlugBends.join(', ')}: plateau set to 0 and full force kept (conservative).` });
  }
  return warnings;
}

function buildSlugSuccessResult(res, mode) {
  const screening = mode === 'screening';
  return {
    ok: true,
    outputs: domainOutputs(res),
    intermediates: {
      baseCsaMm2: res.baseCsaMm2 ?? null, bends: res.bends ?? null, sdofEnvelope: res.sdofEnvelope ?? null,
      caesarExportRows: res.caesarExportRows ?? [], areaM2: res.areaM2 ?? null, ka: res.ka ?? null, kp: res.kp ?? null,
    },
    checks: buildChecks(res),
    assessment: {
      outcome: res.mode, disposition: screening ? 'SCREENING' : 'BENCHMARK',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: { applicable: true, limitations: ['Load the time-history force table into the piping model for the stress check.'] },
    provenance: {
      domainApi: 'calculateSlugTimeHistory', methodRevision: 'slug-tha-reva-v2',
      benchmarkFixture: 'tests/fixtures/slug-benchmark-cases.json', validationRecords: 'ValidationRecords/EngineeringCalculations/VIB.SLUG.TIME_HISTORY',
    },
    evidence: { domainResult: res },
    warnings: warningsFor(res, screening),
  };
}

function toDomainInput(input) {
  const mode = String(input.mode).trim().toUpperCase();
  if (mode !== 'SINGLE_ELBOW_MOMENTUM') return { ...input, mode };
  return { ...input, mode, insideDiameterM: Number(input.insideDiameterMm) / 1000 };
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError(
        'ENGINEERING_METHOD_NOT_QUALIFIED',
        'Slug loads need qualificationMode benchmark or screening.',
        { allowedQualificationModes: ['benchmark', 'screening'], qualificationIssue: 429 },
      )],
      qualification: qualification('screening'),
    };
  }
  const res = calculateSlugTimeHistory(toDomainInput(input));
  if (!res.ok) {
    return {
      ok: false,
      errors: res.errors.map((err) => createEngineeringCalculationError(
        String(err.code).endsWith('_REQUIRED') ? 'INPUT_REQUIRED' : 'INPUT_INVALID', err.message, { domainCode: err.code },
      )),
      qualification: qualification(mode),
      evidence: { domainResult: res },
    };
  }
  return buildSlugSuccessResult(res, mode);
}

// No input has a default: every value comes from the user, a pipe-size pick (with its source) or a benchmark load.
const num = (key, label, quantity, canonicalUnit, extra = {}) => ({ key, label, type: 'number', quantity, canonicalUnit, required: false, ...extra });
const inputs = Object.freeze([
  { key: 'mode', label: 'Method', type: 'enum', values: SLUG_MODES, required: true },
  num('initialSlugVelocityMS', 'Slug velocity at the base size V', 'velocity', 'm/s', { minExclusive: 0 }),
  num('baseOutsideDiameterMm', 'Base pipe outside diameter', 'length', 'mm', { minExclusive: 0 }),
  num('baseWallThicknessMm', 'Base pipe wall thickness', 'length', 'mm', { minExclusive: 0 }),
  num('slugDensityKgM3', 'Slug density', 'density', 'kg/m3', { minExclusive: 0 }),
  num('slugLengthM', 'Slug length at the base size L', 'length', 'm', { minExclusive: 0 }),
  { key: 'bends', label: 'Bends in flow order', type: 'array', required: false },
  num('naturalFrequencyHz', 'Natural frequency of the span at the bend (optional)', 'frequency', 'Hz', { minExclusive: 0 }),
  num('dampingRatio', 'Damping ratio (needed with a natural frequency)', 'dimensionless', null, { min: 0, maxExclusive: 0.5 }),
  num('densityKgM3', 'Slug density at the elbow', 'density', 'kg/m3', { minExclusive: 0 }),
  num('insideDiameterMm', 'Elbow bore', 'length', 'mm', { minExclusive: 0 }),
  num('velocityMS', 'Slug velocity at the elbow', 'velocity', 'm/s', { minExclusive: 0 }),
  num('elbowAngleDeg', 'Elbow angle (deg)', 'dimensionless', null, { minExclusive: 0, max: 180 }),
  num('dynamicFactor', 'Dynamic load factor on the elbow force', 'dimensionless', null, { minExclusive: 0 }),
]);

const force = (key, label) => Object.freeze({ key, label, type: 'number', quantity: 'force', canonicalUnit: 'kN' });
export const VIBRATION_SLUG_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: 'VIB.SLUG.TIME_HISTORY',
  family: 'VIB',
  name: 'Slug Load / Time-History Assessment',
  shortName: 'Slug loads',
  methodRevision: 'slug-tha-reva-v2',
  purpose: 'Slug force pulses at each bend for a time-history model, a single-elbow slug force, and an optional dynamic load factor.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: 'Slug momentum loads at bends (Slugflow time history master Rev A and ITHACA slug loads workbook forms).',
    limitations: Object.freeze([
      'Loads only; designAuthority=false.',
      'Slug length, density and velocity come from a multiphase flow study (for example OLGA).',
      'Load the force table into the piping time-history analysis for stresses.',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    force('maxTotalForceKn', 'Largest bend force'),
    force('fxKn', 'Elbow force along the inlet Fx'),
    force('fyKn', 'Elbow force across the inlet Fy'),
    Object.freeze({ key: 'totalDurationMs', label: 'Length of the load train', type: 'number', quantity: 'time', canonicalUnit: 'ms' }),
    Object.freeze({ key: 'bendCount', label: 'Bends', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'dlfMax', label: 'Dynamic load factor (governing bend)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'dlfRegime', label: 'Response regime', type: 'string' }),
  ]),
  qualificationIssue: 429,
  ui: Object.freeze({
    visible: true,
    productSurface: 'VIBRATION_SLUG_WORKSPACE',
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY: slug loads for a time-history model; designAuthority=false.',
  }),
  validateInput,
  calculate,
});
