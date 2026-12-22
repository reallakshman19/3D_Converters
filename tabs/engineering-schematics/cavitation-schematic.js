import { fmtDim, numVal, svgText, wrapSchematicFigure } from './svg-primitives.js';
import { calculateT29CavitationFlashing } from '../../converters/vibration/cavitation/index.js';
import { convertEngineeringUnit } from '../../converters/engineering-calculations/units.js';

// Cavitation and flashing (EI AVIFF T2.9): the valve or restriction with P1 and P2, and Flowchart T2-9 drawn as a
// pressure scale from 0 to P1. The bands are to scale; the bubbles are only a picture of the outcome.
// Only rect, line, circle, polygon and text, so the printed record can draw it too.

const PIPE = '#38bdf8';
const SAFE = '#34d399';
const CAVITATION = '#f59e0b';
const FLASHING = '#f472b6';
const DIM = '#94a3b8';
const X0 = 50;
const X1 = 490;
const BAND_Y = 186;
const BAND_H = 30;
const PRESSURES = ['upstreamPressurePa', 'downstreamPressurePa', 'vapourPressurePa'];
const REGIME = Object.freeze({
  NO_CAVITATION_OR_FLASHING: { label: 'no cavitation or flashing', color: SAFE },
  CAVITATION: { label: 'cavitation', color: CAVITATION },
  FLASHING: { label: 'flashing', color: FLASHING },
  PV_NOT_KNOWN_EI_B5: { label: 'Pv not known: EI B.5 rule', color: FLASHING },
});

function toCanonical(values, units) {
  const out = { ...values };
  for (const key of PRESSURES) if (numVal(values[key]) !== null) out[key] = convertEngineeringUnit(values[key], 'pressure', units[key] || 'Pa', 'Pa', { pressureReference: 'absolute' });
  if (numVal(values.upstreamTemperatureC) !== null) out.upstreamTemperatureC = convertEngineeringUnit(values.upstreamTemperatureC, 'temperature', units.upstreamTemperatureC || 'C', 'C');
  return out;
}

