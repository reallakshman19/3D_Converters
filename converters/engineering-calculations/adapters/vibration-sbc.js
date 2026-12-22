import {
  ENGINEERING_CALCULATION_CONTRACT_VERSION,
  createEngineeringCalculationError,
} from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { calculateSbcScreening } from '../../vibration/sbc/calculate-sbc.js';
import { SBC_TYPE_IDS, SBC_VERTICAL_LIFECYCLE } from '../../vibration/sbc/vertical-manifest.js';
import {
  SBC_T3_FITTING_SPAN_FACTORS,
  SBC_T3_QUALIFIED_LOCATION_SCORES,
} from '../../vibration/masters/ei-aviff-sbc-t3-qualified.js';

// EI AVIFF 2nd Ed. Technical Module T3 (Flowcharts T3-1 to T3-9, Tables T3-1 to T3-3,
// Figures T3-1 to T3-4, Appendix C.1). No input has a default: every value comes from the
// user, a basis pick (with its source) or an explicit benchmark load.

const SCREENING_REASONS = Object.freeze([
  'EI_T3_FLOWCHARTS_TABLES_AND_FIGURES_CHECKED_PAGE_BY_PAGE',
  'EI_D5_D6_D7_D8_PUBLISHED_AND_EIT_LINE_4_ORACLE_PASS',
  'EXPLICIT_TYPE_1_TO_4_CONFIRMATION_REQUIRED',
  'FIT_ONLY_MAIN_LINE_REJECTED',
  'DESIGN_AUTHORITY_FALSE',
]);

export const SBC_FITTING_KEYS = Object.freeze(SBC_T3_FITTING_SPAN_FACTORS.map((row) => row.fittingKey));
export const SBC_LOCATION_KEYS = Object.freeze(SBC_T3_QUALIFIED_LOCATION_SCORES
  .filter((row) => row.dimension === 'LOCATION').map((row) => row.key));
export const SBC_SCHEDULE_KEYS = Object.freeze(['10S', '10', '20', '30', '40', '60', '80', '100', '120', '140', '160', 'GT_160']);
export const SBC_NOMINAL_SIZES_IN = Object.freeze(['0.25', '0.375', '0.5', '0.75', '1', '1.25', '1.5', '2']);
const VALVE_CONFIGURATIONS = Object.freeze(['FLANGE_ONLY', 'ONE_VALVE_OR_INTEGRAL_DBB', 'TWO_OR_MORE_VALVES']);
const MAIN_LINE_STATUSES = Object.freeze(['QUALIFIED_ASSESSED', 'UNKNOWN_OR_STANDALONE_CONSERVATIVE', 'FIT_LOF_ONLY']);

const TYPE_FIELDS = Object.freeze({
  TYPE_1: ['branchLengthMm'],
  TYPE_2: ['legALengthMm', 'legBLengthMm'],
  TYPE_3: ['firstSpanHasUnsupportedMass', 'firstSpanLengthMm'],
  TYPE_4: ['legHLengthMm', 'legILengthMm', 'endIFittingKey', 'endIParentSchedule'],
});
const COMMON_FIELDS = Object.freeze(['fittingKey', 'valvePressureClass', 'valveConfiguration', 'parentSchedule', 'sbcMinDiameterIn', 'mainLineStatus']);

function qualification(mode) {
  const screening = mode === 'screening';
  return composeEngineeringQualification({
    method: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    data: screening ? 'SCREENING' : 'BENCHMARK_ONLY',
    designAuthority: false,
    reasons: SCREENING_REASONS,
  });
}

const blank = (value) => value === undefined || value === null || value === '';
const typeOf = (input) => String(input.sbcType ?? '').trim().toUpperCase();

function requiredFields(input) {
  const type = typeOf(input);
  const fields = [...COMMON_FIELDS, ...(TYPE_FIELDS[type] ?? [])];
  const known = input.mainLineStatus === 'QUALIFIED_ASSESSED';
  if (known) fields.push('mainLineLof', 'mainLineSourceRef');
  if (type === 'TYPE_3' && input.firstSpanHasUnsupportedMass === true) fields.push('branchLengthMm');
  if (type === 'TYPE_4' && known) fields.push('endIMainLineLof');
  if (known && Number(input.mainLineLof) < 1 && type !== 'TYPE_3') {
    fields.push('locationKey', ...(type === 'TYPE_4' ? ['endILocationKey'] : []));
  }
  return fields;
}

