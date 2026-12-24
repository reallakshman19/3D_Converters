import { fmtDim, numVal, svgDimLine, svgText, wrapSchematicFigure } from './svg-primitives.js';

// B31.3 Chapter IX (high pressure) drawings: the straight pipe wall build-up, the wall state over the pipe's life,
// and the pressure cycle with its fatigue usage. Each repeats the numbers typed and shows what the calc returned.

const PIPE = '#38bdf8';
const ALLOW = '#f59e0b';
const MILL = '#f472b6';
const DIM = '#cbd5e1';
const GOOD = '#34d399';
const BAD = '#f87171';
const FLOOR = 262;
const HEIGHT = 170;

const blank = (v) => v === '' || v === null || v === undefined;
const missing = (values, keys) => keys.some((key) => blank(values[key]));
const mm = (v, units, key) => fmtDim(v, units[key] || 'mm');

function pipeSection(values, units) {
  const arrow = (x, y1, y2) => `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${ALLOW}" stroke-width="2" marker-end="url(#arr-amber)"/>`;
  return `<rect x="66" y="72" width="164" height="22" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    <rect x="66" y="166" width="164" height="22" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    <line x1="58" y1="130" x2="238" y2="130" stroke="${DIM}" stroke-width="1" stroke-dasharray="12 5 3 5"/>
    ${arrow(90, 118, 98)}${arrow(206, 118, 98)}${arrow(90, 142, 162)}${arrow(206, 142, 162)}
    ${svgText(148, 124, `P = ${fmtDim(values.designPressure, units.designPressure || 'MPa')}`, { anchor: 'middle', fill: '#fbbf24' })}
    ${svgDimLine(46, 72, 46, 188, '')}${svgText(20, 62, `D = ${mm(values.outsideDiameter, units, 'outsideDiameter')}`, { fill: PIPE })}`;
}

// Stacks bands from the floor up in one column; labels sit to the left and never overlap.
function column(x, bands, caption) {
  let y = FLOOR;
  let lastLabel = Infinity;
  const parts = bands.map((band) => {
    y -= band.h;
    const ly = Math.min(y + band.h / 2 + 5, lastLabel - 18);
    lastLabel = ly;
    return `<rect x="${x}" y="${y.toFixed(1)}" width="54" height="${Math.max(band.h, 0).toFixed(1)}" fill="${band.fill}" fill-opacity="0.35" stroke="${band.fill}" stroke-width="1.5"/>
      ${svgText(x - 8, ly.toFixed(1), band.label, { anchor: 'end', fill: band.fill })}`;
  });
  return `${parts.join('')}${svgText(x + 27, 282, caption, { anchor: 'middle', fill: DIM })}`;
}

function pressureBands(out, values, units) {
  if (!out) {
    return [
      { h: 78, fill: PIPE, label: 't (pressure)' },
      { h: 46, fill: ALLOW, label: `ci + co = ${blank(values.internalAllowance) || blank(values.externalAllowance) ? '?' : fmtDim(Number(values.internalAllowance) + Number(values.externalAllowance), units.internalAllowance || 'mm')}` },
      { h: 26, fill: MILL, label: `minus ${numVal(values.minusTolerancePct, '?')} %` },
    ];
  }
  const scale = HEIGHT / Math.max(out.requiredNominalThicknessMm, numVal(values.providedNominalThickness) ?? 0);
  return [
    { h: out.pressureDesignThicknessMm * scale, fill: PIPE, label: `t = ${fmtDim(out.pressureDesignThicknessMm, 'mm')}` },
    { h: (out.requiredMinimumThicknessMm - out.pressureDesignThicknessMm) * scale, fill: ALLOW, label: `ci + co = ${fmtDim(out.requiredMinimumThicknessMm - out.pressureDesignThicknessMm, 'mm')}` },
    { h: (out.requiredNominalThicknessMm - out.requiredMinimumThicknessMm) * scale, fill: MILL, label: `minus ${numVal(values.minusTolerancePct, '?')} %` },
  ];
}

function providedWall(out, values, units) {
  const provided = numVal(values.providedNominalThickness);
  if (provided === null) return '';
  const top = out ? Math.max(out.requiredNominalThicknessMm, provided) : null;
  const h = top ? (provided / top) * HEIGHT : 150;
  const color = out?.staticPass === false ? BAD : GOOD;
  const made = numVal(out?.minimumAsManufacturedThicknessMm);
  const madeY = made === null ? null : FLOOR - (made / top) * HEIGHT;
  const madeLine = madeY === null ? '' : `<line x1="426" y1="${madeY.toFixed(1)}" x2="512" y2="${madeY.toFixed(1)}" stroke="${color}" stroke-width="2.5" stroke-dasharray="6 3"/>
    ${svgText(469, (madeY + 18).toFixed(1), `as made ${fmtDim(made, 'mm')}`, { anchor: 'middle', fill: color })}`;
  return `<rect x="432" y="${(FLOOR - h).toFixed(1)}" width="74" height="${h.toFixed(1)}" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>${madeLine}
    ${svgText(469, (FLOOR - h - 8).toFixed(1), mm(provided, units, 'providedNominalThickness'), { anchor: 'middle', fill: PIPE })}${svgText(469, 282, 'provided', { anchor: 'middle', fill: DIM })}`;
}

