import { fmtDim, numVal, svgDimLine, svgText, wrapSchematicFigure } from './svg-primitives.js';
import { evaluateThermowellScope } from '../../converters/vibration/thermowell/scope-ptc193.js';
import { convertEngineeringUnit } from '../../converters/engineering-calculations/units.js';

// Thermowell geometry scope (ASME PTC 19.3 TW-2016): the well drawn from its support into the flow, true to the
// entered A, B, d and step, with L scaled to fit, and each scope limit listed with its result.
// Only rect, line, polyline, circle, polygon and text, so the printed record can draw it too.

const WELL = '#38bdf8';
const BORE = '#94a3b8';
const PASS = '#34d399';
const FAIL = '#f472b6';
const OPEN = '#f59e0b';
const [X0, X1, CY, MAX_H] = [70, 330, 110, 70];
const LENGTH_KEYS = ['insertionLengthMm', 'rootDiameterMm', 'tipDiameterMm', 'boreDiameterMm', 'stepLengthMm'];

function canonical(values, units) {
  try {
    const out = { ...values };
    for (const key of LENGTH_KEYS) if (numVal(values[key]) !== null) out[key] = convertEngineeringUnit(values[key], 'length', units[key] || 'mm', 'mm');
    return out;
  } catch {
    return null;
  }
}

// Half-heights in px with the root diameter at MAX_H; outline points from the support to the tip.
function outline(v, stepped) {
  const k = MAX_H / Math.max(v.rootDiameterMm || v.tipDiameterMm, 1);
  const [a, b, d] = [(v.rootDiameterMm || v.tipDiameterMm) * k / 2, v.tipDiameterMm * k / 2, v.boreDiameterMm * k / 2];
  const xs = stepped ? X1 - (X1 - X0) * Math.min(1, (v.stepLengthMm || 0) / v.insertionLengthMm) : X0;
  const top = stepped ? [[X0, CY - a], [xs, CY - a], [xs, CY - b], [X1, CY - b]] : [[X0, CY - a], [X1, CY - b]];
  const pts = [...top, [X1 + b * 0.6, CY], ...top.slice().reverse().map(([x, y]) => [x, 2 * CY - y])];
  return { pts: pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '), a, b, d, xs };
}

function wellDrawing(v, units, stepped) {
  const g = outline(v, stepped);
  const unit = (key) => fmtDim(v[key], 'mm');
  return `<rect x="${X0 - 18}" y="${CY - MAX_H}" width="18" height="${2 * MAX_H}" fill="#1e293b" stroke="${BORE}" stroke-width="1.5"/>
    <polygon points="${g.pts}" fill="#0f2a3d" stroke="${WELL}" stroke-width="2.4"/>
    <rect x="${X0}" y="${(CY - g.d).toFixed(1)}" width="${X1 - X0 - 6}" height="${(2 * g.d).toFixed(1)}" fill="#0b1220" stroke="${BORE}" stroke-width="1.2"/>
    ${[0, 1, 2].map((i) => `<line x1="${X0 + 60 + i * 70}" y1="${CY + MAX_H + 4}" x2="${X0 + 60 + i * 70}" y2="${CY + MAX_H + 24}" stroke="${WELL}" stroke-width="2" marker-end="url(#arr-cyan)"/>`).join('')}
    ${svgText(X0 + 222, CY + MAX_H + 22, 'flow across the well', { fill: WELL })}
    ${svgDimLine(X0, CY + MAX_H + 40, X1, CY + MAX_H + 40, `L = ${unit('insertionLengthMm')}`, { ly: CY + MAX_H + 60 })}
    ${svgText(X0 - 22, CY - MAX_H - 8, `A = ${unit('rootDiameterMm')}`, { anchor: 'start' })}
    ${svgText(X1 - 10, CY - g.b - 10, `B = ${unit('tipDiameterMm')}`, { anchor: 'end' })}
    ${svgText(X0 + 60, CY + 5, `d = ${unit('boreDiameterMm')}`, { fill: BORE })}
    ${stepped ? svgText((g.xs + X1) / 2, CY - g.b - 30, `Ls = ${unit('stepLengthMm')}`, { anchor: 'middle', fill: OPEN }) : ''}`;
}

function checkList(res) {
  return res.checks.map((c, i) => {
    const color = c.status === 'PASS' ? PASS : c.status === 'FAIL' ? FAIL : OPEN;
    const y = 40 + i * 24;
    return `<circle cx="372" cy="${y - 5}" r="6" fill="${color}"/>${svgText(384, y, `${c.id.replace('_', ' ').toLowerCase()} ${fmtDim(c.observed)}`, { fill: color })}`;
  }).join('');
}

export function renderThermowellSvg(values = {}, units = {}) {
  const v = canonical(values, units);
  const res = v ? evaluateThermowellScope(v) : null;
  const ok = res?.ok === true;
  const body = ok
    ? `${wellDrawing(v, units, res.shankType === 'STEPPED')}${checkList(res)}`
    : `${svgText(270, 120, 'Shank type, L, A, B and d set the drawing', { anchor: 'middle', fill: BORE })}
       ${svgText(270, 150, 'Limits: ASME PTC 19.3 TW-2016 Tables 4-1-1, 4-2-1', { anchor: 'middle' })}
       ${svgText(270, 180, '(published in WIKA IN 00.15, p. 8)', { anchor: 'middle', fill: BORE })}`;
  const status = !ok ? '' : res.inScope ? 'Inside PTC 19.3 TW scope' : res.failed.length ? `${res.failed.length} limit(s) outside scope` : 'One-piece design not stated';
  return wrapSchematicFigure('Thermowell Geometry Scope (PTC 19.3 TW)', 'The well as entered, with each scope limit; the PTC 19.3 TW stress checks are not run', body, {
    isPlaceholder: !ok, statusText: status, statusKind: ok && res.inScope ? 'ok' : 'warn',
  });
}