function validateInput(input = {}) {
  const errors = [];
  if (!SBC_TYPE_IDS.includes(typeOf(input))) {
    errors.push(createEngineeringCalculationError('INPUT_REQUIRED', 'Pick the SBC type (Type 1 to 4, EI Flowchart T3-1).', {}, 'sbcType'));
  } else {
    for (const key of requiredFields(input)) {
      if (blank(input[key])) errors.push(createEngineeringCalculationError('INPUT_REQUIRED', `${key} is required for ${typeOf(input)}.`, {}, key));
    }
  }
  if (input.mainLineStatus === 'FIT_LOF_ONLY') {
    errors.push(createEngineeringCalculationError('INPUT_INVALID', 'A FIT LOF alone cannot stand in for the main-line assessment (EI T3.1). Use the main-line LOF, or Unknown for LOF 1.0.', {}, 'mainLineStatus'));
  }
  return { ok: errors.length === 0, errors, applicability: { applicable: errors.length === 0, limitations: [] } };
}

function mainLine(input, lofKey = 'mainLineLof') {
  if (input.mainLineStatus === 'FIT_LOF_ONLY') return { mainLineStatus: 'FIT_ONLY' };
  if (input.mainLineStatus !== 'QUALIFIED_ASSESSED') return { mainLineStatus: 'UNKNOWN_OR_STANDALONE_CONSERVATIVE' };
  return {
    mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
    mainLineSourceRef: input.mainLineSourceRef,
    mainLineLof: input[lofKey],
  };
}

function optionalSpan(input, key, absentKey) {
  if (input[absentKey] === true) return { [absentKey]: true };
  return blank(input[key]) ? {} : { [key]: input[key] };
}

function type3Input(input) {
  return {
    firstSpanHasUnsupportedMass: input.firstSpanHasUnsupportedMass,
    firstSpanLengthMm: input.firstSpanLengthMm,
    ...(blank(input.branchLengthMm) ? {} : { branchLengthMm: input.branchLengthMm }),
    ...optionalSpan(input, 'subsequentMassSpanMm', 'noSubsequentMassSpans'),
    ...optionalSpan(input, 'subsequentNoMassSpanMm', 'noSubsequentNoMassSpans'),
  };
}

function type4Input(input) {
  return {
    legHLengthMm: input.legHLengthMm,
    legILengthMm: input.legILengthMm,
    ...(blank(input.overallSpanMm) ? {} : { overallSpanMm: input.overallSpanMm }),
    endI: {
      fittingKey: input.endIFittingKey,
      parentSchedule: input.endIParentSchedule,
      ...(blank(input.endILocationKey) ? {} : { locationKey: input.endILocationKey }),
      ...mainLine(input, 'endIMainLineLof'),
    },
  };
}

export function toSbcDomainInput(input) {
  const type = typeOf(input);
  const base = {
    sbcType: type, scopeId: input.scopeId, fittingKey: input.fittingKey,
    valvePressureClass: Number(input.valvePressureClass), valveConfiguration: input.valveConfiguration,
    parentSchedule: input.parentSchedule, sbcMinDiameterIn: Number(input.sbcMinDiameterIn),
    ...(blank(input.locationKey) ? {} : { locationKey: input.locationKey }),
    tonalExcitationPresent: input.tonalExcitationPresent === true,
    excitationAbove300Hz: input.excitationAbove300Hz === true,
    alreadyBraced: input.alreadyBraced === true,
    ...mainLine(input),
  };
  if (type === 'TYPE_1') return { ...base, branchLengthMm: input.branchLengthMm };
  if (type === 'TYPE_2') return { ...base, legALengthMm: input.legALengthMm, legBLengthMm: input.legBLengthMm };
  if (type === 'TYPE_3') return { ...base, ...type3Input(input) };
  return { ...base, ...type4Input(input) };
}

function domainOutputs(res) {
  return {
    sbcLof: res.lof,
    sbcModifier: res.sbcModifier,
    governingGeometryLof: res.lofGeom ?? Math.max(res.firstSpan?.lofGeom ?? 0, res.subsequentSpans?.lofGeom ?? 0),
    governingLocationLof: res.lofLoc ?? res.firstSpan?.lofLoc ?? null,
    adjustedMainLineLof: res.combination.adjustedMainLineLof,
    actionBand: res.actions.band,
  };
}

