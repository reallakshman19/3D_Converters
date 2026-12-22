import { fmtDim, numVal, svgDimLine, svgText, wrapSchematicFigure } from './svg-primitives.js';
import { calculateT26DeadlegPulsation } from '../../converters/vibration/deadleg/calculate-t26.js';
import { convertEngineeringUnit } from '../../converters/engineering-calculations/units.js';

// Deadleg pulsation (EI AVIFF T2.6): the closed sidebranch with its quarter wave, over the deciding ratio of Flowchart
// T2-4 drawn as a scale. The scale is true up to 2; the branch width follows dint / Dint, its length is not to scale.
// Only rect, line, polyline, circle, polygon and text, so the printed record can draw it too.

const PIPE = '#38bdf8';
const WAVE = '#f59e0b';
const SAFE = '#34d399';
const RESONANT = '#f472b6';
const DIM = '#94a3b8';
const [PIPE_Y, PIPE_H, TOP_Y, CX] = [134, 44, 36, 230];
const [SCALE_X, SCALE_W, SCALE_Y] = [60, 420, 246];
const UNITS = Object.freeze({
  mainInsideDiameterMm: ['length', 'mm'], branchInsideDiameterMm: ['length', 'mm'], branchLengthM: ['length', 'm'],
  gasDensityKgM3: ['density', 'kg/m3'], meanVelocityMs: ['velocity', 'm/s'], massFlowKgS: ['mass_flow', 'kg/s'],
  dynamicViscosityPaS: ['dynamic_viscosity', 'Pa*s'], speedOfSoundMs: ['velocity', 'm/s'], gasTemperatureK: ['temperature', 'K'],
});

