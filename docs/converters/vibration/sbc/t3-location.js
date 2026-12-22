import { SBC_T3_QUALIFIED_LOCATION_SCORES } from '../masters/ei-aviff-sbc-t3-qualified.js';
import { normalizeParentScheduleKey } from './t3-geometry.js';

export const SBC_MAINLINE_MULTIPLIER = 1.42;

const LOCATION_SCORE_MAP = new Map(
  SBC_T3_QUALIFIED_LOCATION_SCORES
    .filter((row) => row.dimension === 'LOCATION')
    .map((row) => [row.key, row]),
);

const SCHEDULE_LOCATION_MAP = new Map(
  SBC_T3_QUALIFIED_LOCATION_SCORES
    .filter((row) => row.dimension === 'PARENT_PIPE_SCHEDULE')
    .map((row) => [row.key, row]),
);

function fail(code, message) {
  const err = new RangeError(message);
  err.code = code;
  return err;
}

export function resolveMainLineAssessment(input = {}) {
  const status = String(input.mainLineStatus ?? (input.mainLineSourceContract === 'FIT_LOF_ONLY' ? 'FIT_ONLY' : 'QUALIFIED_ASSESSED'))
    .trim().toUpperCase();
  const contract = String(input.mainLineSourceContract ?? '').trim().toUpperCase();
  if (contract === 'FIT_LOF_ONLY' || status === 'FIT_ONLY' || input.fitOnly === true) {
    throw fail('SBC_FIT_ONLY_MAIN_LINE_REJECTED', 'FIT LOF alone cannot authorize an EI T3 SBC assessment.');
  }
  if (status === 'UNKNOWN_OR_STANDALONE_CONSERVATIVE') {
    return Object.freeze({
      mainLineStatus: status,
      mainLineLof: 1.0,
      sourceContract: 'EI_T3_1_STANDALONE_CONSERVATIVE_1_0',
      sourceRef: String(input.mainLineSourceRef ?? 'EI AVIFF Section T3.1 conservative unknown main line (1.0)').trim(),
      belowScreeningThresholdWarning: false,
    });
  }
  if (contract !== 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT') {
    throw fail('SBC_MAINLINE_CONTRACT_REQUIRED', 'mainLineSourceContract must be QUALIFIED_EI_MAIN_LINE_ASSESSMENT unless standalone UNKNOWN (1.0) is selected.');
  }
  const sourceRef = String(input.mainLineSourceRef ?? '').trim();
  const lof = Number(input.mainLineLof);
  if (!sourceRef) throw fail('SBC_MAINLINE_SOURCE_REF_REQUIRED', 'mainLineSourceRef is required for qualified main line.');
  if (!Number.isFinite(lof) || lof < 0) throw fail('SBC_MAINLINE_LOF_INVALID', 'mainLineLof must be a finite number >= 0.');
  return Object.freeze({
    mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineLof: lof,
    sourceContract: contract,
    sourceRef,
    belowScreeningThresholdWarning: lof < 0.3,
  });
}

export function resolveParentLocationScore(input = {}) {
  const keys = Array.isArray(input.locationKeys) && input.locationKeys.length
    ? input.locationKeys
    : (input.locationKey ? [input.locationKey] : []);
  if (!keys.length) throw fail('SBC_LOCATION_REQUIRED', 'Parent pipe location context is required (Section C.1.10).');
  const normalized = keys.map((item) => String(item ?? '').trim().toUpperCase());
  const rows = normalized.map((key) => {
    const row = LOCATION_SCORE_MAP.get(key);
    if (!row) throw fail('SBC_LOCATION_INVALID', `Unknown parent location key: ${key}.`);
    return row;
  });
  // Section C.1.10: Fixed support within +-2D overrides all other location factors
  const fixed = rows.find((row) => row.key === 'FIXED_SUPPORT');
  if (fixed) return Object.freeze({ governingKey: fixed.key, score: fixed.score, rowId: fixed.rowId, rule: 'FIXED_SUPPORT_2D_OVERRIDE' });
  const nonMid = rows.filter((row) => row.key !== 'MID_SPAN');
  const governing = nonMid.length
    ? nonMid.reduce((best, cur) => (cur.score > best.score ? cur : best))
    : rows[0];
  return Object.freeze({ governingKey: governing.key, score: governing.score, rowId: governing.rowId, rule: nonMid.length > 1 ? 'HIGHEST_NON_FIXED_EXCITATION' : 'EXACT_LOCATION' });
}

export function evaluateFlowchartT39(input = {}) {
  const mainLine = resolveMainLineAssessment(input);
  if (input.subsequentSpansOnly === true) {
    return Object.freeze({ lofLoc: 1.0, rule: 'FLOWCHART_T3_7_SUBSEQUENT_SPANS_DEFAULT_1', mainLine });
  }
  if (mainLine.mainLineStatus === 'UNKNOWN_OR_STANDALONE_CONSERVATIVE' || mainLine.mainLineLof >= 1.0) {
    return Object.freeze({ lofLoc: 1.0, rule: 'FLOWCHART_T3_9_UNKNOWN_OR_HIGH_MAINLINE_1', mainLine });
  }
  if (input.hasSubsequentSpan === true) {
    // Flowchart T3-9: a connection with a subsequent span (Type 3) takes LOFLOC = 1.
    return Object.freeze({ lofLoc: 1.0, rule: 'FLOWCHART_T3_9_TYPE3_SUBSEQUENT_SPAN_1', mainLine });
  }
  const location = resolveParentLocationScore(input);
  const schedNorm = normalizeParentScheduleKey(input.parentSchedule);
  const schedRow = SCHEDULE_LOCATION_MAP.get(schedNorm.key);
  const lofLoc = (location.score + schedRow.score) / 2;
  return Object.freeze({
    lofLoc,
    rule: 'FLOWCHART_T3_9_MEAN_LOCATION_SCHEDULE',
    mainLine,
    location,
    parentSchedule: Object.freeze({ ...schedNorm, score: schedRow.score, rowId: schedRow.rowId }),
  });
}

export function combineSbcMainLineAndModifier(mainLineLof, sbcModifier) {
  const adjustedMainLineLof = mainLineLof * SBC_MAINLINE_MULTIPLIER;
  return Object.freeze({
    mainLineLof,
    multiplier: SBC_MAINLINE_MULTIPLIER,
    adjustedMainLineLof,
    sbcModifier,
    sbcLof: Math.min(adjustedMainLineLof, sbcModifier),
  });
}
