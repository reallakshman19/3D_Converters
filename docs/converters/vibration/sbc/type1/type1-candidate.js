import { combineSbcLof } from '../t3-p0-source-gate.js';
import {
  sbcT3BranchLengthKey,
  sbcT3ParentScheduleKey,
} from '../type3-master-assisted-derivation.js';
import {
  SBC_T3_CANDIDATE_AUTHORITY,
  SBC_T3_CANDIDATE_GOVERNANCE,
  resolveSbcT3CandidateScore,
} from '../type3-noncurve-candidate-data.js';

export const SBC_TYPE1_D5_CANDIDATE_METHOD_ID = 'VIB.SBC.T3.TYPE1.D5_CANDIDATE';
export const SBC_TYPE1_MAINLINE_MULTIPLIER = 1.42;

export const EI_D5_SBC_TYPE1_PRESET = Object.freeze({
  label: 'EI Appendix D.5 · Pressure tapping (Stream 7)',
  scopeId: 'EI-D5-SBC-PRESSURE-TAPPING',
  fittingKey: 'WELDOLET',
  branchLengthMm: '500',
  valvePressureClass: '600',
  valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
  parentSchedule: '80',
  sbcMinDiameterIn: '1',
  locationLof: '1.00',
  mainlineLof: '1.00',
  mainlineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
  mainlineSourceRef: 'EI AVIFF 2nd Ed. Example D5 (Stream 7, downstream of K402)',
});

function nonNegative(value, code, problems, field) {
  if (value === null || value === undefined || String(value).trim() === '') {
    problems.push(Object.freeze({ field, status: 'INPUT_REQUIRED', reason: code }));
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    problems.push(Object.freeze({ field, status: 'INVALID_INPUT', reason: code }));
    return null;
  }
  return num;
}

function resolveValveSelector(input, problems) {
  const rating = nonNegative(input.valvePressureClass, 'SBC_T1_VALVE_CLASS_REQUIRED', problems, 'valvePressureClass');
  const config = String(input.valveConfiguration ?? '').trim().toUpperCase();
  if (rating === null || rating <= 0 || !config) {
    if (!config) problems.push(Object.freeze({ field: 'valveConfiguration', status: 'INPUT_REQUIRED', reason: 'SBC_T1_VALVE_CONFIG_REQUIRED' }));
    return null;
  }
  if (rating >= 900 && config === 'FLANGE_ONLY') return ['VALVE_FLANGE_ANSI_900_OR_GREATER', 'FLANGE_ONLY'];
  if (rating >= 900 && ['ONE_OR_MORE_VALVES', 'ONE_VALVE_OR_INTEGRAL_DBB', 'TWO_OR_MORE_VALVES'].includes(config)) {
    return ['VALVE_FLANGE_ANSI_900_OR_GREATER', 'ONE_OR_MORE_VALVES'];
  }
  if (rating < 900 && ['FLANGE_ONLY', 'ONE_VALVE_OR_INTEGRAL_DBB', 'TWO_OR_MORE_VALVES'].includes(config)) {
    return ['VALVE_FLANGE_BELOW_ANSI_900', config];
  }
  problems.push(Object.freeze({ field: 'valveConfiguration', status: 'INVALID_INPUT', reason: 'SBC_T1_VALVE_CONFIG_INVALID' }));
  return null;
}

