import { fmtDim, svgText, wrapSchematicFigure } from './svg-primitives.js';
import { calculateTravelingSlugTimeHistory } from '../../converters/vibration/slug/index.js';

// Slug loads: the force pulse at each bend against time (travelling slug), or the elbow with its two force
// components (single elbow). Only rect, line, polygon, polyline and text, so the printed record can draw it too.

const PIPE = '#38bdf8';
const FORCE = '#f59e0b';
const AXIS = '#94a3b8';
const X0 = 70;
const X1 = 500;
const Y0 = 240;
const Y1 = 70;
const ELBOW_KEYS = Object.freeze(['densityKgM3', 'insideDiameterMm', 'velocityMS', 'elbowAngleDeg', 'dynamicFactor']);

function axes() {
  return `<line x1="${X0}" y1="${Y0}" x2="${X1}" y2="${Y0}" stroke="${AXIS}" stroke-width="1.5"/>
    <line x1="${X0}" y1="${Y0}" x2="${X0}" y2="${Y1 - 10}" stroke="${AXIS}" stroke-width="1.5"/>
    ${svgText(X1, Y0 + 22, 'time', { anchor: 'end', fill: AXIS })}${svgText(X0 - 8, Y1 - 16, 'force', { anchor: 'start', fill: AXIS })}`;
}

function genericPulse() {
  const pts = [[X0 + 30, Y0], [X0 + 90, Y1 + 20], [X0 + 300, Y1 + 20], [X0 + 360, Y0]];
  const labels = ['tn1', 'tn2', 'tn3', 'tn4'].map((t, k) => svgText(pts[k][0], Y0 + 20, t, { anchor: 'middle', fill: AXIS })).join('');
  return `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${FORCE}" stroke-width="3"/>${labels}
    ${svgText(X0 + 195, Y1 + 8, 'W = 2 rho A v^2 sin(theta/2)', { anchor: 'middle', fill: FORCE })}
    ${svgText(X0 + 60, Y1 + 120, 'ramp = arc / v', { anchor: 'middle', fill: AXIS })}`;
}

function pulseTrain(bends) {
  const tMax = Math.max(...bends.map((b) => b.tn4Ms));
  const fMax = Math.max(...bends.map((b) => b.totalForceN));
  const sx = (t) => X0 + 10 + ((X1 - X0 - 20) * t) / tMax;
  const sy = (f) => Y0 - ((Y0 - Y1) * f) / fMax;
  const lines = bends.map((b, k) => {
    const pts = b.pointsMsForceN.map((p) => `${sx(p.tMs).toFixed(1)},${sy(p.forceN).toFixed(1)}`).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="${k % 2 ? PIPE : FORCE}" stroke-width="2"/>`;
  }).join('');
  return `${lines}${svgText(X1, Y1 - 8, `${bends.length} bends, largest ${fmtDim(fMax / 1000, 'kN')}`, { anchor: 'end', fill: FORCE })}
    ${svgText(X0 + 10, Y0 + 22, '0 ms', { fill: AXIS })}${svgText(X1 - 60, Y0 + 22, `${fmtDim(tMax, 'ms')}`, { anchor: 'end', fill: AXIS })}`;
}

function elbow(values, result) {
  const theta = Number(values.elbowAngleDeg);
  const t = (Number.isFinite(theta) ? theta : 90) * Math.PI / 180;
  const ox = (260 + 130 * Math.cos(t)).toFixed(1);
  const oy = (207 - 130 * Math.sin(t)).toFixed(1);
  const fx = result?.outputs?.fxKn;
  const fy = result?.outputs?.fyKn;
  const pipe = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#1e293b" stroke-width="30" stroke-linecap="round"/>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${PIPE}" stroke-width="2" stroke-dasharray="8 6"/>`;
  return `${pipe(80, 207, 260, 207)}${pipe(260, 207, ox, oy)}
    <line x1="260" y1="207" x2="400" y2="207" stroke="${FORCE}" stroke-width="3" marker-end="url(#arr-amber)"/>
    <line x1="260" y1="207" x2="260" y2="285" stroke="${FORCE}" stroke-width="3" marker-end="url(#arr-amber)"/>
    ${svgText(410, 212, `Fx ${Number.isFinite(fx) ? fmtDim(fx, 'kN') : ''}`, { fill: FORCE })}
    ${svgText(272, 290, `Fy ${Number.isFinite(fy) ? fmtDim(fy, 'kN') : ''}`, { fill: FORCE })}
    ${svgText(130, 180, 'slug in', { anchor: 'middle', fill: PIPE })}
    ${svgText(Number(ox) + 12, Number(oy), `turned ${Number.isFinite(theta) ? theta : '?'} deg`, { fill: PIPE })}
    ${svgText(80, 250, `bore ${fmtDim(values.insideDiameterMm, 'mm')}`, { fill: '#cbd5e1' })}`;
}

export function renderSlugSvg(values = {}, units = {}, result = null) {
  const mode = String(values.mode || '').toUpperCase();
  if (mode === 'SINGLE_ELBOW_MOMENTUM') {
    const r = result?.outputs?.maxTotalForceKn;
    return wrapSchematicFigure('Slug load on one elbow', 'Momentum force on the bend, with the dynamic load factor entered',
      elbow(values, result), { isPlaceholder: ELBOW_KEYS.some((key) => String(values[key] ?? '').trim() === ''), statusText: Number.isFinite(r) ? `Resultant ${r.toFixed(2)} kN` : '' });
  }
  // With no result yet (or in a printed record), draw the pulses straight from the inputs when they are complete.
  const bends = result?.intermediates?.bends ?? calculateTravelingSlugTimeHistory(values).bends;
  const body = `${axes()}${Array.isArray(bends) && bends.length ? pulseTrain(bends) : genericPulse()}`;
  const fMax = result?.outputs?.maxTotalForceKn;
  return wrapSchematicFigure('Travelling slug: force pulse at each bend', 'Trapezoid per bend: ramp over the arc, full load while the slug fills the bend',
    body, { isPlaceholder: mode !== 'TRAVELING_WAVE_THA', statusText: Number.isFinite(fMax) ? `Largest ${fMax.toFixed(2)} kN` : '' });
}