export function renderCh9StraightPressureSvg(values = {}, units = {}, result = null) {
  const out = result?.ok ? result.outputs : null;
  const rating = numVal(out?.pressureRatingMpa);
  const body = `${pipeSection(values, units)}
    ${svgText(20, 226, `S = ${fmtDim(values.allowableStress, units.allowableStress || 'MPa')}`, { fill: DIM })}
    ${svgText(20, 248, rating === null ? 'Rating P\' = S ln((D - 2co) / (D - 2(T - ci)))' : `Rating ${fmtDim(rating, 'MPa')}`, { fill: rating === null ? '#94a3b8' : GOOD })}
    ${svgText(20, 282, 't = (D - 2co)/2 (1 - e^(-P/S))', { fill: '#94a3b8' })}
    <line x1="340" y1="${FLOOR}" x2="514" y2="${FLOOR}" stroke="#94a3b8" stroke-width="1.5"/>
    ${column(352, pressureBands(out, values, units), 'required')}${providedWall(out, values, units)}
    ${svgText(520, 34, out ? `T needed ${fmtDim(out.requiredNominalThicknessMm, 'mm')}` : 'Wall build-up (not to scale)', { anchor: 'end', fill: out ? GOOD : DIM })}`;
  const isPlaceholder = missing(values, ['outsideDiameter', 'designPressure', 'allowableStress', 'internalAllowance', 'externalAllowance', 'minusTolerancePct']);
  const checked = typeof out?.staticPass === 'boolean';
  const statusText = !out ? '' : checked ? `Static check ${out.staticPass ? 'PASS' : 'FAIL'}` : `Order at least ${fmtDim(out.requiredNominalThicknessMm, 'mm')}`;
  return wrapSchematicFigure('Chapter IX straight pipe wall', 'High-pressure pipe under internal pressure, and how the wall is built up',
    body, { isPlaceholder, statusText, statusKind: out?.staticPass === false ? 'warn' : 'ok' });
}

function wallBands(values, units, out) {
  const nominal = numVal(values.nominalWall);
  const scale = nominal ? HEIGHT / nominal : null;
  const h = (v, fallback) => (scale && numVal(v) !== null ? numVal(v) * scale : fallback);
  const service = out?.reservedServiceLossMm ?? (numVal(values.internalServiceAllowance) ?? 0) + (numVal(values.externalServiceAllowance) ?? 0);
  const left = out?.endOfLifeEffectiveWallMm;
  const mill = nominal !== null && numVal(values.minusTolerancePct) !== null ? nominal * numVal(values.minusTolerancePct) / 100 : null;
  return [
    { h: h(left, 98), fill: GOOD, label: left === undefined ? 'end-of-life wall' : `end of life ${fmtDim(left, 'mm')}` },
    { h: h(service, 46), fill: ALLOW, label: `service ${fmtDim(service, units.internalServiceAllowance || 'mm')}` },
    { h: h(mill, 26), fill: MILL, label: `minus ${numVal(values.minusTolerancePct, '?')} %` },
  ];
}

function measuredColumn(values, units, out) {
  const measured = numVal(values.measuredCurrentWall);
  const nominal = numVal(values.nominalWall);
  if (measured === null || !nominal) return '';
  const scale = HEIGHT / Math.max(nominal, measured);
  const loss = out?.futureServiceLossMm ?? (numVal(values.futureInternalLoss) ?? 0) + (numVal(values.futureExternalLoss) ?? 0);
  const projected = out?.projectedEndOfLifeWallMm ?? measured - loss;
  return `${column(458, [
    { h: projected * scale, fill: GOOD, label: `projected ${fmtDim(projected, 'mm')}` },
    { h: loss * scale, fill: ALLOW, label: `loss ${fmtDim(loss, units.futureInternalLoss || 'mm')}` },
  ], 'measured')}${svgText(485, (FLOOR - measured * scale - 8).toFixed(1), mm(measured, units, 'measuredCurrentWall'), { anchor: 'middle', fill: PIPE })}`;
}

export function renderCh9WallStateSvg(values = {}, units = {}, result = null) {
  const out = result?.ok ? result.outputs : null;
  const body = `<line x1="60" y1="${FLOOR}" x2="520" y2="${FLOOR}" stroke="#94a3b8" stroke-width="1.5"/>
    ${svgText(20, 40, `Nominal wall ${mm(values.nominalWall, units, 'nominalWall')}`, { fill: PIPE })}
    ${out ? svgText(20, 62, `Thinnest as made ${fmtDim(out.minimumAsManufacturedWallMm, 'mm')}`, { fill: DIM }) : ''}
    ${column(240, wallBands(values, units, out), 'new pipe')}${measuredColumn(values, units, out)}`;
  const isPlaceholder = missing(values, ['nominalWall', 'minusTolerancePct', 'internalServiceAllowance', 'externalServiceAllowance']);
  const statusText = out ? `End-of-life wall ${fmtDim(out.projectedEndOfLifeWallMm ?? out.endOfLifeEffectiveWallMm, 'mm')}` : '';
  return wrapSchematicFigure('Chapter IX wall state', 'The wall from new to end of life, and from the measured wall on', body, { isPlaceholder, statusText });
}