function resolveFiveScores(input, problems) {
  const pairs = [];
  const tryPush = (field, fn) => {
    try { pairs.push([field, fn()]); } catch (err) {
      problems.push(Object.freeze({ field, status: 'INPUT_REQUIRED', reason: String(err?.message || err) }));
    }
  };
  tryPush('fittingKey', () => resolveSbcT3CandidateScore('GEOMETRY', 'FITTING_TYPE', input.fittingKey));
  tryPush('branchLengthMm', () => resolveSbcT3CandidateScore('GEOMETRY', 'BRANCH_LENGTH_MM', sbcT3BranchLengthKey(input.branchLengthMm)));
  const valve = resolveValveSelector(input, problems);
  if (valve) tryPush('valveConfiguration', () => resolveSbcT3CandidateScore('GEOMETRY', valve[0], valve[1]));
  tryPush('parentSchedule', () => resolveSbcT3CandidateScore('GEOMETRY', 'PARENT_PIPE_SCHEDULE', sbcT3ParentScheduleKey(input.parentSchedule)));
  tryPush('sbcMinDiameterIn', () => resolveSbcT3CandidateScore('GEOMETRY', 'SBC_MIN_DIAMETER_IN', Number(input.sbcMinDiameterIn)));
  return pairs;
}

function validateMainline(input, problems) {
  const contract = String(input.mainlineSourceContract ?? '').trim().toUpperCase();
  const sourceRef = String(input.mainlineSourceRef ?? '').trim();
  const mainlineLof = nonNegative(input.mainlineLof, 'SBC_T1_MAINLINE_LOF_REQUIRED', problems, 'mainlineLof');
  if (contract !== 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT') {
    problems.push(Object.freeze({ field: 'mainlineSourceContract', status: 'BLOCKED', reason: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT_REQUIRED_FIT_ONLY_FORBIDDEN' }));
  }
  if (!sourceRef) {
    problems.push(Object.freeze({ field: 'mainlineSourceRef', status: 'INPUT_REQUIRED', reason: 'MAINLINE_SOURCE_REFERENCE_REQUIRED' }));
  }
  return { contract, sourceRef, mainlineLof };
}

export function evaluateSbcType1Candidate(input = {}) {
  const problems = [];
  const scores = resolveFiveScores(input, problems);
  const locationLof = nonNegative(input.locationLof, 'SBC_T1_EXPLICIT_LOCATION_LOF_REQUIRED', problems, 'locationLof');
  if (locationLof !== null && locationLof > 1) {
    problems.push(Object.freeze({ field: 'locationLof', status: 'INVALID_INPUT', reason: 'LOCATION_LOF_MUST_NOT_EXCEED_1' }));
  }
  const mainline = validateMainline(input, problems);
  if (problems.length || scores.length !== 5) {
    return Object.freeze({
      ok: false, status: 'NOT_READY', methodId: SBC_TYPE1_D5_CANDIDATE_METHOD_ID,
      problems: Object.freeze(problems), governance: SBC_T3_CANDIDATE_GOVERNANCE, authority: SBC_T3_CANDIDATE_AUTHORITY,
    });
  }
  const scoreValues = scores.map(([, res]) => res.row.score);
  const geometryLof = scoreValues.reduce((sum, val) => sum + val, 0) / scoreValues.length;
  const sbcModifier = Math.min(geometryLof, locationLof);
  const mainlineAdjustedLof = mainline.mainlineLof * SBC_TYPE1_MAINLINE_MULTIPLIER;
  const lof = combineSbcLof(mainline.mainlineLof, SBC_TYPE1_MAINLINE_MULTIPLIER, sbcModifier);
  return Object.freeze({
    ok: true,
    status: 'CALCULATED_TYPE1_CANDIDATE',
    methodId: SBC_TYPE1_D5_CANDIDATE_METHOD_ID,
    scores: Object.freeze(scores.map(([field, res]) => Object.freeze({ field, key: res.row.key, score: res.row.score, rowId: res.row.rowId }))),
    geometryLof,
    locationLof,
    sbcModifier,
    mainline: Object.freeze({ lof: mainline.mainlineLof, multiplier: SBC_TYPE1_MAINLINE_MULTIPLIER, adjustedLof: mainlineAdjustedLof, sourceContract: mainline.contract, sourceRef: mainline.sourceRef }),
    lof,
    governance: SBC_T3_CANDIDATE_GOVERNANCE,
    authority: SBC_T3_CANDIDATE_AUTHORITY,
  });
}