function successResult(res, mode) {
  const screening = mode === 'screening';
  return {
    ok: true,
    outputs: domainOutputs(res),
    intermediates: {
      flowchart: res.flowchart, combination: res.combination,
      geometry: res.geometry ?? null, location: res.location ?? null,
      legA: res.legA ?? null, legB: res.legB ?? null, h: res.h ?? null, i: res.i ?? null, j: res.j ?? null, k: res.k ?? null,
      firstSpan: res.firstSpan ?? null, subsequentSpans: res.subsequentSpans ?? null,
      actions: res.actions,
    },
    checks: [{
      id: 'SBC_ACTION_BAND', title: 'EI T3 SBC action band',
      status: res.lof >= 0.7 ? 'FAIL' : (res.lof >= 0.4 ? 'REVIEW' : 'PASS'),
      observed: res.lof, limit: 0.4, message: res.actions.summary,
    }],
    assessment: {
      outcome: res.actions.band, disposition: screening ? 'SCREENING' : 'BENCHMARK',
      screeningAuthority: screening ? 'AUTHORIZED_BOUNDED' : 'NOT_AUTHORIZED', designAuthority: false,
    },
    qualification: qualification(mode),
    applicability: { applicable: true, limitations: ['EI AVIFF 2nd Ed. T3 screening only (designAuthority=false).', ...res.actions.advisories] },
    provenance: {
      domainApi: 'calculateSbcScreening', methodId: res.methodId, methodRevision: 'ei-aviff2-t3-sbc-v2', flowchart: res.flowchart,
      benchmarkFixture: 'tests/fixtures/sbc-t3-benchmark-cases.json',
      validationRecords: 'ValidationRecords/EngineeringCalculations/VIB.SBC.SMALL_BORE',
    },
    evidence: { domainResult: res },
    warnings: screening ? [{ code: 'SCREENING_ONLY_NOT_DESIGN_AUTHORITY', message: 'EI AVIFF 2nd Ed. T3 SBC screening only; design authority remains false.' }] : [],
  };
}

function domainError(err) {
  const code = /_REQUIRED$/u.test(err.code) ? 'INPUT_REQUIRED'
    : (err.code === 'SBC_FIT_ONLY_MAIN_LINE_REJECTED' ? 'ENGINEERING_METHOD_NOT_QUALIFIED' : 'INPUT_INVALID');
  return createEngineeringCalculationError(code, err.message, { domainCode: err.code });
}

function calculate(input = {}, runtime = {}) {
  const mode = runtime.options?.qualificationMode;
  if (!['benchmark', 'screening'].includes(mode)) {
    return {
      ok: false,
      errors: [createEngineeringCalculationError('ENGINEERING_METHOD_NOT_QUALIFIED',
        'SBC execution requires qualificationMode=benchmark or qualificationMode=screening.',
        { allowedQualificationModes: ['benchmark', 'screening'] })],
      qualification: qualification('screening'),
    };
  }
  const res = calculateSbcScreening(toSbcDomainInput(input));
  if (!res.ok) return { ok: false, errors: res.errors.map(domainError), qualification: qualification(mode), evidence: { domainResult: res } };
  return successResult(res, mode);
}

const length = (key, label, help) => ({ key, label, type: 'number', quantity: 'length', canonicalUnit: 'mm', minExclusive: 0, ...(help ? { help } : {}) });
const choice = (key, label, values, help) => ({ key, label, type: 'enum', values, ...(help ? { help } : {}) });
const flag = (key, label) => ({ key, label, type: 'boolean', required: false });
const lofInput = (key, label) => ({ key, label, type: 'number', quantity: 'dimensionless', canonicalUnit: null, min: 0 });

