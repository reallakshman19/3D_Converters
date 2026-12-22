import { fmtDim, numVal, svgDimLine, svgText, wrapSchematicFigure } from './svg-primitives.js';

// B31.3 straight pipe: the pipe with its internal pressure on the left, the wall build-up on the right.
// Material design shares the picture and adds the material, the temperature and the factors read for them.

const PIPE = '#38bdf8';
const ALLOW = '#f59e0b';
const MILL = '#f472b6';
const DIM = '#cbd5e1';
const GOOD = '#34d399';
const BAD = '#f87171';
const FLOOR = 262;
const HEIGHT = 170;
const ALLOWANCE_KEYS = ['corrosionAllowance', 'mechanicalAllowance', 'erosionAllowance', 'otherAllowance'];

function parseTolerance(raw) {
  if (raw && typeof raw === 'object') return raw;
  try { return JSON.parse(String(raw ?? '')); } catch { return null; }
}

export function millToleranceText(raw) {
  const tol = parseTolerance(raw);
  if (numVal(tol?.value) === null) return '?';
  return /^percent/iu.test(String(tol.basis)) ? `${numVal(tol.value)} %` : fmtDim(tol.value, String(tol.unit ?? '?'));
}

function pipeView(values, units) {
  const arrow = (x, y1, y2) => `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${ALLOW}" stroke-width="2" marker-end="url(#arr-amber)"/>`;
  return `<rect x="66" y="72" width="164" height="16" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    <rect x="66" y="172" width="164" height="16" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    <line x1="58" y1="130" x2="238" y2="130" stroke="${DIM}" stroke-width="1" stroke-dasharray="12 5 3 5"/>
    ${arrow(90, 118, 92)}${arrow(206, 118, 92)}${arrow(90, 142, 168)}${arrow(206, 142, 168)}
    ${svgText(148, 122, `P = ${fmtDim(values.designPressure, units.designPressure || 'MPa')}`, { anchor: 'middle', fill: '#fbbf24' })}
    ${svgDimLine(46, 72, 46, 188, '')}
    ${svgText(20, 62, `D = ${fmtDim(values.outsideDiameter, units.outsideDiameter || 'mm')}`, { fill: PIPE })}`;
}

// Keeps stacked labels at least one text line apart, from the bottom of the wall up.
export function spreadLabels(ys, gap = 18) {
  const out = [];
  ys.forEach((y, k) => out.push(k === 0 ? y : Math.min(y, out[k - 1] - gap)));
  return out;
}

function wallBands(out, allowanceText, tolText) {
  if (!out) {
    return [
      { h: 78, fill: PIPE, label: 't (pressure)' },
      { h: 46, fill: ALLOW, label: `c = ${allowanceText}` },
      { h: 26, fill: MILL, label: `mill ${tolText}` },
    ];
  }
  const top = Math.max(out.requiredNominalThicknessMm, out.providedNominalThicknessMm ?? out.selectedNominalWallMm ?? 0);
  const scale = HEIGHT / top;
  return [
    { h: out.pressureDesignThicknessMm * scale, fill: PIPE, label: `t = ${fmtDim(out.pressureDesignThicknessMm, 'mm')}` },
    { h: (out.requiredMinimumThicknessMm - out.pressureDesignThicknessMm) * scale, fill: ALLOW, label: `c = ${allowanceText}` },
    { h: (out.requiredNominalThicknessMm - out.requiredMinimumThicknessMm) * scale, fill: MILL, label: `mill ${tolText}` },
  ];
}

function requiredColumn(bands) {
  let y = FLOOR;
  const mids = [];
  const rects = bands.map((band) => {
    y -= band.h;
    mids.push(y + band.h / 2 + 5);
    return `<rect x="352" y="${y.toFixed(1)}" width="54" height="${band.h.toFixed(1)}" fill="${band.fill}" fill-opacity="0.35" stroke="${band.fill}" stroke-width="1.5"/>`;
  }).join('');
  const labels = spreadLabels(mids).map((ly, k) => svgText(344, ly.toFixed(1), bands[k].label, { anchor: 'end', fill: bands[k].fill })).join('');
  return `${rects}${labels}${svgText(379, 282, 'required', { anchor: 'middle', fill: DIM })}`;
}

function providedColumn(out, provided, providedLabel) {
  if (provided === null) return '';
  const top = out ? Math.max(out.requiredNominalThicknessMm, provided) : null;
  const h = top ? (provided / top) * HEIGHT : 150;
  const made = numVal(out?.minimumAsManufacturedThicknessMm);
  const madeY = made === null ? null : FLOOR - (made / top) * HEIGHT;
  const color = out?.pass === false ? BAD : GOOD;
  const madeLine = madeY === null ? '' : `<line x1="426" y1="${madeY.toFixed(1)}" x2="512" y2="${madeY.toFixed(1)}" stroke="${color}" stroke-width="2.5" stroke-dasharray="6 3"/>
    ${svgText(469, (madeY + 18).toFixed(1), fmtDim(made, 'mm'), { anchor: 'middle', fill: color })}${svgText(469, (madeY + 34).toFixed(1), 'as made', { anchor: 'middle', fill: color })}`;
  return `<rect x="432" y="${(FLOOR - h).toFixed(1)}" width="74" height="${h.toFixed(1)}" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>${madeLine}
    ${svgText(469, (FLOOR - h - 8).toFixed(1), providedLabel, { anchor: 'middle', fill: PIPE })}${svgText(469, 282, 'provided', { anchor: 'middle', fill: DIM })}`;
}

