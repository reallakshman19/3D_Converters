import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import {
  T29_PRESSURE_DROP_SOURCES,
  calculateT29CavitationFlashing,
} from '../../vibration/cavitation/t29-method.js';
import { listT29ValveTypes } from '../../vibration/masters/ei-aviff-t29-qualified.js';

const SCREENING_REASONS = Object.freeze([
  'CONTROLLED_EI_PDF_T29_RECONCILED_2E_P69',
  'FLOWCHART_T2_9_BRANCHES_AND_EQUALITIES_VERIFIED',
  'VERIDIAN_EIT_LINE12_REPLAY_PASS',
  'UNKNOWN_VALVE_AND_GAUGE_NO_ATM_FAIL_CLOSED',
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

const GAUGE_UNITS = new Set(['barg', 'psig', 'kpag']);

function validatePressureFields(input, errors, resolvedInputs) {
  const unitLower = String(input.pressureUnit || 'bara').trim().toLowerCase();
  const isGauge = GAUGE_UNITS.has(unitLower);
  if (isGauge && !(Number(input.atmosphericPressure) > 0)) {
    errors.push(createEngineeringCalculationError('T29_GAUGE_REQUIRES_ATM_REF', `Gauge unit "${input.pressureUnit}" requires positive atmosphericPressure.`, {}, 'atmosphericPressure'));
  }
  for (const field of ['upstreamPressure', 'downstreamPressure', 'vapourPressure']) {
    const resUnit = String(resolvedInputs?.[field]?.unit || 'bara').trim().toLowerCase();
    if (input.pressureUnit && unitLower !== 'bara' && resUnit !== 'bara') {
      errors.push(createEngineeringCalculationError('T29_CONFLICTING_UNIT_SPEC', `Cannot combine inputUnits.${field} ("${resolvedInputs[field].unit}") with pressureUnit ("${input.pressureUnit}").`, {}, field));
    }
    const val = input[field];
    if (val === undefined || val === null || val === '') {
      errors.push(createEngineeringCalculationError('INPUT_REQUIRED', `${field} is required.`, {}, field));
    } else if (!isGauge && ((field === 'downstreamPressure' && Number(val) < 0) || (field !== 'downstreamPressure' && Number(val) <= 0))) {
      errors.push(createEngineeringCalculationError('INPUT_INVALID', `${field} must be positive in absolute units.`, {}, field));
    }
  }
}

function validateInput(input = {}, runtime = {}) {
  const errors = [];
  const src = String(input.pressureDropSource || 'VALVE').trim().toUpperCase();
  if (!T29_PRESSURE_DROP_SOURCES.includes(src)) {
    errors.push(createEngineeringCalculationError('INPUT_INVALID', 'pressureDropSource must be VALVE or RESTRICTION.', {}, 'pressureDropSource'));
  }
  validatePressureFields(input, errors, runtime?.resolvedInputs);
  if (src === 'VALVE' && !input.valveType && input.projectFL === undefined) {
    errors.push(createEngineeringCalculationError('INPUT_REQUIRED', 'Valve source requires explicit valveType (Ball, Butterfly, Globe, Gate) or projectFL.', {}, 'valveType'));
  }
  return {
    ok: errors.length === 0,
    errors,
    applicability: {
      applicable: errors.length === 0,
      limitations: [
        'Screening authority bounded to EI AVIFF 2nd Ed. Module T2.9 (printed p.69); designAuthority=false.',
        'Unknown valve types never fall back to generic FL; supply explicit Ball/Butterfly/Globe/Gate or projectFL.',
        'Gauge pressures require explicit atmosphericPressure reference; absolute basis required.',
      ],
    },
  };
}

function domainOutputs(res) {
  return {
    lof: res.lof,
    regime: res.regime,
    pressureDropRatio: res.pressureDropRatio,
    deltaPa: res.deltaPa,
    flUsed: res.fl,
    sbcAssessmentTriggered: res.sbcAssessmentTriggered,
  };
}

function buildChecks(res) {
  return [
    {
      id: 'T29_INCEPTION_CRITERION',
      title: 'Flowchart T2-9 Pressure Drop Ratio ((P1 - P2) / delta >= 1)',
      status: res.regime === 'NO_CAVITATION_OR_FLASHING' ? 'PASS' : 'REVIEW',
      observed: Number(res.pressureDropRatio.toFixed(6)),
      limit: 1.0,
      message: res.flowchartPath,
    },
    {
      id: 'T29_SBC_SCREEN_TRIGGER',
      title: 'EI T3.1 SBC Assessment Trigger (LOF >= 0.3)',
      status: res.sbcAssessmentTriggered ? 'REVIEW' : 'PASS',
      observed: res.lof,
      limit: 0.3,
      message: res.sbcAssessmentTriggered ? 'Main-line LOF >= 0.3 triggers SBC assessment along +/-2 supports.' : 'Below EI T3.1 SBC trigger threshold.',
    },
  ];
}

function buildCavitationSuccessResult(result, mode) {
  const screening = mode === 'screening';
  return {
    ok: true,
    outputs: domainOutputs(result),
    intermediates: {
      upstreamPressurePa: result.upstreamPressurePa, downstreamPressurePa: result.downstreamPressurePa,
      vapourPressurePa: result.vapourPressurePa, pressureDropPa: result.pressureDropPa,
      deltaPa: result.deltaPa, pressureDropRatio: result.pressureDropRatio,
      flSource: result.flSource, flowchartPath: result.flowchartPath, extentOfExcitation: result.extentOfExcitation,
    },
    checks: buildChecks(result),
    assessment: {
      outcome: result.regime, disposition: screening ? 'SCREENING' : 'BENCHMARK',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: {
      applicable: true,
      limitations: [screening ? 'Bounded EI T2.9 screening authority only (designAuthority=false).' : 'Benchmark mode only.', result.extentOfExcitation],
    },
    provenance: {
      domainApi: 'calculateT29CavitationFlashing', methodRevision: 'ei-aviff2-t29-v1',
      reconciliationReceipt: 'ValidationRecords/VibrationMasters/ei-aviff-t29-controlled-pdf-reconciliation-v1.json',
    },
    evidence: { domainResult: result },
    warnings: screening ? [{
      code: 'SCREENING_ONLY_NOT_DESIGN_AUTHORITY',
      message: 'EI AVIFF 2nd Ed. T2.9 screening only; design authority remains false.',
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
        'Cavitation & Flashing execution requires explicit qualificationMode=benchmark or qualificationMode=screening.',
        { allowedQualificationModes: ['benchmark', 'screening'], qualificationIssue: 545 },
      )],
      qualification: qualification('screening'),
    };
  }
  const result = calculateT29CavitationFlashing(input);
  if (!result.ok) {
    return {
      ok: false,
      errors: result.errors.map((err) => createEngineeringCalculationError('INPUT_INVALID', err.message, { domainCode: err.code })),
      qualification: qualification(mode),
      evidence: { domainResult: result },
    };
  }
  return buildCavitationSuccessResult(result, mode);
}

const inputs = Object.freeze([
  { key: 'pressureDropSource', label: 'Discontinuity type', type: 'enum', values: T29_PRESSURE_DROP_SOURCES, default: 'VALVE' },
  { key: 'valveType', label: 'Valve type (EI T2.9.2 FL)', type: 'enum', values: listT29ValveTypes(), default: 'Globe' },
  { key: 'projectFL', label: 'Explicit FL override (0 < FL <= 1)', type: 'number', quantity: 'dimensionless', canonicalUnit: null, minExclusive: 0, max: 1 },
  { key: 'upstreamPressure', label: 'Upstream pressure P1', type: 'number', quantity: 'pressure', canonicalUnit: 'bara', required: true },
  { key: 'downstreamPressure', label: 'Downstream pressure P2', type: 'number', quantity: 'pressure', canonicalUnit: 'bara', required: true },
  { key: 'vapourPressure', label: 'Liquid vapour pressure Pv', type: 'number', quantity: 'pressure', canonicalUnit: 'bara', required: true },
  { key: 'pressureUnit', label: 'Pressure unit override (e.g. barg)', type: 'string' },
  { key: 'atmosphericPressure', label: 'Atmospheric reference (when gauge unit used)', type: 'number', quantity: 'pressure', canonicalUnit: 'bara', minExclusive: 0 },
]);

export const VIBRATION_CAVITATION_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: 'VIB.CAVITATION.FLASHING',
  family: 'VIB',
  name: 'Cavitation / Flashing Screening',
  shortName: 'Cavitation & Flashing',
  methodRevision: 'ei-aviff2-t29-v1',
  purpose: 'Execute qualified EI AVIFF 2nd Ed. Module T2.9 (Flowchart T2-9) cavitation and flashing screening across valves and discrete restrictions.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  applicability: Object.freeze({
    description: 'Bounded EI AVIFF 2nd Edition Section T2.9 screening for liquid/multiphase valve and discrete restriction pressure drops.',
    limitations: Object.freeze([
      'Bounded screening authority only; designAuthority=false.',
      'Apply LOF up to two partial/full supports upstream and downstream (excluding spring/constant supports).',
      'Unknown valve types fail closed instead of inheriting generic recovery factors.',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    Object.freeze({ key: 'lof', label: 'Cavitation / Flashing LOF', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'regime', label: 'Flowchart T2-9 Regime', type: 'string' }),
    Object.freeze({ key: 'pressureDropRatio', label: 'Drop Ratio (P1 - P2) / delta', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'deltaPa', label: 'Critical Pressure-Drop Capacity delta', type: 'number', quantity: 'pressure', canonicalUnit: 'Pa' }),
    Object.freeze({ key: 'flUsed', label: 'Liquid Recovery Factor FL', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'sbcAssessmentTriggered', label: 'SBC Assessment Triggered (LOF >= 0.3)', type: 'boolean' }),
  ]),
  qualificationIssue: 545,
  ui: Object.freeze({
    visible: true,
    productSurface: 'VIBRATION_CAVITATION_WORKSPACE',
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    warning: 'SCREENING ONLY — EI AVIFF 2nd Ed. Module T2.9 (printed p.69); designAuthority=false.',
  }),
  validateInput,
  calculate,
});