// Incomplete inputs or a bad unit give the generic picture.
function resultFor(values, units) {
  try {
    const canonical = { ...values };
    for (const [key, [quantity, unit]] of Object.entries(UNITS)) {
      if (numVal(values[key]) !== null) canonical[key] = convertEngineeringUnit(values[key], quantity, units[key] || unit, unit);
    }
    const res = calculateT26DeadlegPulsation(canonical);
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

function branchWidth(res) {
  const ratio = res?.diameterRatio ?? 0.5;
  return Math.round(Math.max(12, Math.min(64, PIPE_H * ratio)));
}

// Quarter wave: no pressure swing at the mouth, the largest at the closed end.
function quarterWave(half, color) {
  const side = (sign) => Array.from({ length: 13 }, (_, k) => {
    const s = k / 12;
    return `${(CX + sign * (half - 4) * Math.sin((Math.PI / 2) * s)).toFixed(1)},${(PIPE_Y - (PIPE_Y - TOP_Y - 6) * s).toFixed(1)}`;
  }).join(' ');
  return `<polyline points="${side(-1)}" fill="none" stroke="${color}" stroke-width="1.8"/><polyline points="${side(1)}" fill="none" stroke="${color}" stroke-width="1.8"/>`;
}

function pipework(values, units, res) {
  const half = branchWidth(res) / 2;
  const [left, right] = [CX - half, CX + half];
  const text = (key, unit) => fmtDim(values[key], units[key] || unit);
  const wall = (x1, y1, x2, y2, width = 3) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${PIPE}" stroke-width="${width}"/>`;
  const vortices = [0, 1].map((k) => `<circle cx="${CX - half / 2 + k * half}" cy="${PIPE_Y + 5}" r="${Math.max(3, half / 4).toFixed(1)}" fill="none" stroke="${WAVE}" stroke-width="1.8"/>`).join('');
  return `${wall(40, PIPE_Y, left, PIPE_Y)}${wall(right, PIPE_Y, 500, PIPE_Y)}${wall(40, PIPE_Y + PIPE_H, 500, PIPE_Y + PIPE_H)}
    ${wall(left, PIPE_Y, left, TOP_Y)}${wall(right, PIPE_Y, right, TOP_Y)}${wall(left - 8, TOP_Y, right + 8, TOP_Y, 6)}
    ${quarterWave(half, res?.lof >= 1 ? RESONANT : WAVE)}${vortices}
    <line x1="60" y1="${PIPE_Y + 22}" x2="150" y2="${PIPE_Y + 22}" stroke="${PIPE}" stroke-width="2.4" marker-end="url(#arr-cyan)"/>
    ${svgText(60, PIPE_Y - 10, res ? `v = ${fmtDim(res.velocityMs, 'm/s')}` : 'gas flow', { fill: PIPE })}
    ${svgDimLine(right + 22, PIPE_Y, right + 22, TOP_Y, `L = ${text('branchLengthM', 'm')}`, { lx: right + 32, ly: 92, anchor: 'start' })}
    ${svgText(right + 32, TOP_Y + 6, 'closed end', { fill: DIM })}
    ${svgText(left - 12, 72, `dint = ${text('branchInsideDiameterMm', 'mm')}`, { anchor: 'end' })}
    ${svgText(490, PIPE_Y + 27, `Dint = ${text('mainInsideDiameterMm', 'mm')}`, { anchor: 'end' })}`;
}

// One scale from 0 to 2 with the limit at 1; a larger ratio sits at the right end, with its value written out.
function ratioScale(ratio, title, below, above, aboveColor) {
  const x = SCALE_X + (SCALE_W * Math.min(2, ratio)) / 2;
  const middle = SCALE_X + SCALE_W / 2;
  const band = (from, color) => `<rect x="${from}" y="${SCALE_Y}" width="${SCALE_W / 2}" height="16" fill="${color}"/>`;
  const labelX = Math.max(SCALE_X + 60, Math.min(SCALE_X + SCALE_W - 60, x));
  return `${band(SCALE_X, SAFE)}${band(middle, aboveColor)}
    <line x1="${middle}" y1="${SCALE_Y - 4}" x2="${middle}" y2="${SCALE_Y + 22}" stroke="#e2e8f0" stroke-width="1.5"/>
    <polygon points="${(x - 7).toFixed(1)},${SCALE_Y - 14} ${(x + 7).toFixed(1)},${SCALE_Y - 14} ${x.toFixed(1)},${SCALE_Y - 2}" fill="#e2e8f0"/>
    ${svgText(Number(labelX.toFixed(1)), SCALE_Y - 20, `${title} = ${fmtDim(ratio)}`, { anchor: 'middle' })}
    ${svgText(middle, SCALE_Y + 38, '1.0', { anchor: 'middle' })}
    ${svgText(SCALE_X, SCALE_Y + 38, below, { fill: SAFE })}${svgText(SCALE_X + SCALE_W, SCALE_Y + 38, above, { anchor: 'end', fill: aboveColor })}`;
}

function lowerPart(values, units, res) {
  if (!res) {
    return `${svgText(270, 220, 'bore below dcrit = 1000 (400 / (pi rho v2))^0.5: LOF 0.2', { anchor: 'middle', fill: DIM })}
      ${svgText(270, 246, 'Fv = 1000 S v / dint against Fs = 0.206 c / L', { anchor: 'middle', fill: WAVE })}
      ${svgText(270, 272, 'Fv / Fs of 1 or more: LOF 1.0, otherwise 0.29', { anchor: 'middle' })}`;
  }
  if (!res.diameterGatePassed) {
    const bore = res.diameterRatio * convertEngineeringUnit(values.mainInsideDiameterMm, 'length', units.mainInsideDiameterMm || 'mm', 'mm');
    return ratioScale(bore / res.criticalBranchDiameterMm, 'dint / dcrit', 'LOF 0.2', 'compare frequencies', WAVE);
  }
  return `${ratioScale(res.frequencyRatio, 'Fv / Fs', 'LOF 0.29', 'LOF 1.0', RESONANT)}
    ${svgText(270, 202, `Fv ${fmtDim(res.excitationHz, 'Hz')}, Fs ${fmtDim(res.naturalHz, 'Hz')}`, { anchor: 'middle', fill: DIM })}`;
}

export function renderDeadlegSvg(values = {}, units = {}) {
  const res = resultFor(values, units);
  return wrapSchematicFigure('Deadleg Pulsation (EI AVIFF T2.6)', 'Gas flow past a closed sidebranch and its quarter wave', `${pipework(values, units, res)}${lowerPart(values, units, res)}`, {
    isPlaceholder: !res, statusText: res ? `LOF ${fmtDim(res.lof)}` : '',
  });
}
