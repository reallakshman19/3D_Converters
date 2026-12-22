import {
  SBC_T3_BETWEEN_MAIN_LINES_LIMITS,
  SBC_T3_FIRST_SPAN_LIMITS,
  SBC_T3_QUALIFIED_CURVES,
  SBC_T3_STANDARD_DIAMETERS_IN,
} from '../masters/ei-aviff-sbc-t3-qualified.js';
import { normalizeSbcDiameterIn, normalizeSbcLengthMm } from './t3-geometry.js';

function interpolateArray(xs, ys, x) {
  for (let i = 0; i < xs.length; i += 1) {
    if (Math.abs(x - xs[i]) <= 1e-9) return { y: ys[i], interpolated: false };
    if (x < xs[i] && i > 0) {
      const ratio = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
      return { y: ys[i - 1] + ratio * (ys[i] - ys[i - 1]), interpolated: true };
    }
  }
  return { y: ys[ys.length - 1], interpolated: false };
}

export function resolveModifiedSpanM(spanInput, defaultUnit = 'm') {
  const mm = normalizeSbcLengthMm(spanInput, 'spanLength', defaultUnit);
  return mm / 1000;
}

export function evaluateSbcSpanCurve(figureId, rawDiameter, modifiedSpanM) {
  const curve = SBC_T3_QUALIFIED_CURVES[String(figureId ?? '').trim().toUpperCase()];
  if (!curve) throw new RangeError(`Unsupported EI SBC Figure ID: ${figureId}.`);
  const diameterIn = normalizeSbcDiameterIn(rawDiameter);
  const spanM = Number(modifiedSpanM);
  if (!Number.isFinite(spanM) || spanM <= 0) throw new RangeError('Span length in metres must be > 0.');

  const bot = interpolateArray(SBC_T3_STANDARD_DIAMETERS_IN, curve.botLof02M, diameterIn);
  const mid = interpolateArray(SBC_T3_STANDARD_DIAMETERS_IN, curve.midLof04M, diameterIn);
  const top = interpolateArray(SBC_T3_STANDARD_DIAMETERS_IN, curve.topLof06M, diameterIn);

  let lof = curve.aboveTopLof;
  let band = 'ABOVE_TOP';
  if (spanM <= bot.y) {
    lof = curve.bottomRegionLof;
    band = 'BELOW_LOWEST_CURVE';
  } else if (spanM <= mid.y) {
    lof = 0.4;
    band = 'BETWEEN_LOWEST_AND_MIDDLE';
  } else if (spanM <= top.y) {
    lof = 0.6;
    band = 'BETWEEN_MIDDLE_AND_TOP';
  }

  return Object.freeze({
    figureId: curve.figureId,
    scope: curve.scope,
    diameterIn,
    spanM,
    interpolated: bot.interpolated,
    thresholdsM: Object.freeze({ bot: bot.y, mid: mid.y, top: top.y }),
    band,
    lof,
    sourceNote: band === 'BELOW_LOWEST_CURVE' ? curve.diagramBottomLabelNote : null,
  });
}

const MIN_SPAN_TABLES = Object.freeze({
  TABLE_T3_2: Object.freeze({ rows: SBC_T3_FIRST_SPAN_LIMITS, key: 'minimumAllowableFirstSpanM' }),
  TABLE_T3_3: Object.freeze({ rows: SBC_T3_BETWEEN_MAIN_LINES_LIMITS, key: 'minimumSpanBetweenMainLinesM' }),
});

export function evaluateSbcMinimumSpanTable(tableId, rawDiameter, modifiedSpanM) {
  const table = MIN_SPAN_TABLES[String(tableId ?? '').trim().toUpperCase()];
  if (!table) throw new RangeError(`Unsupported minimum span table: ${tableId}.`);
  const diameterIn = normalizeSbcDiameterIn(rawDiameter);
  const spanM = Number(modifiedSpanM);
  if (!Number.isFinite(spanM) || spanM <= 0) throw new RangeError('Modified minimum span length must be > 0.');

  const row = table.rows.find((item) => diameterIn <= item.sbcSizeIn + 1e-9)
    ?? table.rows[table.rows.length - 1];
  const minAllowableM = row[table.key];
  const belowMinimum = spanM < minAllowableM;
  return Object.freeze({
    tableId,
    rowId: row.rowId,
    diameterIn,
    conservativeTableSizeIn: row.sbcSizeIn,
    modifiedSpanM: spanM,
    minimumAllowableSpanM: minAllowableM,
    belowMinimum,
    lof: belowMinimum ? 0.7 : 0.2,
  });
}