function allowanceText(values, units, out) {
  if (out) return fmtDim(out.requiredMinimumThicknessMm - out.pressureDesignThicknessMm, 'mm');
  // All four are required inputs: a blank one is unknown, never 0.
  const parts = ALLOWANCE_KEYS.map((k) => ({ n: numVal(values[k]), unit: units[k] || 'mm' }));
  if (parts.some((p) => p.n === null)) return '?';
  const same = parts.every((p) => p.unit === parts[0].unit);
  return same ? fmtDim(parts.reduce((sum, p) => sum + p.n, 0), parts[0].unit) : 'sum of four';
}

function wallBuildUp(values, units, out, provided, providedLabel) {
  const bands = wallBands(out, allowanceText(values, units, out), millToleranceText(values.negativeMillTolerance));
  const need = out ? `T needed ${fmtDim(out.requiredNominalThicknessMm, 'mm')}` : 'Wall build-up (not to scale)';
  return `<line x1="340" y1="${FLOOR}" x2="514" y2="${FLOOR}" stroke="#94a3b8" stroke-width="1.5"/>
    ${requiredColumn(bands)}${providedColumn(out, provided, providedLabel)}
    ${svgText(520, 34, need, { anchor: 'end', fill: out ? GOOD : DIM })}`;
}

function missing(values, keys) {
  return keys.some((key) => values[key] === '' || values[key] === null || values[key] === undefined);
}

export function renderB313ThicknessSvg(values = {}, units = {}, result = null) {
  const out = result?.ok ? result.outputs : null;
  const typed = numVal(values.providedNominalThickness);
  const provided = out ? numVal(out.providedNominalThicknessMm) : typed;
  const factors = `E ${numVal(values.qualityFactorE, '?')}   W ${numVal(values.weldStrengthReductionW, '?')}   Y ${numVal(values.coefficientY, '?')}`;
  const body = `${pipeView(values, units)}
    ${svgText(20, 226, `S = ${fmtDim(values.allowableStress, units.allowableStress || 'MPa')}`, { fill: DIM })}
    ${svgText(20, 248, factors, { fill: DIM })}${svgText(20, 282, 't = P D / 2(S E W + P Y)', { fill: '#94a3b8' })}
    ${wallBuildUp(values, units, out, provided, typed === null ? '' : fmtDim(typed, units.providedNominalThickness || 'mm'))}`;
  const isPlaceholder = missing(values, ['designPressure', 'outsideDiameter', 'allowableStress', 'qualityFactorE', 'weldStrengthReductionW', 'coefficientY', 'negativeMillTolerance', ...ALLOWANCE_KEYS]);
  const checked = typeof out?.pass === 'boolean';
  const statusText = !out ? '' : checked ? `Provided wall ${out.pass ? 'PASS' : 'FAIL'}` : `Order at least ${fmtDim(out.requiredNominalThicknessMm, 'mm')}`;
  return wrapSchematicFigure('B31.3 straight pipe wall', 'Internal pressure on the pipe, and how the wall is built up',
    body, { isPlaceholder, statusText, statusKind: out?.pass === false ? 'warn' : 'ok' });
}

export function renderB313MaterialDesignSvg(values = {}, units = {}, result = null) {
  const out = result?.ok ? result.outputs : null;
  const wall = numVal(out?.selectedNominalWallMm);
  const material = out?.materialId || values.materialId || values.materialFamily || '?';
  const factors = out
    ? `S ${fmtDim(out.allowableStressMPa, 'MPa')}  E ${out.qualityFactorE}  W ${out.weldStrengthReductionW}  Y ${out.coefficientY}`
    : 'S, E, W, Y read from the master';
  const body = `${pipeView(values, units)}
    ${svgText(20, 218, `Material ${String(material).slice(0, 24)}`, { fill: DIM })}
    ${svgText(20, 238, `T = ${fmtDim(values.designTemperature, units.designTemperature || 'C')}`, { fill: DIM })}
    ${svgText(20, 258, factors, { fill: DIM })}${svgText(20, 282, 't = P D / 2(S E W + P Y)', { fill: '#94a3b8' })}
    ${wallBuildUp(values, units, out, wall, wall === null ? '' : fmtDim(wall, 'mm'))}`;
  const hasMaterial = values.materialId || values.materialFamily || values.material;
  const isPlaceholder = !hasMaterial || missing(values, ['designTemperature', 'designPressure', 'outsideDiameter', 'negativeMillTolerance', ...ALLOWANCE_KEYS]);
  const schedule = out?.selectedSchedule ? ` (Sch ${out.selectedSchedule})` : '';
  const statusText = !out ? '' : wall === null ? `Order at least ${fmtDim(out.requiredNominalThicknessMm, 'mm')}` : `Selected wall ${fmtDim(wall, 'mm')}${schedule}`;
  return wrapSchematicFigure('B31.3 material design and wall', 'Factors for the material and temperature, and how the wall is built up',
    body, { isPlaceholder, statusText });
}
