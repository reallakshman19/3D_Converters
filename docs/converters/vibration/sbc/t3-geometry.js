import { convertEngineeringUnit } from '../../engineering-calculations/units.js';
import {
  SBC_T3_FITTING_SPAN_FACTORS,
  SBC_T3_QUALIFIED_GEOMETRY_SCORES,
  SBC_T3_STANDARD_DIAMETERS_IN,
} from '../masters/ei-aviff-sbc-t3-qualified.js';

const DN_TO_INCHES = Object.freeze({
  8: 0.25, 10: 0.375, 15: 0.5, 20: 0.75, 25: 1.0, 32: 1.25, 40: 1.5, 50: 2.0,
});

const DIAMETER_SCORE_GRID = Object.freeze([2.0, 1.5, 1.0, 0.75, 0.5]);

function fail(code, message) {
  const err = new RangeError(message);
  err.code = code;
  return err;
}

export function normalizeSbcLengthMm(raw, label, defaultUnit = 'mm') {
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const val = Number(raw.value);
    if (!Number.isFinite(val) || val <= 0) throw fail('SBC_LENGTH_INVALID', `${label} must be > 0.`);
    const unit = String(raw.unit ?? defaultUnit).trim();
    return convertEngineeringUnit(val, 'length', unit, 'mm');
  }
  const val = Number(raw);
  if (!Number.isFinite(val) || val <= 0) throw fail('SBC_LENGTH_INVALID', `${label} must be > 0.`);
  return convertEngineeringUnit(val, 'length', defaultUnit, 'mm');
}

export function normalizeSbcDiameterIn(raw) {
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const unit = String(raw.unit ?? 'in').trim().toUpperCase();
    const val = Number(raw.value);
    if (!Number.isFinite(val) || val <= 0) throw fail('SBC_DIAMETER_INVALID', 'SBC diameter must be > 0.');
    const inches = unit === 'DN' ? DN_TO_INCHES[val] : convertEngineeringUnit(val, 'length', unit.toLowerCase(), 'in');
    if (!Number.isFinite(inches)) throw fail('SBC_DIAMETER_INVALID', `Unsupported DN size: ${val}.`);
    return assertSbcDiameterRange(inches);
  }
  const text = String(raw ?? '').trim().toUpperCase();
  if (text.startsWith('DN')) {
    const dn = Number(text.slice(2).trim());
    if (!Object.hasOwn(DN_TO_INCHES, dn)) throw fail('SBC_DIAMETER_INVALID', `Unsupported DN size: ${text}.`);
    return assertSbcDiameterRange(DN_TO_INCHES[dn]);
  }
  const val = Number(raw);
  if (!Number.isFinite(val) || val <= 0) throw fail('SBC_DIAMETER_INVALID', 'SBC nominal diameter must be > 0.');
  return assertSbcDiameterRange(val);
}

function assertSbcDiameterRange(inches) {
  if (inches < SBC_T3_STANDARD_DIAMETERS_IN[0] - 1e-6 || inches > 2.0 + 1e-6) {
    throw fail('SBC_OUT_OF_DIAMETER_RANGE', `EI T3 SBC applicability covers 0.25" to 2.0" NB; received ${inches}".`);
  }
  return inches;
}

export function normalizeParentScheduleKey(raw) {
  const cleaned = String(raw ?? '').trim().toUpperCase().replace(/^SCHEDULE\s*/u, '').replace(/^SCH\s*/u, '');
  if (!cleaned) throw fail('SBC_SCHEDULE_REQUIRED', 'Parent pipe schedule is required.');
  if (cleaned === '10S' || cleaned === '10') return { key: '10S', conservativeFrom: cleaned === '10S' ? null : cleaned };
  if (cleaned === 'GT_160' || cleaned === '>160') return { key: 'GT_160', conservativeFrom: null };
  const numeric = Number(cleaned);
  if (!Number.isFinite(numeric) || numeric < 5) {
    throw fail('SBC_SCHEDULE_INVALID', `Unsupported parent pipe schedule: ${raw}.`);
  }
  if (numeric > 160) return { key: 'GT_160', conservativeFrom: null };
  const standard = [160, 80, 40, 20, 10].find((item) => numeric >= item);
  const key = standard === 10 ? '10S' : String(standard);
  return { key, conservativeFrom: String(numeric) === key ? null : cleaned };
}

function findGeometryRow(dimension, key) {
  return SBC_T3_QUALIFIED_GEOMETRY_SCORES.find(
    (item) => item.dimension === dimension && item.key === String(key),
  ) ?? null;
}