const inputs = Object.freeze([
  { ...choice('sbcType', 'SBC type (EI Flowchart T3-1)', SBC_TYPE_IDS), required: true },
  choice('fittingKey', 'Fitting at the main line (EI Table C-1)', SBC_FITTING_KEYS, 'If unsure, pick the fitting with the higher score (EI C.1.4).'),
  choice('valvePressureClass', 'Valve or flange rating, ASME class', ['150', '300', '600', '900', '1500', '2500']),
  choice('valveConfiguration', 'Valves at the end of the branch (EI C.1.2)', VALVE_CONFIGURATIONS),
  choice('parentSchedule', 'Parent pipe schedule (EI C.1.9)', SBC_SCHEDULE_KEYS, 'A schedule between two listed ones is scored as the lower one.'),
  choice('sbcMinDiameterIn', 'Smallest SBC nominal size, inch (EI C.1.3)', SBC_NOMINAL_SIZES_IN),
  choice('mainLineStatus', 'Main line LOF', MAIN_LINE_STATUSES, 'Unknown runs the SBC alone with main line LOF 1.0 (EI T3.1). A FIT LOF alone is refused.'),
  lofInput('mainLineLof', 'Main line LOF from the main-line assessment'),
  { key: 'mainLineSourceRef', label: 'Where the main line LOF comes from', type: 'string' },
  choice('locationKey', 'Location on the parent pipe (EI C.1.10)', SBC_LOCATION_KEYS, 'Fixed support within 2 pipe diameters overrides the rest.'),
  length('branchLengthMm', 'Branch length, main pipe wall to the end of the last valve (EI C.1.1)', 'Type 1; for Type 3 the length to the last unsupported mass.'),
  length('legALengthMm', 'Type 2 leg A length'),
  length('legBLengthMm', 'Type 2 leg B length'),
  flag('firstSpanHasUnsupportedMass', 'Type 3: a valve or flange sits on the first span before the first support'),
  length('firstSpanLengthMm', 'Type 3 first span length, main line to first support'),
  length('subsequentMassSpanMm', 'Type 3 longest later span that carries a mass'),
  flag('noSubsequentMassSpans', 'Type 3: no later span carries a mass'),
  length('subsequentNoMassSpanMm', 'Type 3 longest later span without a mass'),
  flag('noSubsequentNoMassSpans', 'Type 3: every later span carries a mass'),
  length('legHLengthMm', 'Type 4 end H branch length'),
  length('legILengthMm', 'Type 4 end I branch length'),
  length('overallSpanMm', 'Type 4 overall span between the two main lines', 'Blank uses end H plus end I, as in EI D.8.'),
  choice('endIFittingKey', 'Type 4 fitting at end I', SBC_FITTING_KEYS),
  choice('endIParentSchedule', 'Type 4 parent pipe schedule at end I', SBC_SCHEDULE_KEYS),
  choice('endILocationKey', 'Type 4 location on the end I parent pipe', SBC_LOCATION_KEYS),
  lofInput('endIMainLineLof', 'Type 4 main line LOF at end I'),
  flag('tonalExcitationPresent', 'Main line has tonal excitation (EI T3.1 advisory)'),
  flag('excitationAbove300Hz', 'Excitation above 300 Hz (EI T3.1 advisory)'),
  flag('alreadyBraced', 'SBC is already braced (EI T3.1 advisory)'),
]);

export const VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION = Object.freeze({
  contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
  id: 'VIB.SBC.SMALL_BORE',
  family: 'VIB',
  name: 'Small-Bore Connection Vibration Screening',
  shortName: 'Small-Bore Connection Vibration',
  methodRevision: 'ei-aviff2-t3-sbc-v2',
  purpose: 'EI AVIFF 2nd Ed. Technical Module T3: likelihood of failure of a small-bore connection, Types 1 to 4.',
  authority: Object.freeze({
    calculationState: 'IMPLEMENTED',
    qualificationState: 'SCREENING',
    engineeringAuthority: 'SCREENING',
    screeningAuthority: 'AUTHORIZED_BOUNDED',
    designAuthority: false,
    codeCompliance: false,
  }),
  lifecycle: SBC_VERTICAL_LIFECYCLE,
  applicability: Object.freeze({
    description: 'EI AVIFF 2nd Edition T3 screening for 0.25 to 2 inch small-bore connections, Types 1 to 4.',
    limitations: Object.freeze([
      'Screening only; designAuthority=false.',
      'Needs the main line LOF from an EI main-line assessment, or Unknown (LOF 1.0, EI T3.1). A FIT LOF alone is refused.',
      'A Type 2 or Type 4 connection with a support to deck or steelwork is assessed as Type 3 (EI T3.2.2, T3.2.4).',
      'The type is picked by the engineer; nothing classifies it automatically.',
      'Figure T3-4 labels its lowest zone LOF 0.3, not 0.2; the figure value is used. EI D.7 reads 0.2 there, which does not change its result.',
    ]),
  }),
  inputs,
  outputs: Object.freeze([
    Object.freeze({ key: 'sbcLof', label: 'SBC LOF', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'sbcModifier', label: 'SBC modifier', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'governingGeometryLof', label: 'Geometry LOF (LOFGEOM)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'governingLocationLof', label: 'Location LOF (LOFLOC)', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'adjustedMainLineLof', label: 'Main line LOF x 1.42', type: 'number', quantity: 'dimensionless', canonicalUnit: null }),
    Object.freeze({ key: 'actionBand', label: 'EI action band', type: 'string' }),
  ]),
  qualificationIssue: 563,
  ui: Object.freeze({
    visible: true,
    executionModes: Object.freeze(['single', 'sandbox', 'batch']),
    minimumQualificationToShow: 'SCREENING',
    requiredQualificationMode: 'screening',
    warning: 'Screening only: EI AVIFF 2nd Ed. T3, Types 1 to 4. A FIT LOF alone is refused; designAuthority=false.',
  }),
  validateInput,
  calculate,
});