// The form and the printed record both draw from the inputs; incomplete inputs or a bad unit give the generic picture.
function resultFor(values, units) {
  try {
    const res = calculateT29CavitationFlashing(toCanonical(values, units));
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

function discontinuity(isValve) {
  if (isValve) {
    return `<polygon points="238,52 270,80 238,108" fill="#1e293b" stroke="${CAVITATION}" stroke-width="2"/>
    <polygon points="302,52 270,80 302,108" fill="#1e293b" stroke="${CAVITATION}" stroke-width="2"/>`;
  }
  return `<rect x="265" y="56" width="10" height="17" fill="${CAVITATION}" stroke="${CAVITATION}" stroke-width="1"/>
    <rect x="265" y="87" width="10" height="17" fill="${CAVITATION}" stroke="${CAVITATION}" stroke-width="1"/>`;
}

// Cavitation: bubbles that shrink and collapse. Flashing: vapour that stays and grows.
function bubbles(regime) {
  const sizes = regime === 'CAVITATION' ? [6, 5, 4, 3, 2] : regime === 'FLASHING' ? [3, 4, 5, 6, 7, 8, 9] : [];
  const color = REGIME[regime]?.color;
  return sizes.map((r, k) => `<circle cx="${322 + k * 22}" cy="${k % 2 ? 74 : 87}" r="${r}" fill="none" stroke="${color}" stroke-width="2"/>`).join('');
}

function pipework(values, units, res) {
  const isValve = String(values.discontinuityType || 'VALVE').toUpperCase() === 'VALVE';
  const kind = isValve ? `${String(values.valveType || '').toLowerCase()} valve${res?.fl ? `, FL ${res.fl}` : ''}`.trim() : 'restriction';
  const p = (key) => fmtDim(values[key], units[key] || 'Pa');
  return `<rect x="50" y="62" width="${isValve ? 188 : 215}" height="36" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    <rect x="${isValve ? 302 : 275}" y="62" width="${isValve ? 188 : 215}" height="36" fill="#1e293b" stroke="${PIPE}" stroke-width="2"/>
    ${discontinuity(isValve)}${bubbles(res?.regime)}
    <line x1="70" y1="80" x2="180" y2="80" stroke="${PIPE}" stroke-width="2.4" marker-end="url(#arr-cyan)"/>
    ${svgText(125, 48, `P1 = ${p('upstreamPressurePa')}`, { anchor: 'middle' })}
    ${svgText(410, 48, `P2 = ${p('downstreamPressurePa')}`, { anchor: 'middle' })}
    ${svgText(270, 128, kind, { anchor: 'middle', fill: '#fbbf24' })}`;
}

const band = (x, w, color) => (w > 0 ? `<rect x="${x.toFixed(1)}" y="${BAND_Y}" width="${w.toFixed(1)}" height="${BAND_H}" fill="${color}" stroke="#0b1220" stroke-width="1"/>` : '');
const tick = (x, y) => `<line x1="${x.toFixed(1)}" y1="${BAND_Y}" x2="${x.toFixed(1)}" y2="${y}" stroke="${DIM}" stroke-width="1.5"/>`;
const label = (x, y, text, anchor) => svgText(Number((anchor === 'end' ? x - 6 : x + 6).toFixed(1)), y, text, { anchor, fill: '#cbd5e1' });

// Labels go right of their tick, or left when the band end is close; the longer tick never crosses the other label.
function scaleLabels(xPv, xThreshold, pvText, thresholdText) {
  const right = xThreshold < 370;
  const [yPv, yThreshold] = right ? [270, 246] : [246, 270];
  const xLeft = Math.min(xPv, xThreshold);
  return `${tick(xPv, yPv)}${tick(xThreshold, yThreshold)}
    ${label(right ? xPv : xLeft, yPv, pvText, right ? 'start' : 'end')}
    ${label(right ? xThreshold : xLeft, yThreshold, thresholdText, right ? 'start' : 'end')}`;
}

// Flowchart T2-9 on one line: flashing below Pv, cavitation from Pv up to P1 - delta, nothing above that.
function pressureScale(values, units, res) {
  const unit = units.upstreamPressurePa || 'Pa';
  const show = (pa) => fmtDim(convertEngineeringUnit(pa, 'pressure', 'Pa', unit, { pressureReference: 'absolute' }), unit);
  const sx = (pa) => X0 + ((X1 - X0) * pa) / res.upstreamPressurePa;
  const threshold = Math.max(0, res.upstreamPressurePa - res.deltaPa);
  const [xt, xv, x2] = [sx(threshold), sx(Math.min(res.vapourPressurePa, threshold)), sx(res.downstreamPressurePa)];
  return `${band(X0, xv - X0, FLASHING)}${band(xv, xt - xv, CAVITATION)}${band(xt, X1 - xt, SAFE)}
    <polygon points="${(x2 - 7).toFixed(1)},${BAND_Y - 14} ${(x2 + 7).toFixed(1)},${BAND_Y - 14} ${x2.toFixed(1)},${BAND_Y - 2}" fill="#e2e8f0"/>
    ${svgText(Number(x2.toFixed(1)), BAND_Y - 20, 'P2', { anchor: 'middle' })}
    ${svgText(X1 - 6, BAND_Y + 20, 'P1', { anchor: 'end', fill: '#0f172a' })}
    ${scaleLabels(sx(res.vapourPressurePa), xt, `Pv ${show(res.vapourPressurePa)}`, `P1 - delta ${show(threshold)}`)}`;
}

function legend() {
  const item = (x, color, text) => `<rect x="${x}" y="286" width="12" height="12" fill="${color}"/>${svgText(x + 18, 297, text, { fill: DIM })}`;
  return `${item(50, FLASHING, 'flashing LOF 1.0')}${item(200, CAVITATION, 'cavitation LOF 0.7')}${item(362, SAFE, 'none LOF 0')}`;
}

function genericRule() {
  return `${svgText(270, 178, 'ratio = (P1 - P2) / delta', { anchor: 'middle', fill: CAVITATION })}
    ${svgText(270, 204, 'valve: delta = FL^2 (P1 - 0.96 Pv)', { anchor: 'middle', fill: DIM })}
    ${svgText(270, 228, 'restriction: delta = P1 - Pv', { anchor: 'middle', fill: DIM })}
    ${svgText(270, 256, 'ratio 1 or more: P2 below Pv flashes, otherwise it cavitates', { anchor: 'middle' })}`;
}

export function renderCavitationSvg(values = {}, units = {}) {
  const res = resultFor(values, units);
  const regime = REGIME[res?.regime];
  const lower = res?.deltaPa ? pressureScale(values, units, res)
    : regime ? svgText(270, 205, 'Oil, glycol or condensate with no known Pv: LOF 1.0', { anchor: 'middle', fill: FLASHING }) : genericRule();
  return wrapSchematicFigure('Cavitation and Flashing (EI AVIFF T2.9)', 'Pressure drop at a valve or restriction against the vapour pressure', `${pipework(values, units, res)}${lower}${legend()}`, {
    isPlaceholder: !res, statusText: res ? `LOF ${res.lof.toFixed(1)}, ${regime.label}` : '',
  });
}