export function scoreFittingType(rawKey) {
  const fittingKey = String(rawKey ?? '').trim().toUpperCase();
  const geo = findGeometryRow('FITTING_TYPE', fittingKey);
  const fsf = SBC_T3_FITTING_SPAN_FACTORS.find((item) => item.fittingKey === fittingKey) ?? null;
  if (!geo || !fsf) throw fail('SBC_FITTING_INVALID', `Unknown EI T3 fitting type: ${rawKey}.`);
  return Object.freeze({ fittingKey, score: geo.score, fittingSpanFactor: fsf.fittingSpanFactor, rowId: geo.rowId, factorRowId: fsf.rowId });
}

export function scoreBranchLength(rawLength, defaultUnit = 'mm') {
  const lengthMm = normalizeSbcLengthMm(rawLength, 'branchLength', defaultUnit);
  const bucketKey = lengthMm <= 200 ? 'LE_200_MM'
    : lengthMm <= 400 ? 'GT_200_LE_400_MM'
      : lengthMm <= 600 ? 'GT_400_LE_600_MM' : 'GT_600_MM';
  const row = findGeometryRow('BRANCH_LENGTH_MM', bucketKey);
  return Object.freeze({ lengthMm, bucketKey, score: row.score, rowId: row.rowId });
}

export function scoreValves(valvePressureClass, valveConfiguration) {
  const rating = Number(valvePressureClass);
  const config = String(valveConfiguration ?? '').trim().toUpperCase();
  if (!Number.isFinite(rating) || rating <= 0) throw fail('SBC_VALVE_CLASS_REQUIRED', 'Valve/flange ANSI class > 0 required.');
  if (!config) throw fail('SBC_VALVE_CONFIG_REQUIRED', 'Valve configuration required.');
  const highClass = rating >= 900;
  const dimension = highClass ? 'VALVE_FLANGE_ANSI_900_OR_GREATER' : 'VALVE_FLANGE_BELOW_ANSI_900';
  const key = highClass && ['ONE_VALVE_OR_INTEGRAL_DBB', 'TWO_OR_MORE_VALVES', 'ONE_OR_MORE_VALVES'].includes(config)
    ? 'ONE_OR_MORE_VALVES'
    : (!highClass && config === 'ONE_OR_MORE_VALVES' ? null : config);
  const row = key ? findGeometryRow(dimension, key) : null;
  if (!row) throw fail('SBC_VALVE_CONFIG_INVALID', `Invalid valve configuration ${config} for ANSI ${rating}.`);
  return Object.freeze({ rating, dimension, key, score: row.score, rowId: row.rowId });
}

export function scoreParentScheduleGeometry(rawSchedule) {
  const normalized = normalizeParentScheduleKey(rawSchedule);
  const row = findGeometryRow('PARENT_PIPE_SCHEDULE', normalized.key);
  return Object.freeze({ ...normalized, score: row.score, rowId: row.rowId });
}

export function scoreSbcDiameter(rawDiameter) {
  const diameterIn = normalizeSbcDiameterIn(rawDiameter);
  const tableKey = diameterIn < 0.5 ? 0.5 : DIAMETER_SCORE_GRID.find((d) => diameterIn + 1e-9 >= d);
  const row = findGeometryRow('SBC_MIN_DIAMETER_IN', String(tableKey));
  return Object.freeze({
    diameterIn,
    conservativeTableSizeIn: tableKey,
    exactMatch: Math.abs(diameterIn - tableKey) <= 1e-6,
    score: row.score,
    rowId: row.rowId,
  });
}

export function evaluateFlowchartT33(input = {}) {
  const fitting = scoreFittingType(input.fittingKey);
  const lengthSource = input.branchLength ?? input.branchLengthMm ?? input.overallBranchLength;
  const branchLength = scoreBranchLength(lengthSource, input.branchLengthM !== undefined ? 'm' : 'mm');
  const valve = scoreValves(input.valvePressureClass, input.valveConfiguration);
  const parentSchedule = scoreParentScheduleGeometry(input.parentSchedule);
  const sbcDiameter = scoreSbcDiameter(input.sbcMinDiameter ?? input.sbcMinDiameterIn);
  const scores = Object.freeze([fitting.score, branchLength.score, valve.score, parentSchedule.score, sbcDiameter.score]);
  const lofGeom = scores.reduce((sum, item) => sum + item, 0) / scores.length;
  return Object.freeze({
    lofGeom,
    scores,
    fittingSpanFactor: fitting.fittingSpanFactor,
    diameterIn: sbcDiameter.diameterIn,
    components: Object.freeze({ fitting, branchLength, valve, parentSchedule, sbcDiameter }),
  });
}