const list = (raw) => {
  if (Array.isArray(raw)) return raw;
  try { const parsed = JSON.parse(String(raw ?? '')); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
};

function pressureCycle(states) {
  const p = states.map((s) => numVal(s.pressureMpa)).filter((v) => v !== null);
  if (p.length < 2) return svgText(150, 150, 'Pressure states not entered yet', { anchor: 'middle', fill: DIM });
  const lo = Math.min(...p);
  const hi = Math.max(...p);
  const y = (v) => (hi === lo ? 150 : 220 - ((v - lo) / (hi - lo)) * 140);
  const pts = [0, 1, 2, 3, 4, 5, 6].map((k) => `${40 + k * 40},${(k % 2 ? y(hi) : y(lo)).toFixed(1)}`).join(' ');
  return `<polyline points="${pts}" fill="none" stroke="${PIPE}" stroke-width="2.5"/>
    ${svgText(290, y(hi) + 5, `${fmtDim(hi, 'MPa')}`, { fill: PIPE })}${svgText(290, y(lo) + 5, `${fmtDim(lo, 'MPa')}`, { fill: PIPE })}
    ${svgText(160, 250, `Pressure range ${fmtDim(hi - lo, 'MPa')}`, { anchor: 'middle', fill: '#fbbf24' })}`;
}

function usageBar(out) {
  const usage = numVal(out?.cumulativeUsage);
  const full = 200;
  const w = usage === null ? 0 : Math.min(usage, 1.25) / 1.25 * full;
  const color = out?.usageWithinUnity === false ? BAD : GOOD;
  return `<rect x="368" y="70" width="24" height="${full}" fill="#1e293b" stroke="#94a3b8" stroke-width="1"/>
    <rect x="368" y="${(270 - w).toFixed(1)}" width="24" height="${w.toFixed(1)}" fill="${color}" fill-opacity="0.5" stroke="${color}"/>
    <line x1="360" y1="${(270 - full / 1.25).toFixed(1)}" x2="400" y2="${(270 - full / 1.25).toFixed(1)}" stroke="${ALLOW}" stroke-width="2" stroke-dasharray="5 3"/>
    ${svgText(408, (275 - full / 1.25).toFixed(1), 'usage 1', { fill: ALLOW })}
    ${svgText(380, 290, usage === null ? 'usage n / N' : `usage ${usage.toFixed(3)}`, { anchor: 'middle', fill: usage === null ? DIM : color })}`;
}

export function renderCh9FatigueSvg(values = {}, units = {}, result = null) {
  const out = result?.ok ? result.outputs : null;
  const states = list(values.states);
  const body = `${svgText(20, 40, `D = ${mm(values.outsideDiameter, units, 'outsideDiameter')}   wall ${mm(values.effectiveWall, units, 'effectiveWall')}`, { fill: PIPE })}
    ${pressureCycle(states)}${usageBar(out)}
    ${svgText(20, 282, 'Usage = sum of n / N, N from the user calculation', { fill: '#94a3b8' })}`;
  const isPlaceholder = missing(values, ['outsideDiameter', 'effectiveWall']) || states.length < 2 || list(values.externalResults).length === 0;
  const statusText = !out ? '' : `Usage ${out.cumulativeUsage.toFixed(3)} ${out.usageWithinUnity ? 'within 1' : 'above 1'}`;
  return wrapSchematicFigure('Chapter IX fatigue usage', 'Pressure cycle between the states, and the summed usage', body,
    { isPlaceholder, statusText, statusKind: out?.usageWithinUnity === false ? 'warn' : 'ok' });
}

export const CH9_SCHEMATIC_RENDERERS = Object.freeze({
  'PIPE.B313.CH9.STRAIGHT_PRESSURE': (v, u, r) => renderCh9StraightPressureSvg(v, u, r),
  'PIPE.B313.CH9.STRAIGHT_PRESSURE_REVIEW': (v, u, r) => renderCh9StraightPressureSvg(v, u, r),
  'PIPE.B313.CH9.WALL_STATE': (v, u, r) => renderCh9WallStateSvg(v, u, r),
  'PIPE.B313.CH9.WALL_STATE_REVIEW': (v, u, r) => renderCh9WallStateSvg(v, u, r),
  'PIPE.B313.CH9.FATIGUE_USER_CALCULATED': (v, u, r) => renderCh9FatigueSvg(v, u, r),
  'PIPE.B313.CH9.FATIGUE_USER_REVIEW': (v, u, r) => renderCh9FatigueSvg(v, u, r),
});
